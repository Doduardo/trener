import type { CoachDb } from '../data/db'
import { flushSyncQueue, isSyncTable, queueKey, REMOTE_FLAG, SHARED_SETTINGS, SYNC_TABLES } from './queue'
import type { QueueEntry, SyncTable } from './queue'

/** One record as the server stores it. `deleted` rows are tombstones: the row no longer exists. */
export interface RemoteRow {
  tbl: string
  id: string
  data: Record<string, unknown>
  /** When it changed on the device that wrote it (UTC epoch ms). The newer change wins. */
  updated_at: number
  deleted: boolean
  /** Server time of the write. Only present on rows coming from the server. */
  synced_at?: string
}

/** The server, as the engine sees it. Supabase in the app, an in-memory fake in tests. */
export interface Remote {
  /** Store rows. A row older than the stored one is ignored by the server. */
  push(rows: RemoteRow[]): Promise<void>
  /** Rows written after `since` (null = from the beginning), oldest first. */
  pull(since: string | null, limit: number): Promise<RemoteRow[]>
}

const PAGE = 1000
const PUSH_BATCH = 200
/** Pull a little before the saved cursor, so a write that committed late is not missed. */
const OVERLAP_MS = 10_000

// ---------- small state store ----------

async function getState<T>(db: CoachDb, key: string): Promise<T | undefined> {
  return (await db.sync_state.get(key))?.value as T | undefined
}
async function setState(db: CoachDb, key: string, value: unknown): Promise<void> {
  await db.sync_state.put({ key, value })
}

const pkOf = (tbl: SyncTable) => (tbl === 'settings' ? 'key' : 'id')

/** Same content, whatever the key order: what goes over the wire is JSON, so compare as JSON. */
function sameRow(a: unknown, b: unknown): boolean {
  const norm = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as object).filter(([, x]) => x !== undefined).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, x]) => [k, norm(x)])) : v
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b))
}

// ---------- push ----------

/** Send everything waiting in the queue. Throws when the server cannot be reached; the queue stays as it was. */
export async function pushPending(db: CoachDb, remote: Remote): Promise<number> {
  await flushSyncQueue(db)
  let sent = 0
  for (;;) {
    const entries = await db.sync_queue.orderBy('ts').limit(PUSH_BATCH).toArray()
    if (entries.length === 0) return sent
    const rows: RemoteRow[] = []
    for (const e of entries) {
      // What to send is read now, from the store: the queue only says which rows to look at
      const row = (await db.table(e.tbl).get(e.id)) as Record<string, unknown> | undefined
      rows.push({ tbl: e.tbl, id: e.id, data: row ?? {}, updated_at: e.ts, deleted: row === undefined })
    }
    await remote.push(rows)
    // Forget only entries that did not change while we were sending
    await db.transaction('rw', db.sync_queue, async () => {
      for (const e of entries) {
        const now = await db.sync_queue.get(e.key)
        if (now && now.ts === e.ts) await db.sync_queue.delete(e.key)
      }
    })
    sent += entries.length
  }
}

// ---------- pull ----------

/** Put server rows into the phone. A row this phone changed more recently stays as it is and goes out with the next push. */
async function applyRemote(db: CoachDb, rows: RemoteRow[]): Promise<number> {
  let applied = 0
  await db.transaction('rw', db.tables, async (tx) => {
    ;(tx as unknown as Record<string, unknown>)[REMOTE_FLAG] = true
    for (const r of rows) {
      if (!isSyncTable(r.tbl) || typeof r.id !== 'string' || r.id === '') continue
      const key = queueKey(r.tbl, r.id)
      const pending = await db.sync_queue.get(key)
      if (pending && pending.ts >= r.updated_at) continue
      const table = db.table(r.tbl)
      if (r.deleted) {
        if ((await table.get(r.id)) !== undefined) {
          await table.delete(r.id)
          applied++
        }
      } else {
        const data = r.data
        // Do not trust the shape blindly: a row must carry its own key
        if (!data || typeof data !== 'object' || data[pkOf(r.tbl)] !== r.id) continue
        if (!sameRow(await table.get(r.id), data)) {
          await table.put(data)
          applied++
        }
      }
      if (pending) await db.sync_queue.delete(key)
    }
  })
  return applied
}

/** Fetch everything new from the server. Returns how many rows changed here. */
export async function pullChanges(db: CoachDb, remote: Remote): Promise<number> {
  const saved = await getState<string>(db, 'cursor')
  let since: string | null = saved ? new Date(Date.parse(saved) - OVERLAP_MS).toISOString() : null
  let cursor = saved ?? null
  let applied = 0
  for (;;) {
    const rows = await remote.pull(since, PAGE)
    if (rows.length === 0) break
    applied += await applyRemote(db, rows)
    const last = rows[rows.length - 1]!.synced_at
    if (!last) break
    since = last
    if (cursor == null || Date.parse(last) > Date.parse(cursor)) cursor = last
    if (rows.length < PAGE) break
  }
  if (cursor && cursor !== saved) await setState(db, 'cursor', cursor)
  return applied
}

// ---------- first sync, and choosing a side ----------

/** True when this phone holds more than the rows the app creates by itself. */
export async function hasUserData(db: CoachDb): Promise<boolean> {
  const counts = await Promise.all(['workouts', 'routines', 'routine_folders', 'plans', 'payments', 'body_measurements'].map((t) => db.table(t).count()))
  if (counts.some((n) => n > 0)) return true
  const clients = await db.clients.toArray()
  if (clients.some((c) => !c.is_self)) return true
  const self = clients.find((c) => c.is_self)
  if (self && (self.name !== 'Ja' || self.notes !== '')) return true
  return (await db.exercises.toArray()).some((e) => e.is_custom && e.share !== 'theirs')
}

/** Queue every row for sending (as if it had just been edited). */
export async function markAllDirty(db: CoachDb): Promise<void> {
  const ts = Date.now()
  for (const tbl of SYNC_TABLES) {
    const ids = (await db.table(tbl).toCollection().primaryKeys()) as string[]
    const entries: QueueEntry[] = ids
      .filter((id) => tbl !== 'settings' || SHARED_SETTINGS.has(id))
      .map((id) => ({ key: queueKey(tbl, id), tbl, id, ts }))
    if (entries.length > 0) await db.sync_queue.bulkPut(entries)
  }
}

/** Empty the synced stores and the bookkeeping. */
export async function wipeData(db: CoachDb): Promise<void> {
  await flushSyncQueue(db)
  await db.transaction('rw', db.tables, async (tx) => {
    // Emptying the phone is not a delete: without the flag every row would go to the server as one
    ;(tx as unknown as Record<string, unknown>)[REMOTE_FLAG] = true
    for (const tbl of SYNC_TABLES) await db.table(tbl).clear()
    await db.sync_queue.clear()
    await db.sync_state.clear()
  })
}

export type BootstrapResult = 'ready' | 'conflict' | 'foreign'

/**
 * Decide, once per device and account, how this phone and the server first meet.
 *  - server empty:  this phone's data goes up
 *  - phone empty:   the server's data comes down
 *  - both have data, or the phone holds another account's data: the person chooses (resolveConflict)
 */
export async function bootstrap(db: CoachDb, remote: Remote, userId: string): Promise<BootstrapResult> {
  const owner = await getState<string>(db, 'owner')
  if (owner && owner !== userId) return 'foreign'
  if (await getState<boolean>(db, 'bootstrapped')) return 'ready'
  const remoteHas = (await remote.pull(null, 1)).length > 0
  const localHas = await hasUserData(db)
  if (remoteHas && localHas) return 'conflict'
  if (remoteHas) {
    await wipeData(db) // the rows the app created by itself must not compete with the server's
  } else {
    await markAllDirty(db)
  }
  await setState(db, 'owner', userId)
  await setState(db, 'bootstrapped', true)
  return 'ready'
}

/** The person chose: keep the server's data (this phone is emptied) or this phone's data (the server is made to match). */
export async function resolveConflict(db: CoachDb, userId: string, keep: 'server' | 'device'): Promise<void> {
  if (keep === 'server') {
    await wipeData(db)
  } else {
    await markAllDirty(db)
    await setState(db, 'reconcile', true)
  }
  await setState(db, 'owner', userId)
  await setState(db, 'bootstrapped', true)
}

/** Mark as deleted every row the server has and this phone does not. Used when this phone's data is the truth. */
async function reconcileDeletes(db: CoachDb, remote: Remote): Promise<void> {
  let since: string | null = null
  const gone: RemoteRow[] = []
  for (;;) {
    const rows = await remote.pull(since, PAGE)
    if (rows.length === 0) break
    for (const r of rows) {
      if (r.deleted || !isSyncTable(r.tbl)) continue
      if ((await db.table(r.tbl).get(r.id)) === undefined) gone.push({ tbl: r.tbl, id: r.id, data: {}, updated_at: Date.now(), deleted: true })
    }
    const last = rows[rows.length - 1]!.synced_at
    if (!last || rows.length < PAGE) break
    since = last
  }
  for (let i = 0; i < gone.length; i += PUSH_BATCH) await remote.push(gone.slice(i, i + PUSH_BATCH))
}

// ---------- one round ----------

export interface SyncResult {
  pushed: number
  pulled: number
}

const running = new WeakMap<CoachDb, Promise<SyncResult>>()

/** Send, then fetch. Two calls at once share one round. Throws if the server cannot be reached. */
export function syncOnce(db: CoachDb, remote: Remote): Promise<SyncResult> {
  const busy = running.get(db)
  if (busy) return busy
  const run = (async () => {
    if (await getState<boolean>(db, 'reconcile')) {
      await reconcileDeletes(db, remote)
      await setState(db, 'reconcile', false)
    }
    const pushed = await pushPending(db, remote)
    const pulled = await pullChanges(db, remote)
    await setState(db, 'last_sync_at', Date.now())
    return { pushed, pulled }
  })()
  running.set(db, run)
  const clear = () => running.delete(db)
  run.then(clear, clear)
  return run
}

export interface SyncStatus {
  pending: number
  lastSyncAt: number | null
}

export async function getSyncStatus(db: CoachDb): Promise<SyncStatus> {
  return { pending: await db.sync_queue.count(), lastSyncAt: (await getState<number>(db, 'last_sync_at')) ?? null }
}
