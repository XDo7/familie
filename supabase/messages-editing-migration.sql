-- Run after messages-reactions-migration.sql.
-- Set both addresses to match VITE_ADMIN_EMAIL and VITE_MAMMA_EMAIL before running.
begin;

alter table public.parent_messages add column if not exists edited_at timestamptz;

create or replace function public.parent_message_role()
returns text language sql stable set search_path = pg_catalog as $$
  select case lower(auth.jwt() ->> 'email')
    when 'pappa@visitation.local' then 'pappa'
    when 'mamma@visitation.local' then 'mamma'
    else null
  end
$$;

drop policy if exists "Parents insert their own messages" on public.parent_messages;
create policy "Parents insert their own messages" on public.parent_messages
  as restrictive for insert to authenticated
  with check (public.parent_message_role() is not null and sender_role = public.parent_message_role());

drop policy if exists "Parents update messages" on public.parent_messages;
create policy "Parents update messages" on public.parent_messages
  as restrictive for update to authenticated
  using (public.parent_message_role() is not null)
  with check (public.parent_message_role() is not null);

drop policy if exists "Only Pappa deletes his messages" on public.parent_messages;
create policy "Only Pappa deletes his messages" on public.parent_messages
  as restrictive for delete to authenticated
  using (public.parent_message_role() = 'pappa' and sender_role = 'pappa');

create or replace function public.guard_parent_message_changes()
returns trigger language plpgsql set search_path = pg_catalog as $$
declare
  actor text := public.parent_message_role();
begin
  if actor is null then
    raise exception 'Only configured parents can change messages';
  end if;

  if tg_op = 'INSERT' then
    if new.sender_role is distinct from actor or new.read_by_pappa or new.read_by_mamma
       or new.reaction is not null or new.edited_at is not null
       or length(btrim(new.body)) = 0 or length(new.body) > 1000 then
      raise exception 'Invalid new message';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id or new.sender_role is distinct from old.sender_role
     or new.created_at is distinct from old.created_at or new.edited_at is distinct from old.edited_at then
    raise exception 'Message metadata cannot be changed';
  end if;

  if new.body is distinct from old.body then
    if old.sender_role <> actor or length(btrim(new.body)) = 0 or length(new.body) > 1000 then
      raise exception 'Only the sender can edit a nonempty message';
    end if;
    new.edited_at := now();
  end if;

  if new.reaction is distinct from old.reaction and old.sender_role = actor then
    raise exception 'Only the recipient can react';
  end if;
  if new.read_by_pappa is distinct from old.read_by_pappa and (actor <> 'pappa' or old.sender_role = actor)
     or new.read_by_mamma is distinct from old.read_by_mamma and (actor <> 'mamma' or old.sender_role = actor) then
    raise exception 'Only the recipient can change read status';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_parent_message_changes on public.parent_messages;
create trigger guard_parent_message_changes before insert or update on public.parent_messages
  for each row execute function public.guard_parent_message_changes();

commit;
