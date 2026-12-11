import { createClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Remote, RemoteRow } from './engine'
import type { SharedRemote, SharedRow } from './shared'
import { parseRole } from '../lib/role'
import type { Role } from '../lib/role'
import { t } from '../i18n'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** False in development and tests without a project: the app then works on this phone only, with no login. */
export const syncConfigured = Boolean(url && anonKey)

let client: SupabaseClient | null = null

export function supabase(): SupabaseClient {
  if (!syncConfigured) throw new Error(t('Synchronizácia nie je nastavená.'))
  // The anon key is public by design; what protects the data is the login and the row level security
  client ??= createClient(url!, anonKey!, {
    // The address bar belongs to the router (#/…), so never look for a login token in it
    // PKCE: Google sends the person back with ?code=… before the #, so the router's hash stays free (see completeOAuthRedirect)
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce', storageKey: 'treningovy-dennik-auth' },
  })
  return client
}

/** Who is signed in. `role` is what they said at sign-up, when they did. */
export interface AppUser {
  id: string
  email: string
  role?: Role
}

/** The signed-in person as stored on this phone. Works offline: it does not ask the server. */
export function storedUser(): AppUser | null {
  try {
    const raw = localStorage.getItem('treningovy-dennik-auth')
    if (!raw) return null
    const user = (JSON.parse(raw) as { user?: { id?: unknown; email?: unknown; user_metadata?: { role?: unknown } } }).user
    return typeof user?.id === 'string' ? { id: user.id, email: typeof user.email === 'string' ? user.email : '', role: parseRole(user.user_metadata?.role) } : null
  } catch {
    return null
  }
}

// ---------- forgotten password ----------

/**
 * True from the moment a password-reset code or link has signed the person in until they have chosen a new password.
 * While it is on, the app shows the "new password" screen instead of opening.
 */
let recovering = false
const recoveryListeners = new Set<() => void>()

export function setRecovering(on: boolean): void {
  if (recovering === on) return
  recovering = on
  recoveryListeners.forEach((f) => f())
}

export const useRecovering = (): boolean =>
  useSyncExternalStore(
    (f) => {
      recoveryListeners.add(f)
      return () => void recoveryListeners.delete(f)
    },
    () => recovering,
    () => recovering,
  )

type Outcome = 'ok' | 'offline' | 'rate' | 'failed'

function outcomeOf(error: { message: string; status?: number }): Exclude<Outcome, 'ok'> {
  if (error.status === 429 || /rate limit|after \d+ seconds/i.test(error.message)) return 'rate'
  if (/fetch|network|load failed|timeout/i.test(error.message)) return 'offline'
  return 'failed'
}

/** Sends the e-mail with a code and a link. Says "ok" whether or not the address has an account, so it cannot be used to find out. */
export async function requestPasswordReset(email: string): Promise<Outcome> {
  try {
    const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: returnUrl() })
    return error ? outcomeOf(error) : 'ok'
  } catch {
    return 'offline'
  }
}

/** The code from the e-mail signs the person in; the new-password screen then takes over until they have set one. */
export async function verifyRecoveryCode(email: string, code: string): Promise<Outcome | 'invalid'> {
  // before, not after: the sign-in itself would otherwise open the app for a moment
  setRecovering(true)
  try {
    const { error } = await supabase().auth.verifyOtp({ email, token: code, type: 'recovery' })
    if (!error) return 'ok'
    setRecovering(false)
    return /expired|invalid|token/i.test(error.message) && error.status !== 429 ? 'invalid' : outcomeOf(error)
  } catch {
    setRecovering(false)
    return 'offline'
  }
}

/** Sets the new password for the person who is signed in through a reset code or link. */
export async function setNewPassword(password: string): Promise<Outcome | 'weak' | 'same'> {
  try {
    const { error } = await supabase().auth.updateUser({ password })
    if (!error) {
      setRecovering(false)
      return 'ok'
    }
    if (/same|different from the old/i.test(error.message)) return 'same'
    if (/password/i.test(error.message)) return 'weak'
    return outcomeOf(error)
  } catch {
    return 'offline'
  }
}

export type SignUpResult = 'signed-in' | 'confirm' | 'refused' | 'exists' | 'weak' | 'offline' | 'rate' | 'failed'

/** Makes an account. The chosen role travels with it, so every phone that signs in knows it. */
export async function signUpWithEmail(email: string, password: string, role: Role): Promise<SignUpResult> {
  try {
    const { data, error } = await supabase().auth.signUp({ email, password, options: { data: { role }, emailRedirectTo: returnUrl() } })
    if (error) {
      const m = error.message
      if (/signups? (are |is )?(not allowed|disabled)|not allowed/i.test(m)) return 'refused'
      if (/already|registered/i.test(m)) return 'exists'
      if (/password/i.test(m)) return 'weak'
      if (error.status === 429 || /rate limit/i.test(m)) return 'rate'
      if (/fetch|network|load failed|timeout/i.test(m)) return 'offline'
      return 'failed'
    }
    // With e-mail confirmation on, a repeat sign-up looks like success but carries no identities
    if (data.user && data.user.identities?.length === 0) return 'exists'
    return data.session ? 'signed-in' : 'confirm'
  } catch {
    return 'offline'
  }
}

/** Where Google (through Supabase) sends the person back to: this page, without the #route. Must be in the project's redirect list. */
const returnUrl = () => window.location.origin + window.location.pathname

/** Leaves for Google's sign-in page. Resolves with an error only when it could not even leave. */
export async function signInWithGoogle(): Promise<{ message: string } | null> {
  const { error } = await supabase().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: returnUrl() } })
  return error ?? null
}

const OAUTH_PARAMS = ['code', 'error', 'error_description']
const hasOAuthParams = () => OAUTH_PARAMS.some((k) => new URLSearchParams(window.location.search).has(k))

/** True when this page load is the return from Google, with a code or an error still in the address. */
export const returningFromOAuth = () => syncConfigured && hasOAuthParams()

let finishing: Promise<string | null> | null = null

/**
 * Turns the code in the address into a stored session, then removes it from the address.
 * Resolves to a message when Google or Supabase refused, otherwise null. Safe to call twice (the code works once).
 */
export function completeOAuthRedirect(): Promise<string | null> {
  finishing ??= (async () => {
    const params = new URLSearchParams(window.location.search)
    const refused = params.get('error_description') ?? params.get('error')
    const code = params.get('code')
    // Drop the code from the address at once, so a reload never tries it again
    for (const k of OAUTH_PARAMS) params.delete(k)
    const rest = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : '') + window.location.hash)
    if (refused) return /signups? not allowed|not allowed/i.test(refused) ? 'no_access' : 'failed'
    if (!code) return null
    try {
      const { error } = await supabase().auth.exchangeCodeForSession(code)
      return error ? 'failed' : null
    } catch {
      return 'offline'
    }
  })()
  return finishing
}

export class SyncError extends Error {
  offline: boolean
  constructor(message: string, offline: boolean) {
    super(message)
    this.offline = offline
  }
}

const NETWORK = /fetch|network|timeout|load failed|offline/i

function fail(error: { message: string }): never {
  throw new SyncError(error.message, NETWORK.test(error.message))
}

/** The `records` table of the Supabase project (see supabase/0001_init.sql). */
export function supabaseRemote(): Remote {
  const sb = supabase()
  return {
    async push(rows: RemoteRow[]) {
      const { error } = await sb
        .from('records')
        .upsert(
          rows.map((r) => ({ tbl: r.tbl, id: r.id, data: r.data, updated_at: r.updated_at, deleted: r.deleted })),
          { onConflict: 'user_id,tbl,id' },
        )
      if (error) fail(error)
    },
    async pull(since: string | null, limit: number) {
      let q = sb.from('records').select('tbl,id,data,updated_at,deleted,synced_at').order('synced_at', { ascending: true }).limit(limit)
      if (since) q = q.gt('synced_at', since)
      const { data, error } = await q
      if (error) fail(error)
      return (data ?? []) as RemoteRow[]
    },
  }
}

/** The `shared_exercises` table (see supabase/0002_shared_exercises.sql). */
export function supabaseSharedRemote(): SharedRemote {
  const sb = supabase()
  return {
    async push(rows) {
      const { error } = await sb.from('shared_exercises').upsert(rows, { onConflict: 'id' })
      if (error) fail(error)
    },
    async pull(since, limit) {
      let q = sb.from('shared_exercises').select('id,owner_id,name,muscle_primary,equipment,type,updated_at').order('updated_at', { ascending: true }).limit(limit)
      if (since) q = q.gt('updated_at', since)
      const { data, error } = await q
      if (error) fail(error)
      return (data ?? []) as SharedRow[]
    },
  }
}
