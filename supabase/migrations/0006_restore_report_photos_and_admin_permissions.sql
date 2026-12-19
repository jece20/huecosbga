insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', true, 2097152, array['image/jpeg'])
on conflict (id) do update
set name = excluded.name,
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

grant select on public.admin_users to authenticated;
grant select (id, category, severity, status, photo_paths, address_hint, confirmations, created_at, repaired_at, neighborhood, street_address)
  on public.reports to authenticated;
grant update (status, repaired_at) on public.reports to authenticated;

drop policy if exists admin_users_read_self on public.admin_users;
create policy admin_users_read_self
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists reports_admin_read on public.reports;
create policy reports_admin_read
  on public.reports for select to authenticated
  using (
    exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid())
    )
  );

drop policy if exists reports_admin_update on public.reports;
create policy reports_admin_update
  on public.reports for update to authenticated
  using (
    exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid())
    )
  );
