import Dexie from 'dexie'

// Which stores are mirrored on the server, and what a backup holds. The only list: the server's own
// `check (tbl in …)` must name the same stores (tables.test.ts compares them).
export const SYNC_TABLES = [
  'clients',
  'exercises',
  'routine_folders',
  'routines',
  'routine_exercises',
  'routine_sets',
  'plans',
  'plan_items',
  'workouts',
  'workout_exercises',
  'workout_sets',
  'body_measurements',
  'payments',
  'settings',
] as const
export type SyncTable = (typeof SYNC_TABLES)[number]

export const isSyncTable = (t: string): t is SyncTable => (SYNC_TABLES as readonly string[]).includes(t)

/** Settings that belong to the data. The rest describe one phone (open client, last backup) and stay there. */
export const SHARED_SETTINGS = new Set(['account_role', 'unit', 'default_rest_seconds', 'coach_name', 'gym_address', 'gym_name', 'report_logo', 'weekly_goal'])

/** A row that changed here and is not on the server yet. Only says "look at this row": what to send is read from the store. */
export interface QueueEntry {
  key: string
  tbl: SyncTable
  id: string
  /**
   * When it changed (UTC epoch ms, from syncClock): this device's clock, but never earlier than any change it has
   * already seen. Decides who wins against another device.
   */
  ts: number
}

export const queueKey = (tbl: string, id: string) => tbl + '|' + id

/** A transaction that applies server rows carries this flag, so its writes are not sent back. */
export const REMOTE_FLAG = '__syncRemote'

type Hookable = Dexie & { table(name: string): { hook: (name: string, fn: (...a: unknown[]) => void) => void } }

/**
 * Record every change to the synced stores in `sync_queue`, without the data layer knowing.
 * Writes are collected and stored in one batch a moment later, so a big import is one
 * transaction, not thousands. If the tab dies in that moment the change is not queued;
 * the row is still safe locally and goes out the next time it is edited.
 */
export function installSyncHooks(db: Dexie): void {
  const pending = new Map<string, QueueEntry>()
  let timer: ReturnType<typeof setTimeout> | null = null
  let inflight: Promise<void> = Promise.resolve()

  const store = () => db.table<QueueEntry, string>('sync_queue')

  // A hybrid clock: the phone's time, but always later than every change this phone has seen or made.
  // A phone whose clock is behind would otherwise lose to the very edit it is correcting, without a sign.
  let floor = 0
  const clock: SyncClock = {
    next: () => (floor = Math.max(Date.now(), floor + 1)),
    observe: (ts) => {
      if (Number.isFinite(ts) && ts > floor) floor = ts
    },
    get latest() {
      return floor
    },
  }
  ;(db as unknown as { syncClock: SyncClock }).syncClock = clock
  // what was seen before the app last closed (sync_state exists from v3; a fresh database has nothing yet)
  db.on('ready', async () => {
    try {
      clock.observe(Number((await db.table('sync_state').get(CLOCK_KEY))?.value ?? 0))
    } catch {
      // older database without sync_state: starts from the phone's time
    }
  })

  const flush = () => {
    timer = null
    if (pending.size === 0) return
    const batch = [...pending.values()]
    pending.clear()
    const seen = floor
    inflight = inflight
      .then(() =>
        Dexie.ignoreTransaction(() =>
          db.transaction('rw', ['sync_queue', 'sync_state'], async () => {
            await store().bulkPut(batch)
            await db.table('sync_state').put({ key: CLOCK_KEY, value: seen })
          }),
        ),
      )
      .then(
        () => undefined,
        () => undefined, // database closed or deleted meanwhile
      )
  }

  const mark = (tbl: SyncTable, id: unknown, trans: unknown) => {
    if ((trans as Record<string, unknown> | undefined)?.[REMOTE_FLAG] === true) return
    if (id == null) return
    const sid = String(id)
    if (tbl === 'settings' && !SHARED_SETTINGS.has(sid)) return
    pending.set(queueKey(tbl, sid), { key: queueKey(tbl, sid), tbl, id: sid, ts: clock.next() })
    timer ??= setTimeout(flush, 0)
  }

  const h = db as Hookable
  for (const tbl of SYNC_TABLES) {
    const t = h.table(tbl)
    const keyPath = tbl === 'settings' ? 'key' : 'id'
    t.hook('creating', (primKey, obj, trans) => mark(tbl, primKey ?? (obj as Record<string, unknown>)?.[keyPath], trans))
    t.hook('updating', (_mods, primKey, _obj, trans) => mark(tbl, primKey, trans))
    t.hook('deleting', (primKey, _obj, trans) => mark(tbl, primKey, trans))
  }

  /** Wait until every change made so far is in the queue. */
  ;(db as unknown as { flushSyncQueue: () => Promise<void> }).flushSyncQueue = async () => {
    if (timer) {
      clearTimeout(timer)
      flush()
    }
    await inflight
  }
}

const CLOCK_KEY = 'clock'

export interface SyncClock {
  /** A time for a change made now. */
  next(): number
  /** A change made elsewhere at this time was seen: later changes here must be later than it. */
  observe(ts: number): void
  readonly latest: number
}

/** The database's sync clock (see installSyncHooks). */
export function syncClock(db: Dexie): SyncClock {
  return (db as unknown as { syncClock: SyncClock }).syncClock
}

/** Keep what the clock has seen, so it outlives a restart. Call inside a transaction that includes sync_state. */
export async function saveSyncClock(db: Dexie): Promise<void> {
  await db.table('sync_state').put({ key: CLOCK_KEY, value: syncClock(db).latest })
}

export async function flushSyncQueue(db: Dexie): Promise<void> {
  await (db as unknown as { flushSyncQueue?: () => Promise<void> }).flushSyncQueue?.()
}
