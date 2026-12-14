create table if not exists public.packing_items (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.packing_checks (
  swap_date text not null check (swap_date ~ '^\d{4}-\d{2}-\d{2}$'),
  item_id uuid not null references public.packing_items(id) on delete cascade,
  checked boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (swap_date, item_id)
);

alter table public.packing_items enable row level security;
alter table public.packing_checks enable row level security;

grant select on public.packing_items, public.packing_checks to anon, authenticated;
grant insert, update, delete on public.packing_items to authenticated;
grant insert, update, delete on public.packing_checks to anon, authenticated;

drop policy if exists "Anyone can read packing items" on public.packing_items;
create policy "Anyone can read packing items" on public.packing_items for select to anon, authenticated using (true);
drop policy if exists "Parents can insert packing items" on public.packing_items;
create policy "Parents can insert packing items" on public.packing_items for insert to authenticated
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) in ('xdoseven@gmail.com', 'mamma@visitation.local'));
drop policy if exists "Parents can update packing items" on public.packing_items;
create policy "Parents can update packing items" on public.packing_items for update to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) in ('xdoseven@gmail.com', 'mamma@visitation.local'))
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) in ('xdoseven@gmail.com', 'mamma@visitation.local'));
drop policy if exists "Parents can delete packing items" on public.packing_items;
create policy "Parents can delete packing items" on public.packing_items for delete to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) in ('xdoseven@gmail.com', 'mamma@visitation.local'));

drop policy if exists "Anyone can read packing checks" on public.packing_checks;
create policy "Anyone can read packing checks" on public.packing_checks for select to anon, authenticated using (true);
drop policy if exists "Anyone can insert packing checks" on public.packing_checks;
create policy "Anyone can insert packing checks" on public.packing_checks for insert to anon, authenticated with check (true);
drop policy if exists "Anyone can update packing checks" on public.packing_checks;
create policy "Anyone can update packing checks" on public.packing_checks for update to anon, authenticated using (true) with check (true);
drop policy if exists "Anyone can delete packing checks" on public.packing_checks;
create policy "Anyone can delete packing checks" on public.packing_checks for delete to anon, authenticated using (true);

insert into public.packing_items (label, sort_order)
select starter.label, starter.sort_order
from (values ('Gymtøy', 0), ('Lader', 1), ('Fotballsko', 2), ('Regntøy', 3), ('Medisiner', 4)) as starter(label, sort_order)
where not exists (select 1 from public.packing_items);

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'packing_items') then
    alter publication supabase_realtime add table public.packing_items;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'packing_checks') then
    alter publication supabase_realtime add table public.packing_checks;
  end if;
end $$;
