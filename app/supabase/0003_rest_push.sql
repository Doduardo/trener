-- Séria: a notification when the rest between sets is over, even with the phone locked.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
--
-- push_subscriptions: where to send a notification to (one row per phone that turned it on).
-- rest_alarms: the moment a running rest ends. The phone writes it when a rest starts and
-- removes it when the rest is skipped or the app is open at that moment; the function
-- `rest-push` (supabase/functions/rest-push) sends the notification if the alarm is still there.
-- Both tables are private: an account sees and changes only its own rows.

create table if not exists public.push_subscriptions (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint   text        not null check (length(endpoint) between 10 and 2000),
  p256dh     text        not null,
  auth       text        not null,
  created_at timestamptz not null default now(),
  primary key (user_id, endpoint)
);

create table if not exists public.rest_alarms (
  user_id uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id      text        not null check (length(id) between 1 and 64),
  fire_at timestamptz not null,
  primary key (user_id, id)
);

alter table public.push_subscriptions enable row level security;
alter table public.rest_alarms enable row level security;

drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists rest_alarms_own on public.rest_alarms;
create policy rest_alarms_own on public.rest_alarms for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.push_subscriptions, public.rest_alarms from anon;
grant select, insert, update, delete on public.push_subscriptions, public.rest_alarms to authenticated;
