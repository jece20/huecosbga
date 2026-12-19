alter table public.reports
  add column reporter_id uuid references auth.users(id) on delete set null;

create index reports_reporter_idx on public.reports (reporter_id);

drop policy if exists "subir fotos de reportes" on storage.objects;
create policy "subir fotos autenticadas"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'report-photos');

drop view if exists public.public_reports;
create view public.public_reports
with (security_invoker = false, security_barrier = true) as
  select r.id, r.city_id,
         st_y(r.location::geometry) as lat,
         st_x(r.location::geometry) as lng,
         r.category, r.severity, r.status, r.confirmations,
         case when r.status = 'pendiente' then null else r.photo_paths[1] end as photo_path,
         case when r.status = 'pendiente' then null else r.address_hint end as address_hint,
         r.created_at
  from public.reports r
  where r.status in ('pendiente', 'publicado', 'en_cuadrilla', 'reparado');

grant select on public.public_reports to anon, authenticated;
grant select on public.cities to anon, authenticated;

revoke select on public.reports from public, anon, authenticated;
grant select (id, category, severity, status, photo_paths, address_hint, confirmations, created_at, repaired_at)
  on public.reports to authenticated;

drop function if exists public.submit_report(float8, float8, text, int, text[], text, jsonb, report_status, text);

create function public.submit_report(
  p_lng float8, p_lat float8, p_category text, p_severity int, p_photos text[],
  p_hint text, p_verdict jsonb, p_status report_status, p_device text, p_reporter uuid
) returns table (report_id uuid, merged boolean)
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  pt geography := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  v_city int; v_dup uuid;
begin
  if p_reporter is null then raise exception 'AUTH_REQUIRED'; end if;

  select c.id into v_city from cities c where c.active and st_covers(c.boundary, pt) limit 1;
  if v_city is null then raise exception 'OUT_OF_ZONE'; end if;

  select r.id into v_dup from reports r
   where r.city_id = v_city and r.category = p_category
     and r.status in ('pendiente','publicado','en_cuadrilla') and st_dwithin(r.location, pt, 10)
   order by st_distance(r.location, pt) limit 1;

  if v_dup is not null then
    update reports set confirmations = confirmations + 1 where reports.id = v_dup;
    return query select v_dup, true; return;
  end if;

  return query
    insert into reports (city_id, location, category, severity, status, photo_paths, address_hint, ai_verdict, device_id, reporter_id)
    values (v_city, pt, p_category, p_severity, p_status, p_photos, p_hint, p_verdict, p_device, p_reporter)
    returning reports.id, false;
end $$;

revoke all on function public.submit_report(float8, float8, text, int, text[], text, jsonb, report_status, text, uuid)
  from public, anon, authenticated;
grant execute on function public.submit_report(float8, float8, text, int, text[], text, jsonb, report_status, text, uuid)
  to service_role;
