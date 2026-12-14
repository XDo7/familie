-- The two parent identities are intentionally fixed in swap_parent_role().
-- Overrides are separate from visitation_days and vacations.
begin;

create table if not exists public.swap_requests (
  id uuid primary key default gen_random_uuid(),
  requested_by text not null check (requested_by in ('pappa', 'mamma')),
  target_date text not null check (target_date ~ '^\d{4}-\d{2}-\d{2}$'),
  proposed_status text not null check (proposed_status in ('pappa', 'mamma')),
  reason text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  responded_by text check (responded_by in ('pappa', 'mamma')),
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'pending' and responded_by is null and responded_at is null)
      or (status in ('accepted', 'declined') and responded_by is not null
          and responded_by <> requested_by and responded_at is not null))
);

create table if not exists public.day_overrides (
  date text primary key check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  override_status text not null check (override_status in ('pappa', 'mamma')),
  source_request_id uuid references public.swap_requests(id) on delete set null,
  note text,
  updated_at timestamptz not null default now()
);

create table if not exists public.handover_logistics (
  swap_date text primary key check (swap_date ~ '^\d{4}-\d{2}-\d{2}$'),
  pickup_text text,
  dropoff_text text,
  updated_at timestamptz not null default now()
);

create or replace function public.swap_parent_role()
returns text language sql stable set search_path = pg_catalog as $$
  select case lower(auth.jwt() ->> 'email')
    when 'xdoseven@gmail.com' then 'pappa'
    when 'mamma@visitation.local' then 'mamma'
    else null
  end
$$;

alter table public.swap_requests enable row level security;
alter table public.day_overrides enable row level security;
alter table public.handover_logistics enable row level security;

revoke all on public.swap_requests, public.day_overrides, public.handover_logistics
  from public, anon, authenticated;
grant select, insert, update on public.swap_requests to authenticated;
grant select on public.day_overrides, public.handover_logistics to anon, authenticated;
grant insert, update, delete on public.day_overrides, public.handover_logistics to authenticated;

drop policy if exists "Parents read swap requests" on public.swap_requests;
create policy "Parents read swap requests" on public.swap_requests for select to authenticated
  using (auth.role() = 'authenticated' and public.swap_parent_role() is not null);
drop policy if exists "Restrict swap request reads" on public.swap_requests;
create policy "Restrict swap request reads" on public.swap_requests as restrictive for select to public
  using (auth.role() = 'authenticated' and public.swap_parent_role() is not null);
drop policy if exists "Parents create swap requests" on public.swap_requests;
create policy "Parents create swap requests" on public.swap_requests for insert to authenticated
  with check (auth.role() = 'authenticated' and requested_by = public.swap_parent_role()
              and status = 'pending' and responded_by is null and responded_at is null);
drop policy if exists "Restrict swap request inserts" on public.swap_requests;
create policy "Restrict swap request inserts" on public.swap_requests as restrictive for insert to public
  with check (auth.role() = 'authenticated' and requested_by = public.swap_parent_role()
              and status = 'pending' and responded_by is null and responded_at is null);
drop policy if exists "Recipients respond to swap requests" on public.swap_requests;
create policy "Recipients respond to swap requests" on public.swap_requests for update to authenticated
  using (auth.role() = 'authenticated' and public.swap_parent_role() is not null
         and requested_by <> public.swap_parent_role() and status = 'pending')
  with check (auth.role() = 'authenticated' and public.swap_parent_role() is not null
              and requested_by <> public.swap_parent_role()
              and status in ('accepted', 'declined') and responded_by = public.swap_parent_role());
drop policy if exists "Restrict swap request updates" on public.swap_requests;
create policy "Restrict swap request updates" on public.swap_requests as restrictive for update to public
  using (auth.role() = 'authenticated' and public.swap_parent_role() is not null
         and requested_by <> public.swap_parent_role() and status = 'pending')
  with check (auth.role() = 'authenticated' and public.swap_parent_role() is not null
              and requested_by <> public.swap_parent_role()
              and status in ('accepted', 'declined') and responded_by = public.swap_parent_role());
drop policy if exists "Restrict swap request deletes" on public.swap_requests;
create policy "Restrict swap request deletes" on public.swap_requests as restrictive for delete to public using (false);

do $$
declare
  table_name text;
  action text;
  parent_check text := 'auth.role() = ''authenticated'' and public.swap_parent_role() is not null';
begin
  foreach table_name in array array['day_overrides', 'handover_logistics'] loop
    execute format('drop policy if exists %I on public.%I', 'Anyone reads ' || table_name, table_name);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', 'Anyone reads ' || table_name, table_name);
    foreach action in array array['insert', 'update', 'delete'] loop
      execute format('drop policy if exists %I on public.%I', 'Parents ' || action || ' ' || table_name, table_name);
      execute format('drop policy if exists %I on public.%I', 'Restrict ' || action || ' ' || table_name, table_name);
      if action = 'insert' then
        execute format('create policy %I on public.%I for insert to authenticated with check (%s)', 'Parents ' || action || ' ' || table_name, table_name, parent_check);
        execute format('create policy %I on public.%I as restrictive for insert to public with check (%s)', 'Restrict ' || action || ' ' || table_name, table_name, parent_check);
      elsif action = 'update' then
        execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', 'Parents ' || action || ' ' || table_name, table_name, parent_check, parent_check);
        execute format('create policy %I on public.%I as restrictive for update to public using (%s) with check (%s)', 'Restrict ' || action || ' ' || table_name, table_name, parent_check, parent_check);
      else
        execute format('create policy %I on public.%I for delete to authenticated using (%s)', 'Parents ' || action || ' ' || table_name, table_name, parent_check);
        execute format('create policy %I on public.%I as restrictive for delete to public using (%s)', 'Restrict ' || action || ' ' || table_name, table_name, parent_check);
      end if;
    end loop;
  end loop;
end $$;

-- RLS controls the actor and old/new state; this trigger protects every
-- immutable field and assigns response metadata on both SQL and RPC updates.
create or replace function public.guard_swap_request()
returns trigger language plpgsql set search_path = pg_catalog as $$
declare
  actor text := public.swap_parent_role();
begin
  if auth.role() is distinct from 'authenticated' or actor is null then
    raise exception 'Only parents can change swap requests' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    if new.requested_by is distinct from actor or new.status is distinct from 'pending'
       or new.responded_by is not null or new.responded_at is not null then
      raise exception 'Invalid swap request' using errcode = '42501';
    end if;
    new.created_at := now();
    return new;
  end if;
  if old.status <> 'pending' or old.requested_by = actor
     or new.status not in ('accepted', 'declined')
     or new.id is distinct from old.id
     or new.requested_by is distinct from old.requested_by
     or new.target_date is distinct from old.target_date
     or new.proposed_status is distinct from old.proposed_status
     or new.reason is distinct from old.reason
     or new.created_at is distinct from old.created_at
     or (new.responded_by is not null and new.responded_by is distinct from actor) then
    raise exception 'Invalid swap response' using errcode = '42501';
  end if;
  new.responded_by := actor;
  new.responded_at := now();
  return new;
end;
$$;
revoke all on function public.guard_swap_request() from public;
drop trigger if exists guard_swap_request on public.swap_requests;
create trigger guard_swap_request before insert or update on public.swap_requests
  for each row execute function public.guard_swap_request();

-- The override write participates in the same transaction as the response.
create or replace function public.apply_accepted_swap_request()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  if new.status = 'accepted' then
    insert into public.day_overrides (date, override_status, source_request_id, updated_at)
    values (new.target_date, new.proposed_status, new.id, now())
    on conflict (date) do update
      set override_status = excluded.override_status, source_request_id = excluded.source_request_id,
          updated_at = excluded.updated_at;
  end if;
  return new;
end;
$$;
revoke all on function public.apply_accepted_swap_request() from public;
drop trigger if exists apply_accepted_swap_request on public.swap_requests;
create trigger apply_accepted_swap_request after update on public.swap_requests
  for each row execute function public.apply_accepted_swap_request();

create or replace function public.respond_to_swap_request(p_request_id uuid, p_decision text)
returns public.swap_requests
language plpgsql
security invoker
set search_path = pg_catalog
as $$
declare
  actor text := public.swap_parent_role();
  request_row public.swap_requests;
begin
  if auth.role() is distinct from 'authenticated' or actor is null then
    raise exception 'Only parents can respond to swap requests' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('accepted', 'declined') then
    raise exception 'Decision must be accepted or declined' using errcode = '22023';
  end if;
  update public.swap_requests
  set status = p_decision
  where id = p_request_id and status = 'pending' and requested_by <> actor
  returning * into request_row;
  if not found then
    raise exception 'Swap request is unavailable or already decided' using errcode = 'P0001';
  end if;
  return request_row;
end;
$$;
revoke all on function public.respond_to_swap_request(uuid, text) from public, anon, authenticated;
grant execute on function public.respond_to_swap_request(uuid, text) to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['swap_requests', 'day_overrides', 'handover_logistics'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end $$;

commit;
