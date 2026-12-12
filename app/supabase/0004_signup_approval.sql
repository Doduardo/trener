-- Forge: a new account can use the app only after the main admin approves it.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
--
-- What it does
--  * account_status: one row per account, "pending", "approved" or "rejected".
--    Every account that exists when you run this is approved (nobody is locked out).
--    A new sign-up (e-mail or Google) becomes "pending" while approval is required.
--  * admins: the accounts that may approve. You add yourself below (step 2).
--  * The data tables (records, shared_exercises, push_subscriptions, rest_alarms) accept only approved accounts,
--    so a pending account gets nothing from the server even if someone tampers with the app.
--  * admin_* functions: what the screen "Profil > Schvaľovanie registrácií" calls. They check on the server that
--    the caller is an admin.
--  * approval_settings: the switch "Vyžadovať schválenie". Off = new accounts are approved at once.

-- 1. tables ------------------------------------------------------------------------------------------------

create table if not exists public.account_status (
  user_id    uuid        primary key references auth.users (id) on delete cascade,
  email      text        not null default '',
  status     text        not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table if not exists public.approval_settings (
  id               boolean primary key default true check (id),
  require_approval boolean not null default true
);
insert into public.approval_settings (id) values (true) on conflict do nothing;

alter table public.account_status enable row level security;
alter table public.admins enable row level security;
alter table public.approval_settings enable row level security;

-- an account may read only its own row; nobody changes these tables directly (the functions below do it)
drop policy if exists account_status_own on public.account_status;
create policy account_status_own on public.account_status for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists admins_own on public.admins;
create policy admins_own on public.admins for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.account_status, public.admins, public.approval_settings from anon, authenticated;
grant select on public.account_status, public.admins to authenticated;

-- 2. helpers -----------------------------------------------------------------------------------------------

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;

create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.account_status where user_id = (select auth.uid()) and status = 'approved') $$;

revoke all on function public.is_admin(), public.is_approved() from public, anon;
grant execute on function public.is_admin(), public.is_approved() to authenticated;

-- 3. a new account starts as pending ---------------------------------------------------------------------------

create or replace function public.account_status_new() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare need boolean;
begin
  select require_approval into need from public.approval_settings where id;
  insert into public.account_status (user_id, email, status, decided_at)
  values (new.id, coalesce(new.email, ''), case when coalesce(need, true) then 'pending' else 'approved' end,
          case when coalesce(need, true) then null else now() end)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists account_status_new on auth.users;
create trigger account_status_new after insert on auth.users
  for each row execute function public.account_status_new();

-- everyone who already has an account stays in
insert into public.account_status (user_id, email, status, decided_at)
select id, coalesce(email, ''), 'approved', now() from auth.users
on conflict (user_id) do nothing;

-- 4. the admin's functions ---------------------------------------------------------------------------------

create or replace function public.admin_overview() returns json
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not an admin' using errcode = '42501'; end if;
  return json_build_object(
    'require_approval', (select require_approval from public.approval_settings where id),
    'accounts', coalesce((select json_agg(json_build_object('user_id', user_id, 'email', email, 'status', status, 'created_at', created_at, 'decided_at', decided_at) order by created_at desc) from public.account_status), '[]'::json)
  );
end;
$$;

create or replace function public.admin_decide(p_user uuid, p_status text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not an admin' using errcode = '42501'; end if;
  if p_status not in ('approved', 'rejected') then raise exception 'bad status'; end if;
  if p_user = (select auth.uid()) then raise exception 'cannot change your own access'; end if;
  update public.account_status set status = p_status, decided_at = now() where user_id = p_user;
end;
$$;

create or replace function public.admin_require_approval(p_on boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not an admin' using errcode = '42501'; end if;
  update public.approval_settings set require_approval = p_on where id;
end;
$$;

revoke all on function public.admin_overview(), public.admin_decide(uuid, text), public.admin_require_approval(boolean) from public, anon;
grant execute on function public.admin_overview(), public.admin_decide(uuid, text), public.admin_require_approval(boolean) to authenticated;

-- 5. the data tables accept approved accounts only ---------------------------------------------------------

drop policy if exists records_select on public.records;
create policy records_select on public.records for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_approved()));
drop policy if exists records_insert on public.records;
create policy records_insert on public.records for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_approved()));
drop policy if exists records_update on public.records;
create policy records_update on public.records for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_approved()))
  with check (user_id = (select auth.uid()) and (select public.is_approved()));

drop policy if exists shared_exercises_select on public.shared_exercises;
create policy shared_exercises_select on public.shared_exercises for select to authenticated
  using ((select public.is_approved()));
drop policy if exists shared_exercises_insert on public.shared_exercises;
create policy shared_exercises_insert on public.shared_exercises for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.is_approved()));
drop policy if exists shared_exercises_update on public.shared_exercises;
create policy shared_exercises_update on public.shared_exercises for update to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_approved()))
  with check (owner_id = (select auth.uid()) and (select public.is_approved()));

drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_approved()))
  with check (user_id = (select auth.uid()) and (select public.is_approved()));
drop policy if exists rest_alarms_own on public.rest_alarms;
create policy rest_alarms_own on public.rest_alarms for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_approved()))
  with check (user_id = (select auth.uid()) and (select public.is_approved()));

-- 6. YOU: make yourself the admin (run this once, with your own e-mail, as a separate query) ----------------
--
--   insert into public.admins (user_id) select id from auth.users where email = 'tvoj@email.sk';
--
-- Then, for the notification when someone signs up, see supabase/functions/new-signup/index.ts.
