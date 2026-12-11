-- Treningovy dennik: server storage for sync.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- One generic table instead of one table per screen's data: the app keeps the
-- real, indexed copy in the phone (IndexedDB) and this table only mirrors it.
-- `tbl` + `id` say which app row a record is, `data` is the row as JSON.
-- Deleting a row on a device sets `deleted = true` here (a tombstone), so other
-- devices learn about the delete the next time they sync.

create table if not exists public.records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  tbl        text        not null check (tbl in (
                 'clients', 'exercises', 'routine_folders', 'routines', 'routine_exercises',
                 'routine_sets', 'plans', 'plan_items', 'workouts', 'workout_exercises',
                 'workout_sets', 'body_measurements', 'payments', 'settings')),
  id         text        not null check (length(id) between 1 and 64),
  data       jsonb       not null default '{}'::jsonb,
  -- time of the change on the device, UTC epoch ms; the newer change wins
  updated_at bigint      not null,
  deleted    boolean     not null default false,
  -- set by the server on every write; devices ask for "everything since X"
  synced_at  timestamptz not null default clock_timestamp(),
  primary key (user_id, tbl, id)
);

create index if not exists records_pull on public.records (user_id, synced_at);

-- On every write: stamp the server time, and ignore a write that is older than
-- what is already stored (a device that was offline for a week must not undo
-- newer edits made on another device).
create or replace function public.records_guard() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists records_guard on public.records;
create trigger records_guard
  before insert or update on public.records
  for each row execute function public.records_guard();

-- Access: a signed-in user sees and changes only their own rows.
-- There is deliberately no delete policy: rows are only ever marked deleted.
alter table public.records enable row level security;

drop policy if exists records_select on public.records;
create policy records_select on public.records for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists records_insert on public.records;
create policy records_insert on public.records for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists records_update on public.records;
create policy records_update on public.records for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.records from anon;
grant select, insert, update on public.records to authenticated;
