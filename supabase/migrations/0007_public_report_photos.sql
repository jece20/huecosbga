insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', true, 2097152, array['image/jpeg'])
on conflict (id) do update
set name = excluded.name,
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace view public.public_reports
with (security_invoker = false, security_barrier = true) as
  select r.id, r.city_id,
         st_y(r.location::geometry) as lat,
         st_x(r.location::geometry) as lng,
         r.category, r.severity, r.status, r.confirmations,
         r.photo_paths[1] as photo_path,
         r.neighborhood, r.street_address, r.address_hint, r.created_at,
         r.photo_paths as photo_paths
  from public.reports r
  where r.status in ('pendiente', 'publicado', 'en_cuadrilla', 'reparado');

grant select on public.public_reports to anon, authenticated;
