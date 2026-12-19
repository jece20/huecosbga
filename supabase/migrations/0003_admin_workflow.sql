create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;

create policy admin_users_read_self
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

create policy reports_admin_read
  on public.reports for select to authenticated
  using (
    exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid())
    )
  );

revoke update on public.reports from public, anon, authenticated;
grant update (status, repaired_at) on public.reports to authenticated;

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
