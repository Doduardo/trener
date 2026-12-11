import { useLiveQuery } from 'dexie-react-hooks'
import { getSetting, setSetting } from '../data/core'

/**
 * What the account is used for. A coach keeps clients, plans and payments; "self" only logs their own workouts.
 * This is a way of showing the app, not a lock: every account only ever sees its own data (the server enforces that).
 * Accounts and phones made before this existed have no value and count as coach.
 */
export type Role = 'coach' | 'self'

export const ROLE_KEY = 'account_role'

export const parseRole = (v: unknown): Role | undefined => (v === 'coach' || v === 'self' ? v : undefined)

/** undefined while it is being read, otherwise the role (coach when nothing was chosen). */
export function useRole(): Role | undefined {
  return useLiveQuery(async () => parseRole(await getSetting(ROLE_KEY)) ?? 'coach', [], undefined)
}

/** True for coaches, and while the role is still loading (so nothing flashes away). */
export const useIsCoach = (): boolean => useRole() !== 'self'

export async function setRole(role: Role): Promise<void> {
  // For "self", getCurrentClient always answers with "me", whatever client was open before
  await setSetting(ROLE_KEY, role)
}
