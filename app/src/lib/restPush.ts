import { supabase, syncConfigured } from '../sync/supabase'
import { t } from '../i18n'

// A notification when the rest is over, even with the phone locked: Web Push, sent by the `rest-push`
// function in the Supabase project (see supabase/functions/rest-push). It needs the public VAPID key in
// VITE_VAPID_PUBLIC_KEY; without it, or without an account, nothing here is offered.

const vapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
const ON = 'seria-rest-push'
const SCHEDULED = 'seria-rest-alarm'
/** The server waits this long after the rest ends. An app that is open at that moment cancels it, so the person is not told twice. */
const GRACE_MS = 3000

export type PushState = 'unavailable' | 'needs-install' | 'denied' | 'off' | 'on'

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export function restPushState(): PushState {
  if (!syncConfigured || !vapidKey) return 'unavailable'
  if (isIOS() && !isStandalone()) return 'needs-install'
  if (!supported()) return 'unavailable'
  if (Notification.permission === 'denied') return 'denied'
  return localStorage.getItem(ON) === '1' && Notification.permission === 'granted' ? 'on' : 'off'
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const raw = atob((base64Url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

/** Asks for permission, subscribes this phone and tells the server where to send. Must be called from a tap. */
export async function enableRestPush(): Promise<PushState> {
  if (restPushState() === 'unavailable' || restPushState() === 'needs-install') return restPushState()
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return restPushState()
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey!) }))
  const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error('incomplete push subscription')
  const { error } = await supabase().from('push_subscriptions').upsert({ endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth }, { onConflict: 'user_id,endpoint' })
  if (error) throw new Error(error.message)
  localStorage.setItem(ON, '1')
  return restPushState()
}

export async function disableRestPush(): Promise<void> {
  localStorage.removeItem(ON)
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await supabase().from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
      await sub.unsubscribe()
    }
  } catch {
    // offline: the server drops a dead subscription by itself the next time it tries it
  }
}

async function schedule(id: string, fireAt: number, body: string) {
  const sb = supabase()
  const iso = new Date(fireAt).toISOString()
  const { error } = await sb.from('rest_alarms').upsert({ id, fire_at: iso }, { onConflict: 'user_id,id' })
  if (error) throw new Error(error.message)
  await sb.functions.invoke('rest-push', { body: { alarm_id: id, fire_at: iso, title: 'SOKRATES', body } })
  localStorage.setItem(SCHEDULED, id)
}

/** The rest of this workout ends at `endsAt`: have the server remind the phone then. Best effort, never throws. */
export async function scheduleRestPush(workoutId: string, endsAt: number): Promise<void> {
  if (restPushState() !== 'on') return
  try {
    await schedule(workoutId, endsAt + GRACE_MS, t('Oddych skončil. Môžeš ísť na ďalšiu sériu.'))
  } catch {
    // no connection: the beep in the open app still works
  }
}

/** The rest was skipped, changed or is over with the app open: the server must not send it. Best effort. */
export async function cancelRestPush(workoutId: string): Promise<void> {
  if (localStorage.getItem(SCHEDULED) !== workoutId) return
  try {
    const { error } = await supabase().from('rest_alarms').delete().eq('id', workoutId)
    if (error) throw new Error(error.message)
    // forgotten only once the server has dropped it, so a failed attempt (no signal) is tried again next time
    localStorage.removeItem(SCHEDULED)
  } catch {
    // no connection: stays marked, cancelled the next time the app is open
  }
}

/** There is no workout any more (discarded, finished, or gone): an alarm left behind for it must not go off. */
export async function cancelStaleRestPush(): Promise<void> {
  const id = localStorage.getItem(SCHEDULED)
  if (id && id !== 'test') await cancelRestPush(id)
}

/** A notification in about 8 seconds, to try it with the phone locked. */
export async function testRestPush(): Promise<void> {
  await schedule('test', Date.now() + 8000, t('Takto vyzerá upozornenie po prestávke.'))
}
