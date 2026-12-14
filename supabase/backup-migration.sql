-- Authenticated accounts are administrators in this application.
create table if not exists public.app_backups (
  id integer primary key default 1 check (id = 1),
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_backups enable row level security;
grant select, insert, update, delete on public.app_backups to authenticated;

create policy "Authenticated users can read backups" on public.app_backups for select to authenticated using (auth.role() = 'authenticated');
create policy "Authenticated users can insert backups" on public.app_backups for insert to authenticated with check (auth.role() = 'authenticated');
create policy "Authenticated users can update backups" on public.app_backups for update to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated users can delete backups" on public.app_backups for delete to authenticated using (auth.role() = 'authenticated');
