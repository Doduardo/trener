import { db } from '../data/db'

/** Right after the app opens nothing is typed yet, so a waiting update can still reload it. */
export const FRESH_MS = 10_000

/**
 * When a new version is waiting: reload only when it cannot cost anything. That is no workout running,
 * and either the app was opened just now or it is in the background (the person switched away from it).
 * Otherwise wait for the next such moment; the update is never lost.
 */
export function canUpdateNow(state: { workoutActive: boolean; hidden: boolean; sinceOpenMs: number }): boolean {
  if (state.workoutActive) return false
  return state.hidden || state.sinceOpenMs < FRESH_MS
}

/** Wire the service worker's "new version waiting" to canUpdateNow. `apply` reloads into the new version. */
export function applyUpdateWhenSafe(apply: () => void): () => void {
  let waiting = false
  let applied = false

  const check = async () => {
    if (!waiting || applied) return
    let workoutActive = true // if the database cannot be read, do not risk it
    try {
      workoutActive = (await db.workouts.where('status').equals('active').count()) > 0
    } catch {
      // keep waiting
    }
    if (!canUpdateNow({ workoutActive, hidden: document.visibilityState === 'hidden', sinceOpenMs: performance.now() })) return
    applied = true
    apply()
  }

  document.addEventListener('visibilitychange', () => void check())
  return () => {
    waiting = true
    void check()
  }
}
