-- El mapa usa una vista security_invoker: los permisos se verifican también
-- en la tabla base, donde RLS limita la lectura a reportes públicos.
grant select on public.reports to anon, authenticated;

-- Permite que los clientes reciban cambios públicos y recarguen el mapa en tiempo real.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reports'
  ) then
    execute 'alter publication supabase_realtime add table public.reports';
  end if;
end $$;
