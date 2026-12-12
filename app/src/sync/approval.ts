import { useSyncExternalStore } from 'react'
import { SyncError, supabase, syncConfigured } from './supabase'

/**
 * A new account can use the app only after the main admin approves it (supabase/0004_signup_approval.sql).
 * Until that file has been run on the project, the table is missing and everybody counts as approved,
 * so the app keeps working as before.
 */
export type Access = 'approved' | 'pending' | 'rejected'

const NETWORK = /fetch|network|timeout|load failed|offline/i
const MISSING = /PGRST20[245]|42P01|42883|does not exist|schema cache|Could not find the (table|function)/i

interface PgError {
  message: string
  code?: string
}

const isMissing = (e: PgError) => MISSING.test((e.code ?? '') + ' ' + e.message)

function fail(e: PgError): never {
  throw new SyncError(e.message, NETWORK.test(e.message))
}

/** What the server says about this account. Throws a SyncError when it cannot be reached. */
export async function fetchAccess(userId: string): Promise<Access> {
  const { data, error } = await supabase().from('account_status').select('status').eq('user_id', userId).maybeSingle()
  if (error) {
    if (isMissing(error)) return 'approved'
    fail(error)
  }
  if (!data) return 'pending' // a row is made for every account; none means something went wrong, so keep the data closed
  return data.status === 'approved' ? 'approved' : data.status === 'rejected' ? 'rejected' : 'pending'
}

// What this phone last heard, so the app opens in a gym with no signal
const key = (id: string) => 'forge-access-' + id
export const cachedAccess = (id: string): Access | null => {
  try {
    const v = localStorage.getItem(key(id))
    return v === 'approved' ? 'approved' : null
  } catch {
    return null
  }
}
export const rememberAccess = (id: string, a: Access): void => {
  try {
    if (a === 'approved') localStorage.setItem(key(id), 'approved')
    else localStorage.removeItem(key(id))
  } catch {
    /* private mode: the check just runs every time */
  }
}

// ---------- the admin's side ----------

export interface AccountRow {
  user_id: string
  email: string
  status: Access
  created_at: string
  decided_at: string | null
}

export interface ApprovalState {
  /** null until it is known; false for everyone but the admin */
  admin: boolean | null
  /** The id of the signed-in account, once known (the admin cannot change their own access). */
  me: string | null
  requireApproval: boolean
  accounts: AccountRow[]
  pending: number
}

let state: ApprovalState = { admin: null, me: null, requireApproval: true, accounts: [], pending: 0 }
const listeners = new Set<() => void>()
const set = (s: ApprovalState) => {
  state = s
  listeners.forEach((f) => f())
}

export const useApproval = (): ApprovalState =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f)
      return () => void listeners.delete(f)
    },
    () => state,
    () => state,
  )

/** Asks the server who is waiting. Safe to call often; a non-admin only asks once. */
export async function refreshApproval(): Promise<void> {
  if (!syncConfigured) return
  try {
    if (state.admin === null) {
      const { data: me } = await supabase().auth.getSession() // from the phone, no request
      const id = me.session?.user.id
      if (!id) return
      const { data, error } = await supabase().from('admins').select('user_id').eq('user_id', id).maybeSingle()
      if (error && !isMissing(error)) return
      if (error || !data) return set({ ...state, admin: false })
      state = { ...state, admin: true, me: id }
    }
    if (!state.admin) return
    const { data, error } = await supabase().rpc('admin_overview')
    if (error) return
    const o = data as { require_approval: boolean; accounts: AccountRow[] }
    set({ admin: true, me: state.me, requireApproval: o.require_approval, accounts: o.accounts, pending: o.accounts.filter((a) => a.status === 'pending').length })
  } catch {
    /* offline: try again at the next round */
  }
}

let timer: ReturnType<typeof setInterval> | undefined

/** Keeps the list of waiting accounts fresh while the app is open. Returns what stops it. */
export function startApprovalPolling(): () => void {
  if (!syncConfigured) return () => undefined
  void refreshApproval()
  const wake = () => {
    if (document.visibilityState === 'visible') void refreshApproval()
  }
  clearInterval(timer)
  timer = setInterval(wake, 30_000)
  document.addEventListener('visibilitychange', wake)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', wake)
  }
}

/** Forgets what was loaded: another account is signing in. */
export function resetApproval(): void {
  set({ admin: null, me: null, requireApproval: true, accounts: [], pending: 0 })
}

export async function decideAccount(userId: string, status: 'approved' | 'rejected'): Promise<boolean> {
  const { error } = await supabase().rpc('admin_decide', { p_user: userId, p_status: status })
  await refreshApproval()
  return !error
}

export async function setRequireApproval(on: boolean): Promise<boolean> {
  const { error } = await supabase().rpc('admin_require_approval', { p_on: on })
  await refreshApproval()
  return !error
}
