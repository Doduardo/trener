import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Remote, RemoteRow } from './engine'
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
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'treningovy-dennik-auth' },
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
