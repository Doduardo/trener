import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { importBackup, buildBackup } from '../data/backup'
import { addPayment, createClient, deletePayment, updateClient } from '../data/clients'
import { initData, listExercises, setSetting, starterId } from '../data/core'
import { CoachDb, switchDatabase } from '../data/db'
import { bootstrap, getSyncStatus, markAllDirty, pullChanges, pushPending, resolveConflict, syncOnce } from './engine'
import type { Remote, RemoteRow } from './engine'
import { flushSyncQueue } from './queue'
import { addExercises, deleteWorkout, finishWorkout, setCompleted, startWorkout, updatePastSet, updateSet } from '../data/workouts'

/** The server in memory: keeps the newest write per row, as the real trigger does. */
class FakeRemote implements Remote {
  rows = new Map<string, RemoteRow>()
  clock = Date.parse('2030-01-01T00:00:00Z')
  online = true
  pushes = 0

  async push(rows: RemoteRow[]) {
    if (!this.online) throw new Error('Failed to fetch')
    this.pushes++
    for (const r of rows) {
      const key = r.tbl + '|' + r.id
      const old = this.rows.get(key)
      if (old && r.updated_at < old.updated_at) continue
      this.rows.set(key, { ...structuredClone(r), synced_at: new Date(this.clock++).toISOString() })
    }
  }
  async pull(since: string | null, limit: number) {
    if (!this.online) throw new Error('Failed to fetch')
    return [...this.rows.values()]
      .filter((r) => since == null || Date.parse(r.synced_at!) > Date.parse(since))
      .sort((a, b) => Date.parse(a.synced_at!) - Date.parse(b.synced_at!))
      .slice(0, limit)
      .map((r) => structuredClone(r))
  }
  live(tbl: string) {
    return [...this.rows.values()].filter((r) => r.tbl === tbl && !r.deleted)
  }
}

const USER = 'user-1'
let n = 0
const opened: CoachDb[] = []

async function device(): Promise<CoachDb> {
  const d = new CoachDb('sync-test-' + ++n)
  opened.push(d)
  switchDatabase(d)
  return d
}
/** Run the data layer as this device. */
const as = (d: CoachDb) => switchDatabase(d)

async function settle(d: CoachDb, r: Remote) {
  as(d)
  await flushSyncQueue(d)
  return syncOnce(d, r)
}

/** A device that has gone through the first sync against an empty server, with the app's own rows. */
async function started(r: Remote): Promise<CoachDb> {
  const d = await device()
  await initData()
  expect(await bootstrap(d, r, USER)).toBe('ready')
  await settle(d, r)
  return d
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2030-03-01T10:00:00Z'))
})
afterEach(async () => {
  vi.useRealTimers()
  for (const d of opened.splice(0)) {
    await flushSyncQueue(d)
    d.close()
    await d.delete()
  }
})

describe('changes travel between two devices', () => {
  it('a new client and a payment made on one device appear on the other', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    const b = await started(server)
    as(a)
    const id = await createClient({ name: 'Anna', session_price_cents: 3000 })
    await addPayment(id, { amount_cents: 10000 })
    await settle(a, server)
    await settle(b, server)
    expect((await b.clients.get(id))?.name).toBe('Anna')
    expect(await b.payments.where('client_id').equals(id).count()).toBe(1)
  })

  it('a delete on one device removes the row on the other', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    const b = await started(server)
    as(a)
    const id = await createClient({ name: 'Boris' })
    const pay = await addPayment(id, { amount_cents: 500 })
    await settle(a, server)
    await settle(b, server)
    expect(await b.payments.get(pay)).toBeDefined()
    as(a)
    await deletePayment(pay)
    await settle(a, server)
    await settle(b, server)
    expect(await b.payments.get(pay)).toBeUndefined()
    expect(await b.clients.get(id)).toBeDefined()
  })

  it('rows that came from the server are not sent back', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    const b = await started(server)
    as(a)
    await createClient({ name: 'Cyril' })
    await settle(a, server)
    await settle(b, server)
    expect((await getSyncStatus(b)).pending).toBe(0)
    const before = server.pushes
    await settle(b, server)
    expect(server.pushes).toBe(before)
  })

  it('shared settings travel, settings of one phone do not', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    const b = await started(server)
    as(a)
    await setSetting('unit', 'lb')
    await setSetting('weekly_goal', '4')
    await setSetting('current_client_id', 'whatever')
    await settle(a, server)
    await settle(b, server)
    expect((await b.settings.get('unit'))?.value).toBe('lb')
    expect((await b.settings.get('weekly_goal'))?.value).toBe('4')
    expect(await b.settings.get('current_client_id')).toBeUndefined()
  })
})

describe('two devices edit the same row', () => {
  it('the newer edit wins, whichever device syncs first', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    const b = await started(server)
    as(a)
    const id = await createClient({ name: 'Dana' })
    await settle(a, server)
    await settle(b, server)

    vi.setSystemTime(new Date('2030-03-01T11:00:00Z'))
    as(a)
    await updateClient(id, { name: 'Dana A' }) // older
    vi.setSystemTime(new Date('2030-03-01T12:00:00Z'))
    as(b)
    await updateClient(id, { name: 'Dana B' }) // newer

    // the newer device reaches the server first, the older (offline for a while) comes later
    await settle(b, server)
    await settle(a, server)
    await settle(b, server)
    expect((await a.clients.get(id))?.name).toBe('Dana B')
    expect((await b.clients.get(id))?.name).toBe('Dana B')
    expect(server.live('clients').find((r) => r.id === id)?.data.name).toBe('Dana B')
  })

  it('an older edit that arrives late does not undo the newer one', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    const b = await started(server)
    as(a)
    const id = await createClient({ name: 'Eva' })
    await settle(a, server)
    await settle(b, server)
    vi.setSystemTime(new Date('2030-03-01T11:00:00Z'))
    as(a)
    await updateClient(id, { name: 'Eva old' })
    vi.setSystemTime(new Date('2030-03-01T12:00:00Z'))
    as(b)
    await updateClient(id, { name: 'Eva new' })
    await settle(b, server)
    await settle(a, server) // a pushes the older change after b's newer one
    expect(server.live('clients').find((r) => r.id === id)?.data.name).toBe('Eva new')
  })

  it('an edit made here while the server row is older stays and is sent', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    const b = await started(server)
    as(a)
    const id = await createClient({ name: 'Filip' })
    await settle(a, server)
    await settle(b, server)
    vi.setSystemTime(new Date('2030-03-01T11:00:00Z'))
    as(a)
    await updateClient(id, { name: 'Filip from A' })
    await settle(a, server)
    vi.setSystemTime(new Date('2030-03-01T12:00:00Z'))
    as(b)
    await updateClient(id, { name: 'Filip from B' })
    // b has an unsent newer edit; pulling must not overwrite it
    await flushSyncQueue(b)
    await pullChanges(b, server)
    expect((await b.clients.get(id))?.name).toBe('Filip from B')
    await settle(b, server)
    await settle(a, server)
    expect((await a.clients.get(id))?.name).toBe('Filip from B')
  })
})

describe('clocks and deletes across devices', () => {
  it('an edit on a phone whose clock is behind still wins over the older edit it has seen', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    as(a)
    const id = await createClient({ name: 'Pôvodné' })
    await settle(a, server)
    const b = await started(server)
    as(b)
    await settle(b, server)

    vi.setSystemTime(new Date('2030-03-01T12:00:00Z')) // B's clock is right
    await updateClient(id, { name: 'Z telefónu B' })
    await settle(b, server)

    vi.setSystemTime(new Date('2030-03-01T11:10:00Z')) // A's clock is 50 minutes behind
    await settle(a, server) // A sees B's edit
    // and the app restarts before the next edit: what A has seen must outlive the restart
    a.close()
    const a2 = new CoachDb(a.name)
    opened.push(a2)
    as(a2)
    await updateClient(id, { name: 'Z telefónu A' })
    await settle(a2, server)
    await settle(b, server)

    expect(server.live('clients').find((r) => r.id === id)?.data.name).toBe('Z telefónu A')
    expect((await b.clients.get(id))?.name).toBe('Z telefónu A')
  })

  it('a workout deleted on one phone does not come back through a set edited on another', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    as(a)
    const self = (await a.clients.toArray()).find((c) => c.is_self)!
    const wid = await startWorkout(self.id)
    await addExercises(wid, [(await listExercises({ query: 'Kliky' }))[0]!.id])
    const set = (await a.workout_sets.where('workout_id').equals(wid).first())!
    await updateSet(set.id, { reps: 10 })
    await setCompleted(set.id, true)
    await finishWorkout(wid, { title: 'Ráno', notes: '' })
    await settle(a, server)
    const b = await started(server)
    await settle(b, server)
    expect(await b.workout_sets.get(set.id)).toBeDefined()

    vi.setSystemTime(new Date('2030-03-01T10:10:00Z'))
    as(a)
    await deleteWorkout(wid)
    await settle(a, server)

    vi.setSystemTime(new Date('2030-03-01T10:20:00Z')) // B, offline, corrects the set later
    as(b)
    await updatePastSet(set.id, { weight_kg: null, reps: 12, duration_s: null })
    await settle(b, server) // sends the edit, then learns of the delete
    await settle(b, server)
    await settle(a, server)

    expect(server.live('workout_sets').filter((r) => r.data.workout_id === wid)).toEqual([])
    expect(server.live('workout_exercises').filter((r) => r.data.workout_id === wid)).toEqual([])
    for (const d of [a, b]) {
      expect(await d.workout_sets.where('workout_id').equals(wid).count()).toBe(0)
      expect(await d.workouts.get(wid)).toBeUndefined()
    }
  })
})

describe('no connection', () => {
  it('keeps the changes and sends them when the connection is back', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    as(a)
    const id = await createClient({ name: 'Gita' })
    await flushSyncQueue(a)
    server.online = false
    await expect(syncOnce(a, server)).rejects.toThrow()
    expect((await getSyncStatus(a)).pending).toBeGreaterThan(0)
    server.online = true
    await settle(a, server)
    expect((await getSyncStatus(a)).pending).toBe(0)
    expect(server.live('clients').some((r) => r.id === id)).toBe(true)
  })

  it('a change made while sending is not lost', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    as(a)
    const id = await createClient({ name: 'Hana' })
    await flushSyncQueue(a)
    const slow = server.push.bind(server)
    server.push = async (rows) => {
      await slow(rows)
      vi.setSystemTime(new Date('2030-03-01T10:05:00Z'))
      await updateClient(id, { name: 'Hana 2' }) // while the request is in flight
      await flushSyncQueue(a)
    }
    await pushPending(a, server)
    server.push = slow
    // the edit made during the first request was kept in the queue and went out in the next round
    expect((await getSyncStatus(a)).pending).toBe(0)
    expect(server.live('clients').find((r) => r.id === id)?.data.name).toBe('Hana 2')
  })
})

describe('first sync', () => {
  it('uploads a phone that already has data to an empty server', async () => {
    const server = new FakeRemote()
    const a = await device()
    await initData()
    const id = await createClient({ name: 'Ivan' })
    await addPayment(id, { amount_cents: 2500 })
    await flushSyncQueue(a)
    expect(await bootstrap(a, server, USER)).toBe('ready')
    await settle(a, server)
    expect(server.live('clients').some((r) => r.id === id)).toBe(true)
    expect(server.live('payments')).toHaveLength(1)
    expect(server.live('exercises').length).toBeGreaterThan(10)
  })

  it('a new phone takes the server data and does not duplicate the starter exercises', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    as(a)
    const id = await createClient({ name: 'Jana' })
    await settle(a, server)
    const exercises = await a.exercises.count()

    const b = await device()
    await initData() // the app opens the database before the first sync
    expect(await bootstrap(b, server, USER)).toBe('ready')
    await settle(b, server)
    as(b)
    await initData() // and finds what it needs
    expect((await b.clients.get(id))?.name).toBe('Jana')
    expect(await b.exercises.count()).toBe(exercises)
    expect((await b.clients.toArray()).filter((c) => c.is_self)).toHaveLength(1)
    // nothing of the new phone's own defaults was sent up
    await settle(b, server)
    expect(server.live('clients').filter((r) => r.data.is_self === true)).toHaveLength(1)
  })

  it('asks when both sides have data, and keeping the phone makes the server match it', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    as(a)
    const keep = await createClient({ name: 'Karol' })
    const extra = await createClient({ name: 'Only on server' })
    await settle(a, server)

    const b = await device()
    await initData()
    const mine = await createClient({ name: 'Lenka' })
    await flushSyncQueue(b)
    expect(await bootstrap(b, server, USER)).toBe('conflict')

    await resolveConflict(b, USER, 'device')
    await settle(b, server)
    const names = server.live('clients').map((r) => r.data.name)
    expect(names).toContain('Lenka')
    expect(names).not.toContain('Karol')
    expect(names).not.toContain('Only on server')
    expect(server.live('clients').some((r) => r.id === mine)).toBe(true)
    expect(keep).not.toBe(extra)
  })

  it('keeping the server empties the phone and takes the server data', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    as(a)
    const id = await createClient({ name: 'Marek' })
    await settle(a, server)

    const b = await device()
    await initData()
    const mine = await createClient({ name: 'Nina' })
    await flushSyncQueue(b)
    expect(await bootstrap(b, server, USER)).toBe('conflict')
    await resolveConflict(b, USER, 'server')
    await settle(b, server)
    as(b)
    await initData()
    expect((await b.clients.get(id))?.name).toBe('Marek')
    expect(await b.clients.get(mine)).toBeUndefined()
  })

  it('emptying the phone for the server data deletes nothing on the server', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    as(a)
    await setSetting('unit', 'lb')
    await a.exercises.update(starterId('Tlak na rovnej lavičke'), { name: 'Môj tlak' })
    await settle(a, server)
    const alive = server.live('exercises').length + server.live('settings').length
    vi.setSystemTime(new Date('2030-03-01T11:00:00Z')) // the phone's wipe is newer than every server row

    // a new phone: only the app's own rows, so it takes the server data
    const b = await device()
    await initData()
    expect(await bootstrap(b, server, USER)).toBe('ready')
    await settle(b, server)

    // a phone with data of its own, where the person keeps the server
    const c = await device()
    await initData()
    await createClient({ name: 'Ola' })
    await flushSyncQueue(c)
    expect(await bootstrap(c, server, USER)).toBe('conflict')
    await resolveConflict(c, USER, 'server')
    await settle(c, server)

    expect([...server.rows.values()].filter((r) => r.deleted)).toEqual([])
    expect(server.live('exercises').length + server.live('settings').length).toBe(alive)
    for (const d of [b, c]) {
      expect((await d.settings.get('unit'))?.value).toBe('lb')
      expect((await d.exercises.get(starterId('Tlak na rovnej lavičke')))?.name).toBe('Môj tlak')
    }
  })

  it('does not mix in the data of another account', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    expect(await bootstrap(a, server, 'someone-else')).toBe('foreign')
    expect(await bootstrap(a, server, USER)).toBe('ready')
  })
})

describe('big and special cases', () => {
  it('pulls more rows than fit one page', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    as(a)
    const id = await createClient({ name: 'Oto' })
    const rows = Array.from({ length: 1500 }, (_, i) => ({ id: 'pay-' + i, client_id: id, amount_cents: i + 1, paid_at: 1, note: '', created_at: 1 }))
    await a.payments.bulkAdd(rows)
    await settle(a, server)
    expect(server.live('payments')).toHaveLength(1500)
    const b = await started(server)
    await settle(b, server)
    expect(await b.payments.count()).toBe(1500)
  })

  it('a restore that replaces everything also removes the rows from the server', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    as(a)
    const backup = await buildBackup()
    const id = await createClient({ name: 'Petra' })
    await settle(a, server)
    expect(server.live('clients').some((r) => r.id === id)).toBe(true)
    await importBackup(backup, 'replace')
    await settle(a, server)
    expect(server.live('clients').some((r) => r.id === id)).toBe(false)
    const b = await started(server)
    await settle(b, server)
    expect(await b.clients.get(id)).toBeUndefined()
  })

  it('markAllDirty then sync makes a second server copy identical', async () => {
    const one = new FakeRemote()
    const two = new FakeRemote()
    const a = await started(one)
    as(a)
    await createClient({ name: 'Rudo' })
    await settle(a, one)
    await markAllDirty(a)
    await syncOnce(a, two)
    expect(two.rows.size).toBe(one.rows.size)
  })
})

describe('upgrade and starter exercises', () => {
  it('a database from before the sync keeps every row when the app opens it', async () => {
    const name = 'upgrade-' + ++n
    const old = new Dexie(name)
    old.version(1).stores({
      clients: 'id, name',
      exercises: 'id, name, muscle_primary',
      routine_folders: 'id, client_id, position',
      routines: 'id, client_id, [folder_id+position]',
      routine_exercises: 'id, [routine_id+position], exercise_id',
      routine_sets: 'id, [routine_exercise_id+position]',
      plans: 'id, client_id',
      plan_items: 'id, [plan_id+week+weekday]',
      workouts: 'id, status, started_at, [client_id+started_at]',
      workout_exercises: 'id, [workout_id+position], exercise_id',
      workout_sets: 'id, [workout_exercise_id+position], workout_id, [client_id+exercise_id+performed_at], [client_id+performed_at]',
      body_measurements: 'id, [client_id+type+measured_on]',
      settings: 'key',
    })
    old.version(2).stores({ payments: 'id, [client_id+paid_at]' })
    await old.table('clients').add({ id: 'c1', name: 'Stará', notes: '', is_self: true, session_price_cents: null, archived: false, created_at: 1, updated_at: 1 })
    await old.table('payments').add({ id: 'p1', client_id: 'c1', amount_cents: 100, paid_at: 1, note: '', created_at: 1 })
    old.close()

    const next = new CoachDb(name)
    opened.push(next)
    expect((await next.clients.get('c1'))?.name).toBe('Stará')
    expect(await next.payments.count()).toBe(1)
    expect(await next.sync_queue.count()).toBe(0) // old rows are not queued by the upgrade itself
  })

  it('two phones that add the same new starter exercise create one row', async () => {
    const server = new FakeRemote()
    const a = await started(server)
    const b = await started(server)
    // pretend a newer app version brought one more starter exercise to both phones
    const id = starterId('Nový cvik 2031')
    const row = { id, name: 'Nový cvik 2031', muscle_primary: 'Prsia', muscles_secondary: [], equipment: 'Činka', type: 'weight_reps', is_custom: false, archived: false, created_at: 1, updated_at: 1 }
    await a.exercises.put(row as never)
    await b.exercises.put(row as never)
    await settle(a, server)
    await settle(b, server)
    await settle(a, server)
    expect((await a.exercises.toArray()).filter((e) => e.name === 'Nový cvik 2031')).toHaveLength(1)
    expect(server.live('exercises').filter((r) => r.data.name === 'Nový cvik 2031')).toHaveLength(1)
    expect(id).toBe('starter-novy-cvik-2031')
  })
})
