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

alter table public.visitation_days enable row level security;
alter table public.shift_templates enable row level security;

grant select on public.visitation_days, public.shift_templates to anon, authenticated;
grant insert, update, delete on public.visitation_days, public.shift_templates to authenticated;

create policy "Anyone can read visitation days" on public.visitation_days for select to anon, authenticated using (true);
create policy "Authenticated users can insert visitation days" on public.visitation_days for insert to authenticated with check (auth.role() = 'authenticated');
create policy "Authenticated users can update visitation days" on public.visitation_days for update to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated users can delete visitation days" on public.visitation_days for delete to authenticated using (auth.role() = 'authenticated');

create policy "Anyone can read shift templates" on public.shift_templates for select to anon, authenticated using (true);
create policy "Authenticated users can insert shift templates" on public.shift_templates for insert to authenticated with check (auth.role() = 'authenticated');
create policy "Authenticated users can update shift templates" on public.shift_templates for update to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated users can delete shift templates" on public.shift_templates for delete to authenticated using (auth.role() = 'authenticated');

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'visitation_days') then
    alter publication supabase_realtime add table public.visitation_days;
  end if;
end $$;
