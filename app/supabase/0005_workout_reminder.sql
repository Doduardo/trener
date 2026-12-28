-- Sparta: a notification when a workout was left running.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs 0001_init.sql and 0003_rest_push.sql, the function `workout-reminder`, and the secret below.
--
-- Every 5 minutes the database looks for workouts that are still active although no set was ticked for 90 minutes
-- (the same time as FORGOTTEN_MS in src/data/workouts.ts) and asks the function to notify the account's phones.
-- Each pause is reported once: a reminder comes again only if sets were ticked after it and the workout was then
-- forgotten again. Workouts older than 7 days are left alone.
--
-- The function accepts only calls that carry the secret WEBHOOK_SECRET (Edge Functions -> Secrets). The database
-- needs the same text, kept in the Vault. Run this once by itself, with your own text, and do not save it anywhere:
--   select vault.create_secret('<the same text as WEBHOOK_SECRET>', 'webhook_secret');

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.workout_reminders (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  workout_id text        not null,
  -- the last ticked set (or the start) the reminder was about, UTC epoch ms
  idle_since bigint      not null,
  sent_at    timestamptz not null default now(),
  primary key (user_id, workout_id, idle_since)
);
-- only the job below uses it: no policy, so no signed-in user can read or write it
alter table public.workout_reminders enable row level security;
revoke all on public.workout_reminders from anon, authenticated;

create or replace function public.remind_forgotten_workouts() returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  secret text;
  due jsonb;
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'webhook_secret';
  if secret is null then
    raise exception 'webhook_secret is missing in the Vault (see 0005_workout_reminder.sql)';
  end if;

  with running as (
    select w.user_id, w.id, (w.data ->> 'started_at')::numeric::bigint as started_at
    from public.records w
    where w.tbl = 'workouts' and not w.deleted and w.data ->> 'status' = 'active'
      and exists (select 1 from public.push_subscriptions p where p.user_id = w.user_id)
  ), idle as (
    select r.*, greatest(r.started_at, coalesce((
      select max((s.data ->> 'completed_at')::numeric::bigint)
      from public.records s
      where s.user_id = r.user_id and s.tbl = 'workout_sets' and not s.deleted and s.data ->> 'workout_id' = r.id
    ), 0)) as idle_since
    from running r
    where r.started_at > now_ms - 7 * 86400000::bigint
  ), fresh as (
    insert into public.workout_reminders (user_id, workout_id, idle_since)
    select user_id, id, idle_since from idle where now_ms - idle_since >= 90 * 60000
    on conflict do nothing
    returning user_id, workout_id
  )
  select jsonb_agg(jsonb_build_object('user_id', f.user_id, 'running_ms', now_ms - i.started_at))
  into due
  from fresh f join idle i on i.user_id = f.user_id and i.id = f.workout_id;

  if due is null then
    return 0;
  end if;
  perform net.http_post(
    url := 'https://aaqsdrqutythtowkfggg.supabase.co/functions/v1/workout-reminder',
    body := jsonb_build_object('due', due),
    headers := jsonb_build_object('content-type', 'application/json', 'x-webhook-secret', secret)
  );
  return jsonb_array_length(due);
end;
$$;
revoke all on function public.remind_forgotten_workouts() from public, anon, authenticated;

-- the same name replaces an earlier schedule
select cron.schedule('workout-reminder', '*/5 * * * *', 'select public.remind_forgotten_workouts()');
