// Forge: tells the admin's phones that someone signed up and waits for approval.
//
// Called by a Database Webhook on INSERT into public.account_status (Supabase -> Database -> Webhooks ->
// Create: table account_status, event Insert, type "Supabase Edge Functions", function new-signup, and an
// HTTP header  x-webhook-secret: <a long random text you make up>).
// The same text goes into Edge Functions -> Secrets as WEBHOOK_SECRET.
//
// Secrets (Supabase -> Edge Functions -> Secrets): WEBHOOK_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
// (the last three are the same as for rest-push). SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase
// to the function itself; they never leave the server. Deploy with "Verify JWT" off, the webhook has no login.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'POST only' })
  const secret = Deno.env.get('WEBHOOK_SECRET')
  if (!secret || req.headers.get('x-webhook-secret') !== secret) return reply(401, { error: 'no' })

  let record: { status?: string; email?: string }
  try {
    record = (await req.json()).record ?? {}
  } catch {
    return reply(400, { error: 'bad body' })
  }
  if (record.status !== 'pending') return reply(200, { skipped: true })

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: admins } = await sb.from('admins').select('user_id')
  const ids = (admins ?? []).map((a) => a.user_id as string)
  if (ids.length === 0) return reply(200, { sent: 0 })
  const { data: subs } = await sb.from('push_subscriptions').select('endpoint,p256dh,auth').in('user_id', ids)

  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)
  // the address is shown in the notification, so it is cut short and stripped of anything odd
  const who = String(record.email ?? '').replace(/[^\w.+@-]/g, '').slice(0, 80)
  const payload = JSON.stringify({ title: 'Nová registrácia', body: who ? who + ' čaká na schválenie.' : 'Niekto čaká na schválenie.', tag: 'signup', url: '#/profile/approval' })
  let sent = 0
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86_400 })
      sent++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) await sb.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
    }
  }
  return reply(200, { sent })
})
