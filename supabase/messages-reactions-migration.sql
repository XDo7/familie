-- Run after messages-migration.sql.
begin;

alter table public.parent_messages
  add column if not exists reaction text default null;
alter table public.parent_messages
  drop constraint if exists parent_messages_reaction_check;
alter table public.parent_messages
  add constraint parent_messages_reaction_check check (reaction in ('up', 'down') or reaction is null);

alter table public.parent_messages enable row level security;
grant select, insert, update, delete on public.parent_messages to authenticated;

drop policy if exists "Authenticated users can read messages" on public.parent_messages;
drop policy if exists "Authenticated users can insert messages" on public.parent_messages;
drop policy if exists "Authenticated users can update messages" on public.parent_messages;
drop policy if exists "Authenticated users can delete messages" on public.parent_messages;
drop policy if exists "Only authenticated users access messages" on public.parent_messages;
create policy "Authenticated users can read messages" on public.parent_messages for select to authenticated using (auth.role() = 'authenticated');
create policy "Authenticated users can insert messages" on public.parent_messages for insert to authenticated with check (auth.role() = 'authenticated');
create policy "Authenticated users can update messages" on public.parent_messages for update to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated users can delete messages" on public.parent_messages for delete to authenticated using (auth.role() = 'authenticated');
create policy "Only authenticated users access messages" on public.parent_messages as restrictive for all to public using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- Serialize inserts so concurrent senders cannot both leave the thread over the limit.
create or replace function public.lock_parent_messages_retention()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  perform pg_advisory_xact_lock(157217, 100);
  return null;
end;
$$;

create or replace function public.trim_parent_messages()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  delete from public.parent_messages
  where id in (
    select id from public.parent_messages
    order by created_at desc, id desc
    offset 100
  );
  return null;
end;
$$;

revoke all on function public.lock_parent_messages_retention() from public;
revoke all on function public.trim_parent_messages() from public;

drop trigger if exists lock_parent_messages_retention on public.parent_messages;
create trigger lock_parent_messages_retention before insert on public.parent_messages
  for each statement execute function public.lock_parent_messages_retention();
drop trigger if exists trim_parent_messages on public.parent_messages;
create trigger trim_parent_messages after insert on public.parent_messages
  for each statement execute function public.trim_parent_messages();

-- Apply the limit to conversations that already exceed it.
delete from public.parent_messages
where id in (
  select id from public.parent_messages
  order by created_at desc, id desc
  offset 100
);

commit;
