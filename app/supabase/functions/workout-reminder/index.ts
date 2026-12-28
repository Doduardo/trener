// Sparta: tells an account's phones that a workout was left running.
//
// Called by the database every 5 minutes when there is something to say (supabase/0005_workout_reminder.sql):
// { due: [{ user_id, running_ms }] }. The database decides who and when; this only sends.
//
// Secrets (Supabase -> Edge Functions -> Secrets): WEBHOOK_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT,
// the same as for new-signup. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase to the function
// itself; they never leave the server. Deploy with "Verify JWT" off: the database has no login, the secret guards it.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** How long the workout has been running, in words: hours up to two days, then days. */
function howLong(ms: number): string {
  const h = Math.max(1, Math.floor(ms / 3_600_000))
  return h < 48 ? h + ' h' : Math.floor(h / 24) + ' dni'
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'POST only' })
  const secret = Deno.env.get('WEBHOOK_SECRET')
  if (!secret || req.headers.get('x-webhook-secret') !== secret) return reply(401, { error: 'no' })

  let due: { user_id: string; running_ms: number }[]
  try {
    due = (await req.json()).due ?? []
  } catch {
    return reply(400, { error: 'bad body' })
  }

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)
  let sent = 0
  for (const d of due) {
    const { data: subs } = await sb.from('push_subscriptions').select('endpoint,p256dh,auth').eq('user_id', d.user_id)
    const payload = JSON.stringify({
      title: 'Tréning stále beží',
      body: 'Beží už ' + howLong(Number(d.running_ms)) + ' a dlho nepribudla žiadna séria. Ak je po ňom, ukonči ho.',
      tag: 'workout-running',
      url: '#/workout',
    })
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 43_200, urgency: 'high' })
        sent++
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        if (code === 404 || code === 410) await sb.from('push_subscriptions').delete().eq('user_id', d.user_id).eq('endpoint', s.endpoint)
        else console.error('push failed', code)
      }
    }
  }
  return reply(200, { sent })
})
