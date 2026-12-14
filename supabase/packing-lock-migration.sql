begin;

alter table public.packing_items add column if not exists locked boolean not null default false;
alter table public.packing_items add column if not exists swap_date text;

-- Existing undated items were shared by every handover; preserve that behavior.
update public.packing_items set locked = true where not locked and swap_date is null;

alter table public.packing_items drop constraint if exists packing_items_lock_date_check;
alter table public.packing_items add constraint packing_items_lock_date_check
  check ((locked and swap_date is null) or
         (not locked and swap_date is not null and swap_date ~ '^\d{4}-\d{2}-\d{2}$'));

alter table public.packing_items enable row level security;
grant select, insert, delete on public.packing_items to anon, authenticated;
grant update on public.packing_items to authenticated;

drop policy if exists "Anyone can read packing items" on public.packing_items;
drop policy if exists "Parents can insert packing items" on public.packing_items;
drop policy if exists "Parents can update packing items" on public.packing_items;
drop policy if exists "Parents can delete packing items" on public.packing_items;
drop policy if exists "Anyone can insert unlocked packing items" on public.packing_items;
drop policy if exists "Admin can update packing items" on public.packing_items;
drop policy if exists "Anyone can delete unlocked packing items" on public.packing_items;

create policy "Anyone can read packing items" on public.packing_items for select to anon, authenticated using (true);
create policy "Anyone can insert unlocked packing items" on public.packing_items for insert to anon, authenticated
  with check (not locked or lower(coalesce(auth.jwt() ->> 'email', '')) = 'xdoseven@gmail.com');
create policy "Admin can update packing items" on public.packing_items for update to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'xdoseven@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'xdoseven@gmail.com');
create policy "Anyone can delete unlocked packing items" on public.packing_items for delete to anon, authenticated
  using (not locked or lower(coalesce(auth.jwt() ->> 'email', '')) = 'xdoseven@gmail.com');

commit;
