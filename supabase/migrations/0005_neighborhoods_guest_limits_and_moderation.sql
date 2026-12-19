alter table public.reports
  add column neighborhood text,
  add column street_address text;

alter table public.reports
  add constraint reports_neighborhood_length check (
    neighborhood is null or char_length(neighborhood) between 2 and 80
  ),
  add constraint reports_street_address_length check (
    street_address is null or char_length(street_address) <= 160
  );

drop view if exists public.public_reports;
create view public.public_reports
with (security_invoker = false, security_barrier = true) as
  select r.id, r.city_id,
         st_y(r.location::geometry) as lat,
         st_x(r.location::geometry) as lng,
         r.category, r.severity, r.status, r.confirmations,
         case when r.status = 'pendiente' then null else r.photo_paths[1] end as photo_path,
         r.neighborhood, r.street_address, r.address_hint, r.created_at
  from public.reports r
  where r.status in ('pendiente', 'publicado', 'en_cuadrilla', 'reparado');

grant select on public.public_reports to anon, authenticated;

grant select (neighborhood, street_address) on public.reports to authenticated;

drop policy if exists "subir fotos autenticadas" on storage.objects;
drop policy if exists "subir fotos ciudadanas" on storage.objects;
drop policy if exists "subir fotos de reportes" on storage.objects;

create or replace function public.set_report_repaired_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'reparado' then
      new.repaired_at := now();
    else
      new.repaired_at := null;
    end if;
  elsif new.status = 'reparado' and old.status is distinct from new.status then
    new.repaired_at := now();
  elsif new.status <> 'reparado' then
    new.repaired_at := null;
  end if;
  return new;
end;
$$;

create trigger reports_set_repaired_at
before insert or update of status, repaired_at on public.reports
for each row execute function public.set_report_repaired_at();

create or replace view public.admin_reports
with (security_invoker = false, security_barrier = true) as
  select r.id, r.city_id, r.category, r.severity, r.status, r.photo_paths,
         r.neighborhood, r.street_address, r.address_hint, r.confirmations,
         r.created_at, r.repaired_at,
         st_y(r.location::geometry) as lat,
         st_x(r.location::geometry) as lng
    from public.reports r
   where exists (
     select 1 from public.admin_users a
      where a.user_id = auth.uid()
   );

revoke all on public.admin_reports from public, anon;
grant select on public.admin_reports to authenticated;

drop function if exists public.submit_report(float8, float8, text, int, text[], text, jsonb, report_status, text, uuid);

create function public.submit_report(
  p_lng float8,
  p_lat float8,
  p_category text,
  p_severity int,
  p_photos text[],
  p_neighborhood text,
  p_street_address text,
  p_hint text,
  p_verdict jsonb,
  p_device text,
  p_reporter uuid
) returns table (report_id uuid, merged boolean)
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  pt geography := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  v_city int;
  v_dup uuid;
  v_guest_reports int;
  v_day_start timestamptz;
begin
  if p_reporter is null and (p_device is null or char_length(p_device) < 16) then
    raise exception 'DEVICE_REQUIRED';
  end if;

  select c.id into v_city
    from cities c
   where c.active and st_covers(c.boundary, pt)
   limit 1;
  if v_city is null then raise exception 'OUT_OF_ZONE'; end if;

  if p_reporter is null then
    perform pg_advisory_xact_lock(hashtextextended(p_device, 0));
  end if;

  select r.id into v_dup
    from reports r
   where r.city_id = v_city
     and r.category = p_category
     and r.status in ('pendiente','publicado','en_cuadrilla')
     and st_dwithin(r.location, pt, 10)
   order by st_distance(r.location, pt)
   limit 1;

  if v_dup is not null then
    update reports set confirmations = confirmations + 1 where reports.id = v_dup;
    return query select v_dup, true;
    return;
  end if;

  if p_reporter is null then
    v_day_start := date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota';

    select count(*) into v_guest_reports
      from reports r
     where r.reporter_id is null
       and r.device_id = p_device
       and r.created_at >= v_day_start;

    if v_guest_reports >= 3 then raise exception 'GUEST_DAILY_LIMIT'; end if;
  end if;

  return query
    insert into reports (
      city_id, location, category, severity, status, photo_paths,
      neighborhood, street_address, address_hint, ai_verdict, device_id, reporter_id
    )
    values (
      v_city, pt, p_category, p_severity, 'pendiente', p_photos,
      nullif(btrim(p_neighborhood), ''), nullif(btrim(p_street_address), ''),
      nullif(btrim(p_hint), ''), p_verdict, p_device, p_reporter
    )
    returning reports.id, false;
end $$;

revoke all on function public.submit_report(
  float8, float8, text, int, text[], text, text, text, jsonb, text, uuid
) from public, anon, authenticated;
grant execute on function public.submit_report(
  float8, float8, text, int, text[], text, text, text, jsonb, text, uuid
) to service_role;
