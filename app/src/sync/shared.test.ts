import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { initData, listExercises } from '../data/core'
import { CoachDb, db, switchDatabase } from '../data/db'
import { createExercise } from '../data/exercises'
import { publishShared, pullShared, syncShared } from './shared'
import type { SharedPush, SharedRemote, SharedRow } from './shared'

let n = 0
beforeEach(async () => {
  switchDatabase(new CoachDb('shared-' + ++n))
  await initData()
})

/** A tiny stand-in for the shared_exercises table. */
function server(owner = 'me') {
  const rows: SharedRow[] = []
  let clock = 1
  const remote: SharedRemote = {
    async push(batch: SharedPush[]) {
      for (const r of batch) {
        const i = rows.findIndex((x) => x.id === r.id)
        const row = { ...r, owner_id: owner, updated_at: '2031-01-01T00:00:' + String(clock++).padStart(2, '0') + 'Z' }
        if (i >= 0) rows[i] = row
        else rows.push(row)
      }
    },
    async pull(since, limit) {
      return rows.filter((r) => !since || r.updated_at > since).sort((a, b) => a.updated_at.localeCompare(b.updated_at)).slice(0, limit)
    },
  }
  return { rows, remote }
}

const other = (id: string, name: string, extra: Partial<SharedRow> = {}): SharedRow => ({
  id,
  owner_id: 'someone-else',
  name,
  muscle_primary: 'Prsia',
  equipment: 'Činka',
  type: 'weight_reps',
  updated_at: '2031-01-01T00:00:30Z',
  ...extra,
})

describe('shared exercises', () => {
  it('publishes only the exercises that were made to be shared, once, and again after a change', async () => {
    const s = server()
    await createExercise({ name: 'Moje spoločné', muscle_primary: 'Chrbát', equipment: 'Kladka', type: 'weight_reps', share: true })
    await createExercise({ name: 'Moje súkromné', muscle_primary: 'Chrbát', equipment: 'Kladka', type: 'weight_reps' })
    expect(await publishShared(s.remote)).toBe(1)
    expect(s.rows.map((r) => r.name)).toEqual(['Moje spoločné'])
    expect(await publishShared(s.remote)).toBe(0)
    const e = (await listExercises({ query: 'Moje spoločné' }))[0]
    await db.exercises.update(e.id, { name: 'Moje spoločné 2', updated_at: Date.now() + 5 })
    expect(await publishShared(s.remote)).toBe(1)
    expect(s.rows).toHaveLength(1)
    expect(s.rows[0].name).toBe('Moje spoločné 2')
  })

  it("copies another account's exercise into the list, marked as shared, and does not copy it twice", async () => {
    const s = server()
    s.rows.push(other('x1', 'Cudzí cvik'))
    expect(await pullShared(s.remote, 'me')).toBe(1)
    const e = (await listExercises({ query: 'Cudzí cvik' }))[0]
    expect(e).toMatchObject({ id: 'x1', is_custom: true, share: 'theirs', muscle_primary: 'Prsia' })
    expect(await pullShared(s.remote, 'me')).toBe(0)
    expect(await db.exercises.where('id').equals('x1').count()).toBe(1)
  })

  it('skips your own rows, names you already have, and rows that make no sense', async () => {
    const s = server()
    s.rows.push(
      other('mine', 'Moje z minula', { owner_id: 'me' }),
      other('dup', 'Drep s činkou'), // a starter exercise
      other('bad1', 'Zlý sval', { muscle_primary: 'Nos' }),
      other('bad2', '   '),
      other('bad3', 'Zlý typ', { type: 'weight_reps_x' }),
      other('ok', 'Dobrý cvik'),
    )
    expect(await pullShared(s.remote, 'me')).toBe(1)
    expect((await listExercises({ query: 'Dobrý cvik' })).map((e) => e.id)).toEqual(['ok'])
    expect(await db.exercises.get('mine')).toBeUndefined()
    expect(await db.exercises.get('dup')).toBeUndefined()
    expect(await db.exercises.get('bad1')).toBeUndefined()
    expect(await db.exercises.get('bad3')).toBeUndefined()
  })

  it('updates a copy when its owner renames it, but never touches your own exercises', async () => {
    const s = server()
    s.rows.push(other('x1', 'Cudzí cvik', { updated_at: '2031-01-01T00:00:10Z' }))
    await pullShared(s.remote, 'me')
    s.rows[0] = other('x1', 'Cudzí cvik premenovaný', { updated_at: '2031-01-01T00:00:20Z' })
    expect(await pullShared(s.remote, 'me')).toBe(1)
    expect((await db.exercises.get('x1'))?.name).toBe('Cudzí cvik premenovaný')

    const id = await createExercise({ name: 'Len moje', muscle_primary: 'Chrbát', equipment: 'Kladka', type: 'weight_reps' })
    s.rows.push(other(id, 'Útok', { updated_at: '2031-01-01T00:00:40Z' }))
    await pullShared(s.remote, 'me')
    expect((await db.exercises.get(id))?.name).toBe('Len moje')
  })

  it('never throws: a missing table or no connection must not break syncing', async () => {
    const broken: SharedRemote = {
      push: () => Promise.reject(new Error('relation "shared_exercises" does not exist')),
      pull: () => Promise.reject(new Error('Failed to fetch')),
    }
    await createExercise({ name: 'Zdieľaj ma', muscle_primary: 'Chrbát', equipment: 'Kladka', type: 'weight_reps', share: true })
    await expect(syncShared(broken, 'me')).resolves.toBeUndefined()
  })
})
