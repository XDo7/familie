-- Run once on existing projects. Existing visitation_days are not changed.
create table if not exists public.vacations (
  id uuid primary key default gen_random_uuid(),
  parent text not null check (parent in ('pappa', 'mamma')),
  start_date text not null,
  end_date text not null,
  title text,
  created_at timestamptz not null default now()
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  schedule_type text not null check (schedule_type in ('weekly', 'single')),
  day_of_week int,
  specific_date text,
  start_date text,
  end_date text,
  time_label text,
  location text,
  created_at timestamptz not null default now()
);

alter table public.vacations enable row level security;
alter table public.activities enable row level security;

grant select on public.vacations, public.activities to anon, authenticated;
grant insert, update, delete on public.vacations, public.activities to authenticated;

create policy "Anyone can read vacations" on public.vacations for select to anon, authenticated using (true);
create policy "Authenticated users can insert vacations" on public.vacations for insert to authenticated with check (auth.role() = 'authenticated');
create policy "Authenticated users can update vacations" on public.vacations for update to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated users can delete vacations" on public.vacations for delete to authenticated using (auth.role() = 'authenticated');

create policy "Anyone can read activities" on public.activities for select to anon, authenticated using (true);
create policy "Authenticated users can insert activities" on public.activities for insert to authenticated with check (auth.role() = 'authenticated');
create policy "Authenticated users can update activities" on public.activities for update to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated users can delete activities" on public.activities for delete to authenticated using (auth.role() = 'authenticated');

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'vacations') then
    alter publication supabase_realtime add table public.vacations;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'activities') then
    alter publication supabase_realtime add table public.activities;
  end if;
end $$;
