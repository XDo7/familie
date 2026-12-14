-- Run after schema.sql and backup-migration.sql.
begin;

create table if not exists public.parent_messages (
  id uuid primary key default gen_random_uuid(),
  sender_role text not null check (sender_role in ('pappa', 'mamma')),
  sender_email text,
  body text not null,
  read_by_pappa boolean not null default false,
  read_by_mamma boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.parent_messages enable row level security;
revoke all on public.parent_messages from anon;
grant select, insert, update on public.parent_messages to authenticated;

drop policy if exists "Authenticated users can read messages" on public.parent_messages;
drop policy if exists "Authenticated users can insert messages" on public.parent_messages;
drop policy if exists "Authenticated users can update messages" on public.parent_messages;
create policy "Authenticated users can read messages" on public.parent_messages for select to authenticated using (auth.role() = 'authenticated');
create policy "Authenticated users can insert messages" on public.parent_messages for insert to authenticated with check (auth.role() = 'authenticated');
create policy "Authenticated users can update messages" on public.parent_messages for update to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- User metadata is editable by the user; only trusted app_metadata can grant database admin rights.
do $$
declare
  table_name text;
  policy_table_name text;
  action text;
begin
  foreach table_name in array array['visitation_days', 'shift_templates', 'vacations', 'activities', 'app_backups'] loop
    policy_table_name := case when table_name = 'app_backups' then 'backups' else replace(table_name, '_', ' ') end;
    foreach action in array array['insert', 'update', 'delete'] loop
      execute format('drop policy if exists %I on public.%I', 'Authenticated users can ' || action || ' ' || policy_table_name, table_name);
      execute format('drop policy if exists %I on public.%I', 'Admins can ' || action || ' ' || policy_table_name, table_name);
      if action = 'insert' then
        execute format('create policy %I on public.%I for insert to authenticated with check (auth.jwt() -> ''app_metadata'' ->> ''role'' = ''admin'')', 'Admins can ' || action || ' ' || policy_table_name, table_name);
      elsif action = 'update' then
        execute format('create policy %I on public.%I for update to authenticated using (auth.jwt() -> ''app_metadata'' ->> ''role'' = ''admin'') with check (auth.jwt() -> ''app_metadata'' ->> ''role'' = ''admin'')', 'Admins can ' || action || ' ' || policy_table_name, table_name);
      else
        execute format('create policy %I on public.%I for delete to authenticated using (auth.jwt() -> ''app_metadata'' ->> ''role'' = ''admin'')', 'Admins can ' || action || ' ' || policy_table_name, table_name);
      end if;
    end loop;
  end loop;
end $$;

drop policy if exists "Authenticated users can read backups" on public.app_backups;
drop policy if exists "Admins can read backups" on public.app_backups;
create policy "Admins can read backups" on public.app_backups for select to authenticated using (auth.jwt() -> 'app_metadata' ->> 'role' = 'admin');

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'parent_messages') then
    alter publication supabase_realtime add table public.parent_messages;
  end if;
end $$;

commit;
