-- Run after schema.sql and backup-migration.sql.
begin;

create table if not exists public.parent_messages (
  id uuid primary key default gen_random_uuid(),
  sender_role text not null check (sender_role in ('pappa', 'mamma')),
  body text not null,
  read_by_pappa boolean not null default false,
  read_by_mamma boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.parent_messages enable row level security;
revoke all on public.parent_messages from public, anon, authenticated;
grant select, insert, update on public.parent_messages to authenticated;

drop policy if exists "Authenticated users can read messages" on public.parent_messages;
drop policy if exists "Authenticated users can insert messages" on public.parent_messages;
drop policy if exists "Authenticated users can update messages" on public.parent_messages;
drop policy if exists "Only authenticated users access messages" on public.parent_messages;
create policy "Authenticated users can read messages" on public.parent_messages for select to authenticated using (auth.role() = 'authenticated');
create policy "Authenticated users can insert messages" on public.parent_messages for insert to authenticated with check (auth.role() = 'authenticated');
create policy "Authenticated users can update messages" on public.parent_messages for update to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Only authenticated users access messages" on public.parent_messages as restrictive for all to public using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- Change this email to match VITE_ADMIN_EMAIL before running if using a custom account.
-- Restrictive policies also constrain any other permissive write policies already present.
do $$
declare
  admin_email text := 'pappa@visitation.local';
  table_name text;
  policy_table_name text;
  action text;
  admin_check text := format('lower(auth.jwt() ->> ''email'') = lower(%L)', admin_email);
begin
  foreach table_name in array array['visitation_days', 'shift_templates', 'vacations', 'activities', 'app_backups'] loop
    execute format('alter table public.%I enable row level security', table_name);
    policy_table_name := case when table_name = 'app_backups' then 'backups' else replace(table_name, '_', ' ') end;
    foreach action in array array['insert', 'update', 'delete'] loop
      execute format('drop policy if exists %I on public.%I', 'Authenticated users can ' || action || ' ' || policy_table_name, table_name);
      execute format('drop policy if exists %I on public.%I', 'Admins can ' || action || ' ' || policy_table_name, table_name);
      execute format('drop policy if exists %I on public.%I', 'Restrict ' || action || ' to admin', table_name);
      if action = 'insert' then
        execute format('create policy %I on public.%I for insert to authenticated with check (%s)', 'Admins can ' || action || ' ' || policy_table_name, table_name, admin_check);
        execute format('create policy %I on public.%I as restrictive for insert to public with check (%s)', 'Restrict ' || action || ' to admin', table_name, admin_check);
      elsif action = 'update' then
        execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', 'Admins can ' || action || ' ' || policy_table_name, table_name, admin_check, admin_check);
        execute format('create policy %I on public.%I as restrictive for update to public using (%s) with check (%s)', 'Restrict ' || action || ' to admin', table_name, admin_check, admin_check);
      else
        execute format('create policy %I on public.%I for delete to authenticated using (%s)', 'Admins can ' || action || ' ' || policy_table_name, table_name, admin_check);
        execute format('create policy %I on public.%I as restrictive for delete to public using (%s)', 'Restrict ' || action || ' to admin', table_name, admin_check);
      end if;
    end loop;
  end loop;

  drop policy if exists "Authenticated users can read backups" on public.app_backups;
  drop policy if exists "Admins can read backups" on public.app_backups;
  drop policy if exists "Restrict backup reads to admin" on public.app_backups;
  execute format('create policy "Admins can read backups" on public.app_backups for select to authenticated using (%s)', admin_check);
  execute format('create policy "Restrict backup reads to admin" on public.app_backups as restrictive for select to public using (%s)', admin_check);
end $$;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'parent_messages') then
    alter publication supabase_realtime add table public.parent_messages;
  end if;
end $$;

commit;
