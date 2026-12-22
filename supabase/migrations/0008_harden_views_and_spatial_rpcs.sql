-- Public report reads are explicit in RLS; views no longer bypass base-table policies.
alter table public.reports enable row level security;

drop policy if exists reports_public_visible_read on public.reports;
create policy reports_public_visible_read
  on public.reports for select to anon, authenticated
  using (status in ('pendiente', 'publicado', 'en_cuadrilla', 'reparado'));

-- Remove table-wide reads, then grant only columns required by the two views.
revoke select on public.reports from public, anon, authenticated;
revoke select (ai_verdict, device_id, reporter_id)
  on public.reports from public, anon, authenticated;

grant select (
  id, city_id, location, category, severity, status, confirmations,
  photo_paths, neighborhood, street_address, address_hint, created_at
) on public.reports to anon, authenticated;

grant select (repaired_at) on public.reports to authenticated;

alter view public.public_reports set (security_invoker = true);
alter view public.admin_reports set (security_invoker = true);

grant select on public.public_reports to anon, authenticated;
revoke all on public.admin_reports from public, anon;
grant select on public.admin_reports to authenticated;

-- The application does not use these SECURITY DEFINER PostGIS RPC overloads.
revoke execute on function public.st_estimatedextent(text, text)
  from public, anon, authenticated;
revoke execute on function public.st_estimatedextent(text, text, text)
  from public, anon, authenticated;
revoke execute on function public.st_estimatedextent(text, text, text, boolean)
  from public, anon, authenticated;
