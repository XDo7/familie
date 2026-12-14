-- Run after messages-editing-migration.sql, which defines parent_message_role().
begin;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('pappa', 'mamma')),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  updated_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

drop policy if exists "Users read own push subscriptions" on public.push_subscriptions;
create policy "Users read own push subscriptions" on public.push_subscriptions
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Parents insert own push subscriptions" on public.push_subscriptions;
create policy "Parents insert own push subscriptions" on public.push_subscriptions
  for insert to authenticated with check (auth.uid() = user_id and role = public.parent_message_role());
drop policy if exists "Parents update own push subscriptions" on public.push_subscriptions;
create policy "Parents update own push subscriptions" on public.push_subscriptions
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id and role = public.parent_message_role());
drop policy if exists "Users delete own push subscriptions" on public.push_subscriptions;
create policy "Users delete own push subscriptions" on public.push_subscriptions
  for delete to authenticated using (auth.uid() = user_id);

commit;
