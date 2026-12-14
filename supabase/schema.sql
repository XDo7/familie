create table if not exists public.visitation_days (
  date text primary key check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  status text not null check (status in ('none', 'pappa', 'mamma', 'pappa_mamma', 'mamma_pappa', 'pappa_ferie', 'mamma_ferie')),
  note text,
  updated_at timestamptz not null default now()
);

create table if not exists public.shift_templates (
  id integer primary key,
  pattern jsonb not null check (jsonb_typeof(pattern) = 'array' and jsonb_array_length(pattern) = 42),
  updated_at timestamptz not null default now()
);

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

alter table public.visitation_days enable row level security;
alter table public.shift_templates enable row level security;
alter table public.vacations enable row level security;
alter table public.activities enable row level security;

grant select on public.visitation_days, public.shift_templates, public.vacations, public.activities to anon, authenticated;
grant insert, update, delete on public.visitation_days, public.shift_templates, public.vacations, public.activities to authenticated;

create policy "Anyone can read visitation days" on public.visitation_days for select to anon, authenticated using (true);
create policy "Authenticated users can insert visitation days" on public.visitation_days for insert to authenticated with check (auth.role() = 'authenticated');
create policy "Authenticated users can update visitation days" on public.visitation_days for update to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated users can delete visitation days" on public.visitation_days for delete to authenticated using (auth.role() = 'authenticated');

create policy "Anyone can read shift templates" on public.shift_templates for select to anon, authenticated using (true);
create policy "Authenticated users can insert shift templates" on public.shift_templates for insert to authenticated with check (auth.role() = 'authenticated');
create policy "Authenticated users can update shift templates" on public.shift_templates for update to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated users can delete shift templates" on public.shift_templates for delete to authenticated using (auth.role() = 'authenticated');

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
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'visitation_days') then
    alter publication supabase_realtime add table public.visitation_days;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'vacations') then
    alter publication supabase_realtime add table public.vacations;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'activities') then
    alter publication supabase_realtime add table public.activities;
  end if;
end $$;
