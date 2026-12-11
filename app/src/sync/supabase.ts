import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Remote, RemoteRow } from './engine'
import type { SharedRemote, SharedRow } from './shared'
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

/** The signed-in person as stored on this phone. Works offline: it does not ask the server. */
export function storedUser(): { id: string; email: string } | null {
  try {
    const raw = localStorage.getItem('treningovy-dennik-auth')
    if (!raw) return null
    const user = (JSON.parse(raw) as { user?: { id?: unknown; email?: unknown } }).user
    return typeof user?.id === 'string' ? { id: user.id, email: typeof user.email === 'string' ? user.email : '' } : null
  } catch {
    return null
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
