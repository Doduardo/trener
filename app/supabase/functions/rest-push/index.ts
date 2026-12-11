// Forge: sends the "rest is over" notification.
//
// The phone calls this when a rest starts: { alarm_id, fire_at, title, body }. The function answers at once
// and keeps running in the background until `fire_at`, then checks that the alarm is still in `rest_alarms`
// (the phone removes it when the rest was skipped or changed) and sends a Web Push to the account's phones.
// An Edge Function may only run for a limited time, so a long wait is passed on to a fresh call of itself.
//
// Secrets (Supabase -> Edge Functions -> Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
// SUPABASE_URL and SUPABASE_ANON_KEY are provided by Supabase itself. The caller's own login is used for
// every database read, so row level security applies: nothing here can see another account's rows.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }

const CHUNK_MS = 100_000
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type', 'access-control-allow-methods': 'POST, OPTIONS' }
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

interface Job {
  alarm_id: string
  fire_at: string
  title: string
  body: string
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'POST only' })
  const auth = req.headers.get('Authorization')
  if (!auth) return reply(401, { error: 'not signed in' })

  let job: Job
  try {
    const j = await req.json()
    job = { alarm_id: String(j.alarm_id ?? ''), fire_at: String(j.fire_at ?? ''), title: String(j.title ?? 'Forge').slice(0, 80), body: String(j.body ?? '').slice(0, 160) }
  } catch {
    return reply(400, { error: 'bad body' })
  }
  const fireAt = Date.parse(job.fire_at)
  if (!job.alarm_id || job.alarm_id.length > 64 || Number.isNaN(fireAt)) return reply(400, { error: 'bad alarm' })
  if (fireAt - Date.now() > 15 * 60_000) return reply(400, { error: 'too far ahead' })

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
  const { data: who, error } = await sb.auth.getUser()
  if (error || !who.user) return reply(401, { error: 'not signed in' })

  EdgeRuntime.waitUntil(run(sb, auth, job, fireAt))
  return reply(202, { ok: true })
})

async function run(sb: ReturnType<typeof createClient>, auth: string, job: Job, fireAt: number) {
  try {
    const left = fireAt - Date.now()
    if (left > CHUNK_MS) {
      // too long for one call: wait a part of it, then hand over to a new call
      await sleep(CHUNK_MS)
      await fetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/rest-push', {
        method: 'POST',
        headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY')!, 'content-type': 'application/json' },
        body: JSON.stringify(job),
      })
      return
    }
    if (left > 0) await sleep(left)

    // still wanted? The phone removes or moves the alarm when the rest is skipped or changed.
    const { data: alarm } = await sb.from('rest_alarms').select('fire_at').eq('id', job.alarm_id).maybeSingle()
    if (!alarm || Math.abs(Date.parse(alarm.fire_at as string) - fireAt) > 1000) return

    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)
    const { data: subs } = await sb.from('push_subscriptions').select('endpoint,p256dh,auth')
    const payload = JSON.stringify({ title: job.title, body: job.body })
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 120, urgency: 'high' })
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        // the phone turned notifications off or the app was removed
        if (code === 404 || code === 410) await sb.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
      }
    }
    await sb.from('rest_alarms').delete().eq('id', job.alarm_id)
  } catch (e) {
    console.error('rest-push failed', e)
  }
}
