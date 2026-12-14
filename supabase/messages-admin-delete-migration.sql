-- Run after messages-editing-migration.sql.
begin;

drop policy if exists "Only Pappa deletes his messages" on public.parent_messages;
drop policy if exists "Only Pappa deletes messages" on public.parent_messages;
create policy "Only Pappa deletes messages" on public.parent_messages
  as restrictive for delete to authenticated
  using (public.parent_message_role() = 'pappa');

commit;
