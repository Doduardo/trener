import { fold, getSetting, setSetting } from '../data/core'
import { db, now } from '../data/db'
import { CUSTOM_TYPES } from '../data/exercises'
import { EQUIPMENT, MUSCLES } from '../data/seed'
import type { Exercise } from '../data/types'

/** An exercise as the shared list on the server holds it. */
export interface SharedRow {
  id: string
  owner_id: string
  name: string
  muscle_primary: string
  equipment: string
  type: string
  updated_at: string
}

export type SharedPush = Omit<SharedRow, 'owner_id' | 'updated_at'>

export interface SharedRemote {
  push(rows: SharedPush[]): Promise<void>
  /** Rows changed after `since` (the server's own timestamp text), oldest first. */
  pull(since: string | null, limit: number): Promise<SharedRow[]>
}

const PUSHED = 'shared_pushed_at'
const PULLED = 'shared_pulled_at'
const PAGE = 500

/** Sends the exercises this account published (new or changed since the last time). */
export async function publishShared(remote: SharedRemote): Promise<number> {
  const since = Number((await getSetting(PUSHED)) ?? 0)
  const mine = (await db.exercises.toArray()).filter((e) => e.share === 'mine' && e.updated_at > since)
  if (mine.length === 0) return 0
  await remote.push(mine.map((e) => ({ id: e.id, name: e.name, muscle_primary: e.muscle_primary, equipment: e.equipment, type: e.type })))
  await setSetting(PUSHED, String(Math.max(...mine.map((e) => e.updated_at))))
  return mine.length
}

const validType = (t: string) => CUSTOM_TYPES.some((o) => o.value === t)
const valid = (r: SharedRow) =>
  typeof r.id === 'string' &&
  r.id.length > 0 &&
  typeof r.name === 'string' &&
  r.name.trim().length > 0 &&
  r.name.length <= 80 &&
  (MUSCLES as readonly string[]).includes(r.muscle_primary) &&
  (EQUIPMENT as readonly string[]).includes(r.equipment) &&
  validType(r.type)

/**
 * Copies other accounts' shared exercises into this phone's own list.
 * A name that is already in the list (a starter exercise, or one of yours) is not added a second time.
 * Returns how many were added or changed.
 */
export async function pullShared(remote: SharedRemote, myId: string): Promise<number> {
  let since = (await getSetting(PULLED)) ?? null
  let changed = 0
  for (;;) {
    const rows = await remote.pull(since, PAGE)
    if (rows.length === 0) break
    await db.transaction('rw', db.exercises, async () => {
      const all = await db.exercises.toArray()
      const names = new Set(all.filter((e) => !e.archived).map((e) => fold(e.name)))
      for (const r of rows) {
        if (r.owner_id === myId || !valid(r)) continue
        const have = all.find((e) => e.id === r.id)
        const t = now()
        if (have) {
          if (have.share !== 'theirs') continue
          if (have.name === r.name && have.muscle_primary === r.muscle_primary && have.equipment === r.equipment) continue
          await db.exercises.update(r.id, { name: r.name, muscle_primary: r.muscle_primary, equipment: r.equipment, updated_at: t })
          changed++
        } else if (!names.has(fold(r.name))) {
          const row: Exercise = {
            id: r.id,
            name: r.name.trim().replace(/\s+/g, ' '),
            muscle_primary: r.muscle_primary,
            muscles_secondary: [],
            equipment: r.equipment,
            type: r.type as Exercise['type'],
            is_custom: true,
            archived: false,
            share: 'theirs',
            created_at: t,
            updated_at: t,
          }
          await db.exercises.add(row)
          names.add(fold(row.name))
          changed++
        }
      }
    })
    since = rows[rows.length - 1].updated_at
    await setSetting(PULLED, since)
    if (rows.length < PAGE) break
  }
  return changed
}

/** One round: publish yours, then fetch the others'. Never throws: the shared list is a bonus, not part of syncing your data. */
export async function syncShared(remote: SharedRemote, myId: string): Promise<void> {
  try {
    await publishShared(remote)
    await pullShared(remote, myId)
  } catch {
    // the table may not exist yet (0002_shared_exercises.sql not run) or there is no connection: try again next time
  }
}
