-- Huecos BGA · esquema inicial (multi-ciudad desde el día 1)
create extension if not exists postgis;

create table cities (
  id serial primary key,
  slug text unique not null,
  name text not null,
  boundary geography(polygon, 4326) not null,
  active boolean not null default true
);
-- ⚠️ Polígono APROXIMADO (caja). Reemplázalo por el límite oficial del municipio.
insert into cities (slug, name, boundary) values
  ('bucaramanga', 'Bucaramanga',
   st_geogfromtext('POLYGON((-73.17 7.05,-73.08 7.05,-73.08 7.17,-73.17 7.17,-73.17 7.05))'));

create type report_status as enum ('pendiente','publicado','en_cuadrilla','reparado','rechazado');

create table reports (
  id uuid primary key default gen_random_uuid(),
  city_id int not null references cities(id),
  location geography(point, 4326) not null,
  category text not null check (category in ('hueco','grieta','tapa','anden')),
  severity smallint not null check (severity between 1 and 3),
  status report_status not null default 'pendiente',
  photo_paths text[] not null,
  address_hint text check (char_length(address_hint) <= 140),
  ai_verdict jsonb,
  confirmations int not null default 1,
  device_id text,
  created_at timestamptz not null default now(),
  repaired_at timestamptz
);
create index reports_location_gix on reports using gist (location);
create index reports_city_status_idx on reports (city_id, status);

alter table cities  enable row level security;
alter table reports enable row level security;
create policy cities_read  on cities  for select using (true);
-- El público solo ve reportes aprobados. Escribir solo se puede vía la función submit_report.
create policy reports_read on reports for select using (status in ('publicado','en_cuadrilla','reparado'));

create view public_reports with (security_invoker = true) as
  select id, city_id, st_y(location::geometry) as lat, st_x(location::geometry) as lng,
         category, severity, status, confirmations, photo_paths[1] as photo_path, address_hint, created_at
  from reports;
grant select on public_reports to anon, authenticated;

-- Crea el reporte o, si ya hay uno igual a menos de 10 m, suma una confirmación.
create or replace function submit_report(
  p_lng float8, p_lat float8, p_category text, p_severity int, p_photos text[],
  p_hint text, p_verdict jsonb, p_status report_status, p_device text
) returns table (report_id uuid, merged boolean)
language plpgsql security definer set search_path = public as $$
declare
  pt geography := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  v_city int; v_dup uuid;
begin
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
    insert into reports (city_id, location, category, severity, status, photo_paths, address_hint, ai_verdict, device_id)
    values (v_city, pt, p_category, p_severity, p_status, p_photos, p_hint, p_verdict, p_device)
    returning reports.id, false;
end $$;
revoke all on function submit_report(float8,float8,text,int,text[],text,jsonb,report_status,text) from public, anon, authenticated;
grant execute on function submit_report(float8,float8,text,int,text[],text,jsonb,report_status,text) to service_role;

-- Fotos: bucket público de lectura; cualquiera puede subir, pero solo JPEG de máx. 2 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', true, 2097152, array['image/jpeg']) on conflict (id) do nothing;
create policy "subir fotos de reportes" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'report-photos');
