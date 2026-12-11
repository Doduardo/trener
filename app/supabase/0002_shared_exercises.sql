-- Forge: exercises shared between accounts.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
--
-- A person can publish a custom exercise (name, muscle, equipment, type; nothing else).
-- Every signed-in account can read the list and the app copies new ones into the
-- phone's own exercise list. Only the account that published an exercise can change
-- or remove it. Clients, workouts and payments stay private in `records`.

create table if not exists public.shared_exercises (
  id             text        primary key check (length(id) between 1 and 64),
  owner_id       uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  name           text        not null check (length(name) between 1 and 80),
  muscle_primary text        not null check (length(muscle_primary) between 1 and 40),
  equipment      text        not null check (length(equipment) between 1 and 40),
  type           text        not null check (type in ('weight_reps', 'bodyweight_reps', 'duration')),
  -- set by the server on every write; devices ask for "everything since X"
  updated_at     timestamptz not null default clock_timestamp()
);

create index if not exists shared_exercises_pull on public.shared_exercises (updated_at);

create or replace function public.shared_exercises_stamp() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists shared_exercises_stamp on public.shared_exercises;
create trigger shared_exercises_stamp
  before insert or update on public.shared_exercises
  for each row execute function public.shared_exercises_stamp();

alter table public.shared_exercises enable row level security;

drop policy if exists shared_exercises_select on public.shared_exercises;
create policy shared_exercises_select on public.shared_exercises for select to authenticated
  using (true);

drop policy if exists shared_exercises_insert on public.shared_exercises;
create policy shared_exercises_insert on public.shared_exercises for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists shared_exercises_update on public.shared_exercises;
create policy shared_exercises_update on public.shared_exercises for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists shared_exercises_delete on public.shared_exercises;
create policy shared_exercises_delete on public.shared_exercises for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.shared_exercises from anon;
grant select, insert, update, delete on public.shared_exercises to authenticated;
