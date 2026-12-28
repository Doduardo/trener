import 'fake-indexeddb/auto'
import Dexie, { liveQuery } from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { fmtSet, fmtSetTime, parseRest, parseSetTime } from '../lib/format'
import { sanitize } from '../ui/Inputs'
import { fromDisplay, getCurrentClient, initData, listExercises, toDisplay } from './core'
import {
  copyRoutineToClients,
  createFolder,
  deleteFolder,
  deleteRoutine,
  duplicateRoutine,
  getRoutine,
  listRoutines,
  renameFolder,
  routineChange,
  routineFromWorkout,
  saveRoutine,
} from './routines'
import type { RoutineDraft } from './routines'
import { archiveExercise, createExercise, fieldsOf, listArchivedExercises, restoreExercise, updateExercise } from './exercises'
import { baseName } from './starterNames'
import {
  addPayment,
  archiveClient,
  ClientError,
  eraseClient,
  getActivity,
  listArchivedClients,
  createClient,
  deletePayment,
  getCredit,
  listClients,
  listLedger,
  parseMoney,
  setCurrentClient,
  updateClient,
} from './clients'
import { BackupError, buildBackup, buildCsv, getBackupStatus, importBackup, isEncrypted, markBackedUp, parseBackup, previewImport, serializeBackup } from './backup'
import { clientReport, endOfDay, estimateOneRepMax, startOfDay } from './report'
import { CoachDb, db, switchDatabase } from './db'
import {
  addExercises,
  addSet,
  adjustRest,
  deleteWorkout,
  discardWorkout,
  finishWorkout,
  forgottenEnd,
  FORGOTTEN_MS,
  isForgotten,
  getWorkoutDetail,
  removePastSet,
  updateWorkout,
  getActiveWorkout,
  lastValues,
  listWorkouts,
  previewFinish,
  removeExercise,
  moveExerciseTo,
  removeSet,
  restoreExercise as restoreRemovedExercise,
  restoreSet,
  setCompleted,
  skipRest,
  startWorkout,
  updateExerciseNote,
  addPastExercise,
  addPastSet,
  setScore,
  updatePastSet,
  updateSet,
  addToSuperset,
  filledUnticked,
  getExerciseHistory,
  tickFilledSets,
} from './workouts'

let n = 0
let selfId: string

beforeEach(async () => {
  switchDatabase(new CoachDb('test-' + ++n))
  selfId = (await initData()).selfId
})

async function exercise(name: string) {
  const e = (await listExercises({ query: name }))[0]
  if (!e) throw new Error('no exercise ' + name)
  return e
}

/** One finished workout: one exercise, the given sets as [kg, reps]. */
async function doWorkout(clientId: string, exerciseName: string, sets: [number, number][], charge?: boolean) {
  const id = await startWorkout(clientId)
  const ex = await exercise(exerciseName)
  await addExercises(id, [ex.id])
  const active = (await getActiveWorkout())!
  const we = active.exercises[0].we
  for (let i = 1; i < sets.length; i++) await addSet(we.id)
  const view = (await getActiveWorkout())!
  for (let i = 0; i < sets.length; i++) {
    await updateSet(view.exercises[0].sets[i].id, { weight_kg: sets[i][0], reps: sets[i][1] })
    expect(await setCompleted(view.exercises[0].sets[i].id, true)).toEqual({ ok: true })
  }
  await finishWorkout(id, { title: 'Test', notes: '', charge })
  return id
}

describe('startup', () => {
  it('creates "me", the starter exercises and the default settings, and is safe to run twice', async () => {
    await initData()
    const clients = await db.clients.toArray()
    expect(clients).toHaveLength(1)
    expect(clients[0].is_self).toBe(true)
    expect((await getCurrentClient()).id).toBe(selfId)
    expect(await db.exercises.count()).toBeGreaterThan(60)
    expect((await db.settings.get('unit'))?.value).toBe('kg')
  })

  it('finds exercises without diacritics and by muscle', async () => {
    expect((await listExercises({ query: 'mrtvy' })).map((e) => e.name)).toContain('Mŕtvy ťah')
    const chest = await listExercises({ muscle: 'Prsia' })
    expect(chest.length).toBeGreaterThan(5)
    expect(chest.every((e) => e.muscle_primary === 'Prsia')).toBe(true)
  })
})

describe('workout lifecycle', () => {
  it('allows only one active workout', async () => {
    await startWorkout(selfId)
    await expect(startWorkout(selfId)).rejects.toMatchObject({ code: 'already_active' })
  })

  it('logs, finishes and lists a workout, keeping only completed sets', async () => {
    const id = await startWorkout(selfId)
    const ex = await exercise('Tlak na rovnej')
    const ex2 = await exercise('Drep s činkou')
    await addExercises(id, [ex.id, ex2.id])
    let view = (await getActiveWorkout())!
    await addSet(view.exercises[0].we.id)
    view = (await getActiveWorkout())!
    await updateSet(view.exercises[0].sets[0].id, { weight_kg: 80, reps: 8 })
    await setCompleted(view.exercises[0].sets[0].id, true)
    await updateSet(view.exercises[0].sets[1].id, { weight_kg: 80, reps: 6 }) // never ticked
    // second exercise has an empty set that is never ticked

    expect(await previewFinish(id)).toMatchObject({ exerciseCount: 1, setCount: 1, volumeKg: 640 })
    const summary = await finishWorkout(id, { title: '  Push  ', notes: '' })
    expect(summary).toMatchObject({ exerciseCount: 1, setCount: 1, volumeKg: 640 })
    expect(await getActiveWorkout()).toBeNull()

    const history = await listWorkouts(selfId)
    expect(history).toHaveLength(1)
    expect(history[0].workout.title).toBe('Push')
    expect(history[0].exercises).toHaveLength(1)
    expect(history[0].exercises[0].sets).toHaveLength(1)
    expect(await db.workout_sets.count()).toBe(1)
  })

  it('a workout left running is forgotten, and ends with its last ticked set', async () => {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Kliky')).id])
    const start = Date.now() - 48 * 3_600_000
    await db.workouts.update(id, { started_at: start })
    let view = (await getActiveWorkout())!
    expect(isForgotten(view)).toBe(true)
    expect(forgottenEnd(view)).toBe(start + 3_600_000) // nothing ticked: an hour

    await updateSet(view.exercises[0].sets[0].id, { reps: 10 })
    await setCompleted(view.exercises[0].sets[0].id, true)
    view = (await getActiveWorkout())!
    expect(isForgotten(view)).toBe(false) // a set just now: someone is training, however long ago it started

    const last = start + 50 * 60_000
    await db.workout_sets.update(view.exercises[0].sets[0].id, { completed_at: last })
    view = (await getActiveWorkout())!
    expect(isForgotten(view, last + FORGOTTEN_MS - 1)).toBe(false)
    expect(isForgotten(view, last + FORGOTTEN_MS)).toBe(true)
    const summary = await finishWorkout(id, { title: '', notes: '', endedAt: forgottenEnd(view) })
    expect(summary.durationMs).toBe(50 * 60_000)
    expect((await db.workouts.get(id))?.ended_at).toBe(last)
  })

  it('refuses to save a workout with nothing done, and can discard it', async () => {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Kliky')).id])
    await expect(finishWorkout(id, { title: '', notes: '' })).rejects.toMatchObject({ code: 'nothing_done' })
    await discardWorkout(id)
    expect(await getActiveWorkout()).toBeNull()
    expect(await db.workout_sets.count()).toBe(0)
    expect(await db.workout_exercises.count()).toBe(0)
  })

  it('removes an exercise with its sets', async () => {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Kliky')).id, (await exercise('Zhyby nadhmatom')).id])
    const view = (await getActiveWorkout())!
    await removeExercise(view.exercises[0].we.id)
    expect((await getActiveWorkout())!.exercises).toHaveLength(1)
    expect(await db.workout_sets.count()).toBe(1)
  })

  it('moves an exercise to any place, the ones between shift by one', async () => {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Kliky')).id, (await exercise('Zhyby nadhmatom')).id, (await exercise('Drep s činkou')).id])
    const names = async () => (await getActiveWorkout())!.exercises.map((e) => e.exercise.name)
    const ids = (await getActiveWorkout())!.exercises.map((e) => e.we.id)
    await moveExerciseTo(ids[0], 2)
    expect(await names()).toEqual(['Zhyby nadhmatom', 'Drep s činkou', 'Kliky'])
    await moveExerciseTo(ids[0], 0)
    expect(await names()).toEqual(['Kliky', 'Zhyby nadhmatom', 'Drep s činkou'])
    // past the end is the last place
    await moveExerciseTo(ids[1], 9)
    expect(await names()).toEqual(['Kliky', 'Drep s činkou', 'Zhyby nadhmatom'])
  })

  it('survives the app being killed: a reopened database still has the workout in progress', async () => {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Tlak na rovnej')).id])
    const view = (await getActiveWorkout())!
    await updateSet(view.exercises[0].sets[0].id, { weight_kg: 62.5, reps: 5 })
    await setCompleted(view.exercises[0].sets[0].id, true)

    const name = db.name
    db.close()
    switchDatabase(new CoachDb(name)) // what the app does after being killed and reopened

    const again = (await getActiveWorkout())!
    expect(again.workout.id).toBe(id)
    expect(again.exercises[0].sets[0]).toMatchObject({ weight_kg: 62.5, reps: 5, completed: true })
    expect(again.workout.rest_ends_at).toBeGreaterThan(Date.now())
  })
})

describe('previous values', () => {
  it('shows the last session and fills an empty set from it when ticked', async () => {
    await doWorkout(selfId, 'Tlak na rovnej', [
      [80, 8],
      [80, 7],
    ])
    const id = await startWorkout(selfId)
    const ex = await exercise('Tlak na rovnej')
    await addExercises(id, [ex.id])
    await addSet((await getActiveWorkout())!.exercises[0].we.id)
    const view = (await getActiveWorkout())!
    expect(view.exercises[0].previous).toEqual([
      { weight_kg: 80, reps: 8, duration_s: null },
      { weight_kg: 80, reps: 7, duration_s: null },
    ])
    expect(await setCompleted(view.exercises[0].sets[1].id, true)).toEqual({ ok: true })
    expect((await getActiveWorkout())!.exercises[0].sets[1]).toMatchObject({ weight_kg: 80, reps: 7, completed: true })
  })

  it('does not count a set as done without the numbers it needs', async () => {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Tlak na rovnej')).id, (await exercise('Kliky')).id])
    const view = (await getActiveWorkout())!
    const [bench, pushups] = view.exercises
    expect(await setCompleted(bench.sets[0].id, true)).toEqual({ ok: false, reason: 'weight_missing' })
    await updateSet(bench.sets[0].id, { weight_kg: 60 })
    expect(await setCompleted(bench.sets[0].id, true)).toEqual({ ok: false, reason: 'reps_missing' })
    // bodyweight exercises need no weight
    expect(await setCompleted(pushups.sets[0].id, true)).toEqual({ ok: false, reason: 'reps_missing' })
    await updateSet(pushups.sets[0].id, { reps: 15 })
    expect(await setCompleted(pushups.sets[0].id, true)).toEqual({ ok: true })
    expect((await getActiveWorkout())!.exercises[1].sets[0].weight_kg).toBeNull()
  })

  it('takes a set of an exercise with weight and time with only the weight, or only the time', async () => {
    const sled = await createExercise({ name: 'Sane', muscle_primary: 'Celé telo', equipment: 'Iné', type: 'weight_duration' })
    expect(fieldsOf('weight_duration')).toEqual({ weight: true, reps: false, duration: true })
    const id = await startWorkout(selfId)
    await addExercises(id, [sled])
    await addSet((await getActiveWorkout())!.exercises[0].we.id)
    await addSet((await getActiveWorkout())!.exercises[0].we.id)
    const [a, b, c] = (await getActiveWorkout())!.exercises[0].sets
    // nothing entered: refused
    expect(await setCompleted(a.id, true)).toEqual({ ok: false, reason: 'weight_missing' })
    // weight without time: fine
    await updateSet(a.id, { weight_kg: 50 })
    expect(await setCompleted(a.id, true)).toEqual({ ok: true })
    // time without a weight typed: fine (the weight comes from the set before, as everywhere)
    await updateSet(b.id, { duration_s: 30 })
    expect(await setCompleted(b.id, true)).toEqual({ ok: true })
    // both: fine, and shown together
    await updateSet(c.id, { weight_kg: 60, duration_s: 90 })
    expect(await setCompleted(c.id, true)).toEqual({ ok: true })
    const done = (await getActiveWorkout())!.exercises[0].sets
    expect(done.map((x) => [x.weight_kg, x.duration_s])).toEqual([[50, null], [50, 30], [60, 90]])
    expect(fmtSet(done[0], 'kg', fieldsOf('weight_duration'))).toBe('50')
    expect(fmtSet(done[2], 'kg', fieldsOf('weight_duration'))).toBe('60 · 1:30')
  })

  it('ignores the current workout and anything later than the point asked about', async () => {
    const first = await doWorkout(selfId, 'Drep s činkou', [[100, 5]])
    const started = (await db.workouts.get(first))!.started_at
    expect(await lastValues(selfId, (await exercise('Drep s činkou')).id, started)).toEqual([])
    expect(await lastValues(selfId, (await exercise('Drep s činkou')).id, started + 1)).toEqual([{ weight_kg: 100, reps: 5, duration_s: null }])
  })
})

describe('rest timer', () => {
  it('starts on a completed set as an absolute end time and can be adjusted or skipped', async () => {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Kliky')).id])
    const set = (await getActiveWorkout())!.exercises[0].sets[0]
    await updateSet(set.id, { reps: 10 })
    const before = Date.now()
    await setCompleted(set.id, true)
    const end = (await db.workouts.get(id))!.rest_ends_at!
    expect(end).toBeGreaterThanOrEqual(before + 90_000)
    await adjustRest(id, 15)
    expect((await db.workouts.get(id))!.rest_ends_at).toBe(end + 15_000)
    await adjustRest(id, -10_000) // far into the past clears it
    expect((await db.workouts.get(id))!.rest_ends_at).toBeNull()
    await setCompleted(set.id, false)
    await setCompleted(set.id, true)
    await skipRest(id)
    expect((await db.workouts.get(id))!.rest_ends_at).toBeNull()
  })

  it('in a superset starts only when the round is done, whichever exercise comes last', async () => {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Kliky')).id, (await exercise('Zhyby')).id])
    let [a, b] = (await getActiveWorkout())!.exercises
    await addToSuperset(b.we.id, a.we.id)
    await addSet(a.we.id)
    await addSet(b.we.id)
    ;[a, b] = (await getActiveWorkout())!.exercises
    expect(a.sets).toHaveLength(2)
    const rest = async () => (await db.workouts.get(id))!.rest_ends_at
    for (const s of [...a.sets, ...b.sets]) await updateSet(s.id, { reps: 8 })

    await setCompleted(a.sets[0].id, true) // A1: B1 still to do
    expect(await rest()).toBeNull()
    await setCompleted(b.sets[0].id, true) // B1 ends round 1
    expect(await rest()).toBeGreaterThan(Date.now())

    await setCompleted(b.sets[1].id, true) // round 2 the other way round: B2 first
    expect(await rest()).toBeNull()
    await setCompleted(a.sets[1].id, true)
    expect(await rest()).toBeGreaterThan(Date.now())
  })
})

describe('history of the running workout', () => {
  it('is not read again while sets of the workout are typed, only when the past changes', async () => {
    await doWorkout(selfId, 'Drep s činkou', [[100, 5]])
    const past = (await db.workouts.toArray())[0]!
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Drep s činkou')).id])
    const view = (await getActiveWorkout())!
    const w = view.workout
    let runs = 0
    let last: Awaited<ReturnType<typeof getExerciseHistory>> | undefined
    const sub = liveQuery(() => {
      runs++
      return getExerciseHistory(w.client_id, w.started_at, view.exercises.map((e) => e.exercise))
    }).subscribe((v) => (last = v))
    const settle = () => new Promise((r) => setTimeout(r, 50))
    await settle()
    const before = runs
    expect([...last!.values()][0]!.previous).toEqual([{ weight_kg: 100, reps: 5, duration_s: null }])

    const set = view.exercises[0].sets[0]
    await updateSet(set.id, { weight_kg: 105, reps: 5 })
    await setCompleted(set.id, true)
    await settle()
    expect(runs).toBe(before) // (adding a set may read it once more: rare, unlike typing)

    const pastSet = (await db.workout_sets.where('workout_id').equals(past.id).first())!
    await updatePastSet(pastSet.id, { weight_kg: 110, reps: 5, duration_s: null })
    await settle()
    expect(runs).toBeGreaterThan(before)
    expect([...last!.values()][0]!.previous).toEqual([{ weight_kg: 110, reps: 5, duration_s: null }])
    sub.unsubscribe()
  })
})

describe('two workouts in progress (each started on its own device before they synced)', () => {
  it('shows the one started last, says another is running, and the other comes up after finishing', async () => {
    const id = await startWorkout(selfId)
    // a second active workout, as it arrives from another phone
    await db.workouts.put({ ...(await db.workouts.get(id))!, id: 'from-tablet', started_at: Date.now() - 60_000 })
    const first = (await getActiveWorkout())!
    expect(first.workout.id).toBe(id)
    expect(first.othersActive.map((w) => w.id)).toEqual(['from-tablet'])
    await discardWorkout(id)
    const next = (await getActiveWorkout())!
    expect(next.workout.id).toBe('from-tablet')
    expect(next.othersActive).toEqual([])
  })
})

describe('finish with sets that were filled in but not ticked', () => {
  it('ticks only the sets whose own numbers are enough, and starts no rest', async () => {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Kliky')).id])
    const we = (await getActiveWorkout())!.exercises[0].we
    await addSet(we.id)
    await addSet(we.id)
    const [typed, done, empty] = (await getActiveWorkout())!.exercises[0].sets
    await updateSet(typed.id, { reps: 12 })
    await updateSet(done.id, { reps: 10 })
    await setCompleted(done.id, true)
    await skipRest(id)

    expect(filledUnticked((await getActiveWorkout())!).map((s) => s.id)).toEqual([typed.id])
    expect(await tickFilledSets(id)).toBe(1)
    const sets = (await getActiveWorkout())!.exercises[0].sets
    expect(sets.find((s) => s.id === typed.id)).toMatchObject({ completed: true, reps: 12 })
    expect(sets.find((s) => s.id === empty.id)?.completed).toBe(false)
    expect((await db.workouts.get(id))!.rest_ends_at).toBeNull()
    expect(await tickFilledSets(id)).toBe(0)
  })
})

describe('clients stay apart', () => {
  it('never shows one client the history or previous values of another', async () => {
    const t = Date.now()
    await db.clients.add({ id: 'client-b', name: 'Klient B', notes: '', is_self: false, session_price_cents: null, archived: false, created_at: t, updated_at: t })
    await doWorkout(selfId, 'Tlak na rovnej', [[100, 5]])
    await doWorkout('client-b', 'Tlak na rovnej', [[40, 10]])

    const mine = await listWorkouts(selfId)
    const theirs = await listWorkouts('client-b')
    expect(mine).toHaveLength(1)
    expect(theirs).toHaveLength(1)
    expect(mine[0].workout.client_id).toBe(selfId)
    expect(theirs[0].workout.client_id).toBe('client-b')
    expect(mine[0].volumeKg).toBe(500)
    expect(theirs[0].volumeKg).toBe(400)

    const bench = (await exercise('Tlak na rovnej')).id
    const future = Date.now() + 1000
    expect(await lastValues(selfId, bench, future)).toEqual([{ weight_kg: 100, reps: 5, duration_s: null }])
    expect(await lastValues('client-b', bench, future)).toEqual([{ weight_kg: 40, reps: 10, duration_s: null }])
    expect(await lastValues('nobody', bench, future)).toEqual([])
  })
})

describe('units', () => {
  it('stores kg and converts for display without drift', () => {
    expect(toDisplay(100, 'kg')).toBe('100')
    expect(toDisplay(82.5, 'kg')).toBe('82,5')
    expect(toDisplay(null, 'kg')).toBe('')
    const kg = fromDisplay('100', 'lb')!
    expect(toDisplay(kg, 'lb')).toBe('100')
    expect(fromDisplay('82,5', 'kg')).toBe(82.5)
    expect(fromDisplay('abc', 'kg')).toBeNull()
    expect(fromDisplay('-3', 'kg')).toBeNull()
  })
})

describe('number input filter', () => {
  it('keeps digits and one decimal separator and drops the rest', () => {
    expect(sanitize('8x', 'numeric')).toBe('8')
    expect(sanitize('1,5', 'numeric')).toBe('15')
    expect(sanitize('82,5', 'decimal')).toBe('82,5')
    expect(sanitize('82.5.1', 'decimal')).toBe('82.51')
    expect(sanitize('abc', 'decimal')).toBe('')
    expect(sanitize('-3', 'decimal')).toBe('3')
  })
})

describe('money input', () => {
  it('parses comma, dot, spaces and the euro sign into cents', () => {
    expect(parseMoney('25')).toBe(2500)
    expect(parseMoney('22,5')).toBe(2250)
    expect(parseMoney('1 200,50 €')).toBe(120050)
    expect(parseMoney('0,1')).toBe(10)
    expect(parseMoney('19.99')).toBe(1999)
  })
  it('rejects zero, negatives, more than two decimals and text', () => {
    for (const bad of ['', '0', '-5', '1,234', 'abc', '5x', '1,,5']) expect(parseMoney(bad)).toBeNull()
  })
})

describe('client credit', () => {
  async function client(price: number | null = 2500) {
    return createClient({ name: 'Klient A', session_price_cents: price })
  }

  it('starts at zero and shows no remaining sessions without a price', async () => {
    const id = await client(null)
    expect(await getCredit(id)).toMatchObject({ balanceCents: 0, remainingSessions: null })
  })

  it('counts payments, charges each finished workout, and shows the sessions left', async () => {
    const id = await client(2500)
    await addPayment(id, { amount_cents: 10000, note: '4 tréningy' })
    expect(await getCredit(id)).toMatchObject({ balanceCents: 10000, remainingSessions: 4 })

    await doWorkout(id, 'Tlak na rovnej', [[60, 8]])
    expect(await getCredit(id)).toMatchObject({ balanceCents: 7500, chargedCents: 2500, chargedSessions: 1, remainingSessions: 3 })
    await doWorkout(id, 'Tlak na rovnej', [[60, 8]])
    await doWorkout(id, 'Tlak na rovnej', [[60, 8]])
    await doWorkout(id, 'Tlak na rovnej', [[60, 8]])
    expect(await getCredit(id)).toMatchObject({ balanceCents: 0, remainingSessions: 0 })
  })

  it('lets the balance go negative (the client owes) and recovers with a payment', async () => {
    const id = await client(2000)
    await doWorkout(id, 'Tlak na rovnej', [[60, 8]])
    expect(await getCredit(id)).toMatchObject({ balanceCents: -2000, remainingSessions: 0 })
    await addPayment(id, { amount_cents: 5000 })
    expect(await getCredit(id)).toMatchObject({ balanceCents: 3000, remainingSessions: 1 })
  })

  it('does not charge a session saved as free, an unfinished workout, or the owner', async () => {
    const id = await client(2500)
    await addPayment(id, { amount_cents: 5000 })
    await doWorkout(id, 'Tlak na rovnej', [[60, 8]], false)
    const open = await startWorkout(id)
    expect((await getCredit(id)).balanceCents).toBe(5000)
    await discardWorkout(open)
    await doWorkout(selfId, 'Tlak na rovnej', [[60, 8]])
    expect((await getCredit(selfId)).balanceCents).toBe(0)
    expect((await getCredit(selfId)).remainingSessions).toBeNull()
  })

  it('keeps the price a workout had when it was saved, so later price changes do not rewrite history', async () => {
    const id = await client(2500)
    await addPayment(id, { amount_cents: 10000 })
    await doWorkout(id, 'Tlak na rovnej', [[60, 8]])
    await updateClient(id, { session_price_cents: 3000 })
    expect(await getCredit(id)).toMatchObject({ chargedCents: 2500, balanceCents: 7500, priceCents: 3000, remainingSessions: 2 })
  })

  it('previews the price before saving', async () => {
    const id = await client(2500)
    const w = await startWorkout(id)
    expect((await previewFinish(w)).priceCents).toBe(2500)
  })

  it('keeps clients apart', async () => {
    const a = await client(2500)
    const b = await createClient({ name: 'Klient B', session_price_cents: 4000 })
    await addPayment(a, { amount_cents: 10000 })
    await doWorkout(b, 'Tlak na rovnej', [[60, 8]])
    expect((await getCredit(a)).balanceCents).toBe(10000)
    expect((await getCredit(b)).balanceCents).toBe(-4000)
  })

  it('lists payments and charges together, newest first, charges negative', async () => {
    const id = await client(2500)
    await addPayment(id, { amount_cents: 10000, paid_at: Date.now() - 10 * 86400_000 })
    await doWorkout(id, 'Tlak na rovnej', [[60, 8]])
    const ledger = await listLedger(id)
    expect(ledger.map((e) => [e.kind, e.amountCents])).toEqual([
      ['workout', -2500],
      ['payment', 10000],
    ])
  })

  it('removing a payment changes the balance, and a write-off is a negative payment', async () => {
    const id = await client()
    const p = await addPayment(id, { amount_cents: 10000 })
    await addPayment(id, { amount_cents: -1000, note: 'oprava' })
    expect((await getCredit(id)).balanceCents).toBe(9000)
    await deletePayment(p)
    expect((await getCredit(id)).balanceCents).toBe(-1000)
  })

  it('rejects a zero or fractional amount and an unknown client', async () => {
    const id = await client()
    await expect(addPayment(id, { amount_cents: 0 })).rejects.toBeInstanceOf(ClientError)
    await expect(addPayment(id, { amount_cents: 10.5 })).rejects.toBeInstanceOf(ClientError)
    await expect(addPayment('nobody', { amount_cents: 100 })).rejects.toBeInstanceOf(ClientError)
  })
})

describe('client management', () => {
  it('needs a name, lists yourself first, hides archived clients', async () => {
    await expect(createClient({ name: '   ' })).rejects.toMatchObject({ code: 'name_required' })
    const b = await createClient({ name: 'Zuzana' })
    await createClient({ name: 'Adam' })
    expect((await listClients()).map((c) => c.name)).toEqual(['Ja', 'Adam', 'Zuzana'])
    await archiveClient(b, true)
    expect((await listClients()).map((c) => c.name)).toEqual(['Ja', 'Adam'])
    expect(await listClients(true)).toHaveLength(3)
    await expect(archiveClient(selfId, true)).rejects.toMatchObject({ code: 'cannot_archive_self' })
  })

  it('switches the current client, but not during a workout', async () => {
    const b = await createClient({ name: 'Zuzana' })
    await setCurrentClient(b)
    expect((await getCurrentClient()).id).toBe(b)
    await startWorkout(b)
    await expect(setCurrentClient(selfId)).rejects.toMatchObject({ code: 'workout_active' })
    expect((await getCurrentClient()).id).toBe(b)
  })

  it('falls back to yourself when the current client is archived', async () => {
    const b = await createClient({ name: 'Zuzana' })
    await setCurrentClient(b)
    await archiveClient(b, true)
    expect((await getCurrentClient()).id).toBe(selfId)
  })
})

describe('upgrade from version 1', () => {
  it('keeps old clients and workouts and gives them no price', async () => {
    const name = 'legacy-' + ++n
    const old = new Dexie(name)
    old.version(1).stores({ clients: 'id, name', workouts: 'id, status, started_at, [client_id+started_at]' })
    await old.table('clients').add({ id: 'c1', name: 'Ja', notes: '', is_self: true, archived: false, created_at: 1, updated_at: 1 })
    await old.table('workouts').add({ id: 'w1', client_id: 'c1', status: 'done', started_at: 5, title: 'Starý' })
    old.close()

    const upgraded = new CoachDb(name)
    expect((await upgraded.clients.get('c1'))!.session_price_cents).toBeNull()
    expect((await upgraded.workouts.get('w1'))!.price_cents).toBe(0)
    expect(await upgraded.payments.count()).toBe(0)
    upgraded.close()
  })
})

describe('custom exercises', () => {
  const valid = { name: 'Moj cvik', muscle_primary: 'Prsia', equipment: 'Stroj', type: 'weight_reps' as const }

  it('creates one that can be found without diacritics and is marked custom', async () => {
    const id = await createExercise({ ...valid, name: '  Môj   cvik ' })
    const found = (await listExercises({ query: 'moj cvik' })).find((e) => e.id === id)
    expect(found).toMatchObject({ name: 'Môj cvik', is_custom: true, archived: false })
  })

  it('rejects an empty name, an unknown muscle or type, and a duplicate of any exercise', async () => {
    await expect(createExercise({ ...valid, name: '  ' })).rejects.toMatchObject({ code: 'name_required' })
    await expect(createExercise({ ...valid, muscle_primary: 'Nič' })).rejects.toMatchObject({ code: 'bad_muscle' })
    await expect(createExercise({ ...valid, type: 'distance_duration' })).rejects.toMatchObject({ code: 'bad_type' })
    await expect(createExercise({ ...valid, name: 'tlak na rovnej lavicke' })).rejects.toMatchObject({ code: 'duplicate' })
    await createExercise(valid)
    await expect(createExercise({ ...valid, name: 'MOJ CVIK' })).rejects.toMatchObject({ code: 'duplicate' })
  })

  it('edits name, muscle and equipment but never the type, for any exercise', async () => {
    const id = await createExercise(valid)
    await updateExercise(id, { name: 'Iný názov', muscle_primary: 'Chrbát', equipment: 'Kladka' })
    expect(await db.exercises.get(id)).toMatchObject({ name: 'Iný názov', muscle_primary: 'Chrbát', equipment: 'Kladka', type: 'weight_reps' })
    await updateExercise(id, { name: 'Iný názov', muscle_primary: 'Chrbát', equipment: 'Kladka' }) // same name as itself is fine
    const starter = await exercise('Tlak na rovnej')
    await updateExercise(starter.id, { name: 'Moje obľúbené tlaky', muscle_primary: 'Prsia', equipment: 'Činka' })
    expect(await db.exercises.get(starter.id)).toMatchObject({ name: 'Moje obľúbené tlaky', type: starter.type })
    expect(baseName((await db.exercises.get(starter.id))!)).toBe(starter.name)
    await initData() // a renamed starter is not added again
    expect((await db.exercises.toArray()).filter((e) => e.id === starter.id)).toHaveLength(1)
    await expect(updateExercise('nope', { name: 'X', muscle_primary: 'Prsia', equipment: 'Činka' })).rejects.toMatchObject({ code: 'not_found' })
  })

  it('hides an archived exercise from the library but keeps it in finished workouts', async () => {
    const id = await createExercise(valid)
    const w = await startWorkout(selfId)
    await addExercises(w, [id])
    const set = (await getActiveWorkout())!.exercises[0].sets[0]
    await updateSet(set.id, { weight_kg: 50, reps: 5 })
    await setCompleted(set.id, true)
    await finishWorkout(w, { title: '', notes: '' })
    await archiveExercise(id)
    expect((await listExercises({ query: 'moj cvik' })).length).toBe(0)
    expect((await listWorkouts(selfId))[0].exercises[0].exercise.name).toBe('Moj cvik')
  })

  it('hides a starter exercise and brings it back, unless its name was taken', async () => {
    const starter = await exercise('Tlak na rovnej')
    await archiveExercise(starter.id)
    expect((await listExercises({ query: 'tlak na rovnej' })).some((e) => e.id === starter.id)).toBe(false)
    await initData() // stays hidden, is not added again
    expect((await listArchivedExercises()).map((e) => e.id)).toContain(starter.id)
    await restoreExercise(starter.id)
    expect((await listExercises({ query: 'tlak na rovnej' })).some((e) => e.id === starter.id)).toBe(true)
    await archiveExercise(starter.id)
    await createExercise({ ...valid, name: starter.name })
    await expect(restoreExercise(starter.id)).rejects.toMatchObject({ code: 'duplicate' })
  })

  it('knows which values each type records', () => {
    expect(fieldsOf('weight_reps')).toEqual({ weight: true, reps: true, duration: false })
    expect(fieldsOf('bodyweight_reps')).toEqual({ weight: false, reps: true, duration: false })
    expect(fieldsOf('duration')).toEqual({ weight: false, reps: false, duration: true })
  })
})

describe('timed exercises', () => {
  it('ships starter exercises that are timed, also for a database that had none', async () => {
    expect((await exercise('Plank')).type).toBe('duration')
    await db.exercises.where('name').equals('Plank').delete()
    await initData()
    expect((await exercise('Plank')).type).toBe('duration')
    expect(await db.exercises.where('name').equals('Plank').count()).toBe(1)
  })

  async function plankWorkout(seconds: number | null, finish = true) {
    const w = await startWorkout(selfId)
    await addExercises(w, [(await exercise('Plank')).id])
    const set = (await getActiveWorkout())!.exercises[0].sets[0]
    if (seconds != null) await updateSet(set.id, { duration_s: seconds })
    const result = await setCompleted(set.id, true)
    if (finish && result.ok) await finishWorkout(w, { title: '', notes: '' })
    return { w, set, result }
  }

  it('needs a time before a set counts, and does not ask for weight or reps', async () => {
    const { result } = await plankWorkout(null, false)
    expect(result).toEqual({ ok: false, reason: 'duration_missing' })
    await discardWorkout((await getActiveWorkout())!.workout.id)
    const ok = await plankWorkout(45)
    expect(ok.result).toEqual({ ok: true })
    const saved = (await db.workout_sets.toArray()).find((s) => s.duration_s === 45)!
    expect(saved).toMatchObject({ weight_kg: null, reps: null, duration_s: 45, completed: true })
  })

  it('shows last time and fills an empty set from it', async () => {
    await plankWorkout(60)
    const w = await startWorkout(selfId)
    await addExercises(w, [(await exercise('Plank')).id])
    const view = (await getActiveWorkout())!
    expect(view.exercises[0].previous).toEqual([{ weight_kg: null, reps: null, duration_s: 60 }])
    expect(await setCompleted(view.exercises[0].sets[0].id, true)).toEqual({ ok: true })
    expect((await db.workout_sets.get(view.exercises[0].sets[0].id))!.duration_s).toBe(60)
  })

  it('adds no volume', async () => {
    await plankWorkout(90)
    expect((await listWorkouts(selfId))[0].volumeKg).toBe(0)
  })
})

describe('set types, effort and notes', () => {
  it('keeps the set type and RPE, and leaves warm-ups out of the volume', async () => {
    const w = await startWorkout(selfId)
    await addExercises(w, [(await exercise('Tlak na rovnej')).id])
    const we = (await getActiveWorkout())!.exercises[0].we
    await addSet(we.id)
    const [warm, work] = (await getActiveWorkout())!.exercises[0].sets
    await updateSet(warm.id, { set_type: 'warm_up', weight_kg: 40, reps: 10 })
    await updateSet(work.id, { weight_kg: 100, reps: 5, rpe: 8.5 })
    await setCompleted(warm.id, true)
    await setCompleted(work.id, true)
    const sets = (await getActiveWorkout())!.exercises[0].sets
    expect(sets.map((s) => [s.set_type, s.rpe])).toEqual([['warm_up', null], ['normal', 8.5]])
    await finishWorkout(w, { title: '', notes: '' })
    expect((await listWorkouts(selfId))[0].volumeKg).toBe(500)
    await updateSet(work.id, { rpe: null })
    expect((await db.workout_sets.get(work.id))!.rpe).toBeNull()
  })

  it('saves a note on an exercise of the workout', async () => {
    const w = await startWorkout(selfId)
    await addExercises(w, [(await exercise('Tlak na rovnej')).id])
    const we = (await getActiveWorkout())!.exercises[0].we
    await updateExerciseNote(we.id, 'Úzky úchop')
    expect((await getActiveWorkout())!.exercises[0].we.notes).toBe('Úzky úchop')
  })
})

describe('time input', () => {
  it('formats seconds as m:ss and parses what was typed', () => {
    expect(fmtSetTime(45)).toBe('0:45')
    expect(fmtSetTime(90)).toBe('1:30')
    expect(fmtSetTime(3725)).toBe('1:02:05')
    expect(parseSetTime('1:30')).toBe(90)
    expect(parseSetTime('45')).toBe(45)
    expect(parseSetTime(' 2:05 ')).toBe(125)
    for (const bad of ['', '0', '0:00', '1:', ':30', '1:2:3', 'abc', '-5']) expect(parseSetTime(bad)).toBeNull()
  })
  it('keeps digits and one colon with at most two digits after it', () => {
    expect(sanitize('1:30', 'time')).toBe('1:30')
    expect(sanitize('1:3:0', 'time')).toBe('1:30')
    expect(sanitize('1:305', 'time')).toBe('1:30')
    expect(sanitize('a2b', 'time')).toBe('2')
  })
  it('accepts a default rest from 10 seconds to 10 minutes only', () => {
    expect(parseRest('90')).toBe(90)
    expect(parseRest('1:30')).toBe(90)
    expect(parseRest('9')).toBeNull()
    expect(parseRest('10:01')).toBeNull()
    expect(parseRest('10:00')).toBe(600)
  })
  it('writes a set the way its exercise records it', () => {
    const s = { weight_kg: 80, reps: 8, duration_s: null }
    expect(fmtSet(s, 'kg', { weight: true, reps: true, duration: false })).toBe('80×8')
    expect(fmtSet(s, 'kg', { weight: false, reps: true, duration: false })).toBe('8')
    expect(fmtSet({ weight_kg: null, reps: null, duration_s: 75 }, 'kg', { weight: false, reps: false, duration: true })).toBe('1:15')
  })
})

describe('routines', () => {
  async function draft(clientId: string, over: Partial<RoutineDraft> = {}): Promise<RoutineDraft> {
    return {
      client_id: clientId,
      folder_id: null,
      name: 'Push',
      notes: 'Pokojne',
      exercises: [
        {
          exercise_id: (await exercise('Tlak na rovnej')).id,
          rest_seconds: 120,
          notes: 'Pauza 1 s',
          sets: [
            { set_type: 'warm_up', target_weight_kg: 40, target_reps_min: 10, target_reps_max: 10, target_duration_s: null },
            { set_type: 'normal', target_weight_kg: 80, target_reps_min: 6, target_reps_max: 8, target_duration_s: null },
            { set_type: 'normal', target_weight_kg: 80, target_reps_min: 6, target_reps_max: 8, target_duration_s: null },
          ],
        },
        {
          exercise_id: (await db.exercises.where('name').equals('Plank').first())!.id,
          rest_seconds: null,
          notes: '',
          sets: [{ set_type: 'normal', target_weight_kg: null, target_reps_min: null, target_reps_max: null, target_duration_s: 60 }],
        },
      ],
      ...over,
    }
  }

  it('saves a routine and reads it back unchanged', async () => {
    const id = await saveRoutine(await draft(selfId))
    const back = (await getRoutine(id))!
    expect(back).toMatchObject({ id, client_id: selfId, name: 'Push', notes: 'Pokojne' })
    expect(back.exercises).toHaveLength(2)
    expect(back.exercises[0]).toMatchObject({ rest_seconds: 120, notes: 'Pauza 1 s' })
    expect(back.exercises[0].sets.map((s) => [s.set_type, s.target_weight_kg, s.target_reps_min, s.target_reps_max])).toEqual([
      ['warm_up', 40, 10, 10],
      ['normal', 80, 6, 8],
      ['normal', 80, 6, 8],
    ])
    expect(back.exercises[1].sets[0].target_duration_s).toBe(60)
  })

  it('needs a name and an exercise, and a sensible rep range', async () => {
    await expect(saveRoutine(await draft(selfId, { name: '  ' }))).rejects.toMatchObject({ code: 'name_required' })
    await expect(saveRoutine(await draft(selfId, { exercises: [] }))).rejects.toMatchObject({ code: 'no_exercises' })
    const bad = await draft(selfId)
    bad.exercises[0].sets[1].target_reps_max = 4
    await expect(saveRoutine(bad)).rejects.toMatchObject({ code: 'bad_range' })
  })

  it('replaces the exercises and sets when edited, and keeps one row per routine', async () => {
    const id = await saveRoutine(await draft(selfId))
    const edit = (await getRoutine(id))!
    edit.name = 'Push A'
    edit.exercises = edit.exercises.slice(0, 1)
    edit.exercises[0].sets = edit.exercises[0].sets.slice(1)
    await saveRoutine(edit)
    const back = (await getRoutine(id))!
    expect(back.name).toBe('Push A')
    expect(back.exercises).toHaveLength(1)
    expect(back.exercises[0].sets).toHaveLength(2)
    expect(await db.routines.count()).toBe(1)
    expect(await db.routine_exercises.count()).toBe(1)
    expect(await db.routine_sets.count()).toBe(2)
  })

  it('keeps routines and folders of different clients apart', async () => {
    const other = await createClient({ name: 'Zuzana' })
    await saveRoutine(await draft(selfId, { name: 'Moja' }))
    const f = await createFolder(other, 'Zuzanine')
    await saveRoutine(await draft(other, { name: 'Jej', folder_id: f }))
    expect((await listRoutines(selfId)).routines.map((r) => r.routine.name)).toEqual(['Moja'])
    expect((await listRoutines(selfId)).folders).toHaveLength(0)
    expect((await listRoutines(other)).routines.map((r) => r.routine.name)).toEqual(['Jej'])
    await expect(saveRoutine(await draft(selfId, { folder_id: f }))).rejects.toMatchObject({ code: 'bad_folder' })
  })

  it('summarises the exercises of each routine for the list', async () => {
    await saveRoutine(await draft(selfId))
    const [s] = (await listRoutines(selfId)).routines
    expect(s.exerciseCount).toBe(2)
    expect(s.exerciseNames).toEqual(['Tlak na rovnej lavičke', 'Plank'])
  })

  it('duplicates a routine with a new name and rows of its own', async () => {
    const id = await saveRoutine(await draft(selfId))
    const copy = await duplicateRoutine(id)
    expect(copy).not.toBe(id)
    expect((await getRoutine(copy))!.name).toBe('Push (kópia)')
    expect((await getRoutine(copy))!.exercises[0].sets).toHaveLength(3)
    expect(await db.routines.count()).toBe(2)
  })

  it('names, renames and deletes folders; routines in a deleted folder move out and stay', async () => {
    const f = await createFolder(selfId, ' Hore ')
    await expect(createFolder(selfId, ' ')).rejects.toMatchObject({ code: 'name_required' })
    await renameFolder(f, 'Horná časť')
    const id = await saveRoutine(await draft(selfId, { folder_id: f }))
    expect((await listRoutines(selfId)).folders.map((x) => x.name)).toEqual(['Horná časť'])
    await deleteFolder(f)
    expect((await listRoutines(selfId)).folders).toHaveLength(0)
    expect((await getRoutine(id))!.folder_id).toBeNull()
  })

  it('starts a workout from a routine with its exercises, set types, goals and rest times', async () => {
    const id = await saveRoutine(await draft(selfId))
    const w = await startWorkout(selfId, id)
    const view = (await getActiveWorkout())!
    expect(view.workout.routine_id).toBe(id)
    expect(view.exercises.map((e) => e.exercise.name)).toEqual(['Tlak na rovnej lavičke', 'Plank'])
    expect(view.exercises[0].we).toMatchObject({ rest_seconds: 120, notes: 'Pauza 1 s' })
    const sets = view.exercises[0].sets
    expect(sets.map((s) => s.set_type)).toEqual(['warm_up', 'normal', 'normal'])
    expect(sets[1]).toMatchObject({ target_weight_kg: 80, target_reps_min: 6, target_reps_max: 8, weight_kg: null, reps: null, completed: false })
    expect(view.exercises[1].sets[0].target_duration_s).toBe(60)
    expect(w).toBe(view.workout.id)
  })

  it('fills an empty ticked set from last time first, not from the goal', async () => {
    await doWorkout(selfId, 'Tlak na rovnej', [[85, 7], [82.5, 6]]) // no warm-up last time
    const id = await saveRoutine(await draft(selfId))
    await startWorkout(selfId, id)
    const sets = (await getActiveWorkout())!.exercises[0].sets
    for (const s of sets) expect(await setCompleted(s.id, true)).toEqual({ ok: true })
    // the warm-up has no last time: its goal; the working sets get last time's working sets in order
    expect((await getActiveWorkout())!.exercises[0].sets.map((s) => [s.weight_kg, s.reps])).toEqual([[40, 10], [85, 7], [82.5, 6]])
  })

  it('fills an empty ticked set from the goal (lower end of the range) when there is no last time', async () => {
    const id = await saveRoutine(await draft(selfId))
    await startWorkout(selfId, id)
    const sets = (await getActiveWorkout())!.exercises[0].sets
    expect(await setCompleted(sets[1].id, true)).toEqual({ ok: true })
    expect(await db.workout_sets.get(sets[1].id)).toMatchObject({ weight_kg: 80, reps: 6, completed: true })
  })

  it('finds the exercises added and removed in the workout, and puts them into the routine in their place', async () => {
    const id = await saveRoutine(await draft(selfId)) // bench press, plank
    await db.routines.update(id, { updated_at: Date.now() - 1000 })
    const w = await startWorkout(selfId, id)
    expect(await routineChange(w)).toBeNull() // nothing ticked is only skipped, not removed

    await addExercises(w, [(await exercise('Drep s činkou')).id, (await exercise('Kliky')).id])
    let ex = (await getActiveWorkout())!.exercises
    expect(await routineChange(w)).toBeNull() // added but never done: not saved with the workout either
    await updateSet(ex[2].sets[0].id, { weight_kg: 100, reps: 5 })
    await setCompleted(ex[2].sets[0].id, true)
    await db.workout_exercises.update(ex[2].we.id, { rest_seconds: 0 }) // no rest timer: a routine cannot hold that
    await moveExerciseTo(ex[2].we.id, 1)
    ex = (await getActiveWorkout())!.exercises
    await removeExercise(ex.find((e) => e.exercise.name === 'Plank')!.we.id)

    const change = (await routineChange(w))!
    expect(change.added.map((e) => e.name)).toEqual(['Drep s činkou'])
    expect(change.removed.map((e) => e.name)).toEqual(['Plank'])
    const before = (await getRoutine(id))!
    expect(before.exercises).toHaveLength(2) // asking changes nothing

    await saveRoutine(change.draft)
    const after = (await getRoutine(id))!
    expect(after.exercises).toHaveLength(2)
    expect(after.exercises[0]).toEqual(before.exercises[0]) // the kept exercise keeps its goals, rest and note
    expect(after.exercises[1]).toMatchObject({ rest_seconds: null, sets: [{ target_weight_kg: 100, target_reps_min: 5, target_reps_max: 5 }] })
  })

  it('a routine edited during the workout, or no routine, asks about nothing', async () => {
    const id = await saveRoutine(await draft(selfId))
    const w = await startWorkout(selfId, id)
    await removeExercise((await getActiveWorkout())!.exercises[1].we.id)
    await db.routines.update(id, { updated_at: Date.now() + 1000 })
    expect(await routineChange(w)).toBeNull()
    await discardWorkout(w)
    const free = await startWorkout(selfId)
    await addExercises(free, [(await exercise('Kliky')).id])
    expect(await routineChange(free)).toBeNull()
  })

  it('does not copy later routine edits into a workout that already started', async () => {
    const id = await saveRoutine(await draft(selfId))
    await startWorkout(selfId, id)
    const edit = (await getRoutine(id))!
    edit.exercises = edit.exercises.slice(1)
    await saveRoutine(edit)
    expect((await getActiveWorkout())!.exercises).toHaveLength(2)
  })

  it('refuses another client\'s routine and a second workout in progress', async () => {
    const other = await createClient({ name: 'Zuzana' })
    const mine = await saveRoutine(await draft(selfId))
    await expect(startWorkout(other, mine)).rejects.toMatchObject({ code: 'routine_not_found' })
    await startWorkout(selfId, mine)
    await expect(startWorkout(selfId, mine)).rejects.toMatchObject({ code: 'already_active' })
  })

  it('keeps finished workouts when their routine is deleted', async () => {
    const id = await saveRoutine(await draft(selfId))
    const w = await startWorkout(selfId, id)
    const set = (await getActiveWorkout())!.exercises[0].sets[1]
    await setCompleted(set.id, true)
    await finishWorkout(w, { title: 'Hotovo', notes: '' })
    await deleteRoutine(id)
    expect(await getRoutine(id)).toBeNull()
    expect(await db.routine_sets.count()).toBe(0)
    expect((await db.workouts.get(w))!.routine_id).toBeNull()
    expect((await listWorkouts(selfId))).toHaveLength(1)
  })

  it('turns a finished workout into a routine with the completed sets as goals', async () => {
    const w = await startWorkout(selfId)
    await addExercises(w, [(await exercise('Tlak na rovnej')).id])
    const we = (await getActiveWorkout())!.exercises[0].we
    await addSet(we.id)
    const [a, b] = (await getActiveWorkout())!.exercises[0].sets
    await updateSet(a.id, { weight_kg: 60, reps: 8 })
    await updateSet(b.id, { weight_kg: 100, reps: 5 }) // never ticked: left out
    await setCompleted(a.id, true)
    await finishWorkout(w, { title: 'Pondelok', notes: '' })
    const id = await routineFromWorkout(w)
    const r = (await getRoutine(id))!
    expect(r.name).toBe('Pondelok')
    expect(r.exercises[0].sets).toEqual([{ set_type: 'normal', target_weight_kg: 60, target_reps_min: 8, target_reps_max: 8, target_duration_s: null }])
  })
})

describe('editing finished workouts', () => {
  it('shows the completed sets of a finished workout and nothing for an active one', async () => {
    await doWorkout(selfId, 'Tlak na rovnej', [[80, 8], [80, 6]])
    const id = (await listWorkouts(selfId))[0].workout.id
    const d = (await getWorkoutDetail(id))!
    expect(d.setCount).toBe(2)
    expect(d.volumeKg).toBe(80 * 8 + 80 * 6)
    expect(await getWorkoutDetail('nobody')).toBeNull()
    const active = await startWorkout(selfId)
    expect(await getWorkoutDetail(active)).toBeNull()
  })

  it('edits title, notes, start, duration and price, and moves the sets with the start', async () => {
    await doWorkout(selfId, 'Tlak na rovnej', [[80, 8]])
    const id = (await listWorkouts(selfId))[0].workout.id
    const start = Date.now() - 3 * 86400_000
    await updateWorkout(id, { title: ' Utorok ', notes: 'Dobré', started_at: start, duration_ms: 45 * 60_000, price_cents: 0 })
    const w = (await db.workouts.get(id))!
    expect(w).toMatchObject({ title: 'Utorok', notes: 'Dobré', started_at: start, ended_at: start + 45 * 60_000 })
    expect((await db.workout_sets.where('workout_id').equals(id).first())!.performed_at).toBe(start)
  })

  it('makes "last time" follow the corrected date', async () => {
    await doWorkout(selfId, 'Tlak na rovnej', [[80, 8]])
    const first = (await listWorkouts(selfId))[0].workout.id
    await doWorkout(selfId, 'Tlak na rovnej', [[90, 5]])
    // move the newer workout before the older one
    const newer = (await listWorkouts(selfId))[0].workout.id
    await updateWorkout(newer, { title: '', notes: '', started_at: Date.now() - 10 * 86400_000, duration_ms: 60_000, price_cents: 0 })
    const bench = (await exercise('Tlak na rovnej')).id
    expect(first).not.toBe(newer)
    expect((await lastValues(selfId, bench, Date.now() + 1000))[0]).toMatchObject({ weight_kg: 80, reps: 8 })
  })

  it('rejects a start in the future, a duration under a minute and a negative price', async () => {
    await doWorkout(selfId, 'Tlak na rovnej', [[80, 8]])
    const id = (await listWorkouts(selfId))[0].workout.id
    const ok = { title: '', notes: '', started_at: Date.now() - 1000, duration_ms: 60_000, price_cents: 0 }
    await expect(updateWorkout(id, { ...ok, started_at: Date.now() + 3600_000 })).rejects.toMatchObject({ code: 'in_future' })
    await expect(updateWorkout(id, { ...ok, duration_ms: 30_000 })).rejects.toMatchObject({ code: 'bad_duration' })
    await expect(updateWorkout(id, { ...ok, price_cents: -5 })).rejects.toMatchObject({ code: 'bad_price' })
  })

  it('removes a set, drops an exercise left empty, and refuses to remove the last set', async () => {
    const w = await startWorkout(selfId)
    await addExercises(w, [(await exercise('Tlak na rovnej')).id, (await exercise('Drep s činkou')).id])
    const view = (await getActiveWorkout())!
    for (const ae of view.exercises) {
      await updateSet(ae.sets[0].id, { weight_kg: 50, reps: 5 })
      await setCompleted(ae.sets[0].id, true)
    }
    await finishWorkout(w, { title: '', notes: '' })
    const [first, second] = (await getWorkoutDetail(w))!.exercises
    await removePastSet(first.sets[0].id)
    expect((await getWorkoutDetail(w))!.exercises.map((e) => e.exercise.name)).toEqual([second.exercise.name])
    await expect(removePastSet(second.sets[0].id)).rejects.toMatchObject({ code: 'last_set' })
  })

  it('deletes a workout with its sets and gives the price back to the client credit', async () => {
    const id = await createClient({ name: 'Zuzana', session_price_cents: 2500 })
    await addPayment(id, { amount_cents: 5000 })
    await doWorkout(id, 'Tlak na rovnej', [[60, 8]])
    expect((await getCredit(id)).balanceCents).toBe(2500)
    const w = (await listWorkouts(id))[0].workout.id
    await deleteWorkout(w)
    expect((await getCredit(id)).balanceCents).toBe(5000)
    expect(await db.workouts.get(w)).toBeUndefined()
    expect(await db.workout_sets.where('workout_id').equals(w).count()).toBe(0)
    expect(await db.workout_exercises.where('workout_id').equals(w).count()).toBe(0)
    await expect(deleteWorkout(w)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('cannot delete a workout in progress with the history delete', async () => {
    const active = await startWorkout(selfId)
    await expect(deleteWorkout(active)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('changing the price of a finished workout changes the credit', async () => {
    const id = await createClient({ name: 'Zuzana', session_price_cents: 2500 })
    await doWorkout(id, 'Tlak na rovnej', [[60, 8]])
    const w = (await listWorkouts(id))[0].workout
    await updateWorkout(w.id, { title: '', notes: '', started_at: w.started_at, duration_ms: 60_000, price_cents: 0 })
    expect((await getCredit(id)).balanceCents).toBe(0)
    expect((await getCredit(id)).chargedSessions).toBe(0)
  })
})

describe('backup and restore', () => {
  /** A phone with a client, a payment, a routine and two workouts. */
  async function fill() {
    const zuzana = await createClient({ name: 'Zuzana', session_price_cents: 2500 })
    await addPayment(zuzana, { amount_cents: 10000 })
    await doWorkout(zuzana, 'Tlak na rovnej', [[60, 8], [60, 7]])
    await doWorkout(selfId, 'Drep s činkou', [[100, 5]])
    await createExercise({ name: 'Skákanie na debne', muscle_primary: 'Celé telo', equipment: 'Iné', type: 'duration' })
    return zuzana
  }
  const fresh = () => switchDatabase(new CoachDb('test-' + ++n))
  const dump = async () => JSON.stringify(Object.fromEntries(await Promise.all(['clients', 'workouts', 'workout_sets', 'payments', 'exercises'].map(async (t) => [t, (await db.table(t).toArray()).sort((a, b) => (a.id < b.id ? -1 : 1))]))))

  it('exports every table and leaves out phone-only settings', async () => {
    await fill()
    await markBackedUp()
    const b = await buildBackup()
    expect(b.format).toBe('treningovy-dennik-backup')
    expect(b.tables.clients).toHaveLength(2)
    expect(b.tables.workouts).toHaveLength(2)
    expect(b.tables.payments).toHaveLength(1)
    expect(b.tables.settings.some((s) => s.key === 'last_backup_at' || s.key === 'schema_version')).toBe(false)
    expect(b.tables.settings.some((s) => s.key === 'unit')).toBe(true)
  })

  it('restores a plain backup onto an empty phone exactly (replace)', async () => {
    const zuzana = await fill()
    const before = await dump()
    const text = await serializeBackup(await buildBackup())
    fresh()
    await initData()
    const parsed = await parseBackup(text)
    await importBackup(parsed, 'replace')
    expect(await dump()).toBe(before)
    expect((await getCredit(zuzana)).balanceCents).toBe(10000 - 2500)
    expect((await listWorkouts(zuzana))).toHaveLength(1)
    expect((await listClients()).filter((c) => c.is_self)).toHaveLength(1)
  })

  it('replace removes what the phone had before', async () => {
    const text = await serializeBackup(await buildBackup())
    await createClient({ name: 'Neskôr' })
    await importBackup(await parseBackup(text), 'replace')
    expect((await listClients()).map((c) => c.name)).toEqual(['Ja'])
  })

  it('encrypts with a passphrase and restores with it, and refuses a wrong or missing one', async () => {
    await fill()
    const text = await serializeBackup(await buildBackup(), 'tajne heslo')
    expect(isEncrypted(text)).toBe(true)
    expect(text).not.toContain('Zuzana')
    await expect(parseBackup(text)).rejects.toMatchObject({ code: 'needs_passphrase' })
    await expect(parseBackup(text, 'zle')).rejects.toMatchObject({ code: 'wrong_passphrase' })
    const ok = await parseBackup(text, 'tajne heslo')
    expect(ok.tables.clients).toHaveLength(2)
  })

  it('notices a changed encrypted file', async () => {
    const text = JSON.parse(await serializeBackup(await buildBackup(), 'x'))
    text.data = text.data.slice(0, -8) + 'AAAAAAAA'
    await expect(parseBackup(JSON.stringify(text), 'x')).rejects.toBeInstanceOf(BackupError)
  })

  it('refuses files that are not backups, are damaged or are from a newer version', async () => {
    await expect(parseBackup('hello')).rejects.toMatchObject({ code: 'not_json' })
    await expect(parseBackup('{"a":1}')).rejects.toMatchObject({ code: 'not_backup' })
    const good = await buildBackup()
    await expect(parseBackup(JSON.stringify({ ...good, schema: 99 }))).rejects.toMatchObject({ code: 'too_new' })
    await expect(parseBackup(JSON.stringify({ ...good, tables: { ...good.tables, workouts: 'nope' } }))).rejects.toMatchObject({ code: 'corrupt' })
    await expect(parseBackup(JSON.stringify({ ...good, tables: { ...good.tables, clients: [] } }))).rejects.toMatchObject({ code: 'corrupt' })
    await expect(parseBackup(JSON.stringify({ ...good, tables: { ...good.tables, workouts: [{ title: 'bez id' }] } }))).rejects.toMatchObject({ code: 'corrupt' })
  })

  it('accepts a backup from before client credit and fills in the new fields', async () => {
    const b = await buildBackup()
    const old = JSON.parse(JSON.stringify(b))
    old.schema = 1
    delete old.tables.payments
    for (const c of old.tables.clients) delete c.session_price_cents
    for (const w of old.tables.workouts) delete w.price_cents
    const parsed = await parseBackup(JSON.stringify(old))
    expect(parsed.tables.payments).toEqual([])
    expect(parsed.tables.clients[0].session_price_cents).toBeNull()
  })

  it('merge into the same phone adds nothing', async () => {
    await fill()
    const b = await parseBackup(await serializeBackup(await buildBackup()))
    const p = await previewImport(b, 'merge')
    expect(p.lines.every((l) => l.added === 0)).toBe(true)
    const before = await dump()
    await importBackup(b, 'merge')
    expect(await dump()).toBe(before)
  })

  it('merge from another phone adds its clients and workouts, maps "me" and same-name exercises, and skips a workout in progress', async () => {
    // Phone A
    const a = await fill()
    await startWorkout(selfId) // in progress on A
    const text = await serializeBackup(await buildBackup())
    // Phone B: its own "me", the same starter exercises under new ids, one workout of its own
    fresh()
    const bSelf = (await initData()).selfId
    await doWorkout(bSelf, 'Tlak na rovnej', [[70, 6]])
    const incoming = await parseBackup(text)
    const preview = await previewImport(incoming, 'merge')
    expect(preview.skippedActive).toBe(1)
    expect(preview.lines.find((l) => l.label === 'Klienti')).toMatchObject({ incoming: 2, added: 1, local: 1 })
    await importBackup(incoming, 'merge')

    const clients = await listClients()
    expect(clients.filter((c) => c.is_self)).toHaveLength(1)
    expect(clients.find((c) => c.name === 'Zuzana')!.id).toBe(a)
    // A's workout of "me" now belongs to B's "me"; B keeps its own workout too
    expect((await listWorkouts(bSelf)).length).toBe(2)
    expect((await listWorkouts(a)).length).toBe(1)
    expect(await db.workouts.where('status').equals('active').count()).toBe(0)
    // No duplicate starter exercises, and the imported sets point at an exercise that exists
    const names = (await db.exercises.toArray()).map((e) => e.name)
    expect(new Set(names).size).toBe(names.length)
    for (const s of await db.workout_sets.toArray()) expect(await db.exercises.get(s.exercise_id)).toBeDefined()
    // The custom exercise from A came over
    expect(names).toContain('Skákanie na debne')
    // Credit follows the client
    expect((await getCredit(a)).balanceCents).toBe(7500)
  })

  it('a restore leaves one workout in progress if the file had one (replace)', async () => {
    await startWorkout(selfId)
    const text = await serializeBackup(await buildBackup())
    fresh()
    await initData()
    await importBackup(await parseBackup(text), 'replace')
    expect(await getActiveWorkout()).not.toBeNull()
  })

  it('reports when the last backup was and how many workouts changed since', async () => {
    await fill()
    expect(await getBackupStatus()).toEqual({ lastBackupAt: null, changedSince: 2 })
    await markBackedUp()
    const s = await getBackupStatus()
    expect(s.lastBackupAt).not.toBeNull()
    expect(s.changedSince).toBe(0)
    await new Promise((r) => setTimeout(r, 5))
    await doWorkout(selfId, 'Drep s činkou', [[110, 3]])
    expect((await getBackupStatus()).changedSince).toBe(1)
  })

  it('makes a CSV with one row per completed set, Slovak spreadsheet style', async () => {
    const zuzana = await fill()
    const csv = await buildCsv(zuzana)
    const lines = csv.replace('\ufeff', '').trim().split('\r\n')
    expect(csv.startsWith('\ufeff')).toBe(true)
    expect(lines[0]).toBe('Klient;Dátum;Začiatok;Tréning;Cvik;Séria;Typ série;Váha (kg);Opakovania;Čas (s);RPE;Poznámka k cviku')
    expect(lines).toHaveLength(3)
    expect(lines[1]).toContain('Zuzana;')
    expect(lines[1]).toContain(';Tlak na rovnej lavičke;1;pracovná;60;8;')
    expect((await buildCsv(null)).trim().split('\r\n')).toHaveLength(4)
  })

  it('writes a decimal weight with a comma and defuses text that starts like a formula', async () => {
    const id = await createClient({ name: '=SUM(A1)' })
    await doWorkout(id, 'Tlak na rovnej', [[62.5, 8]])
    const row = (await buildCsv(id)).trim().split('\r\n')[1]
    expect(row.startsWith("'=SUM(A1);")).toBe(true)
    expect(row).toContain(';62,5;8;')
  })
})

describe('client report', () => {
  const DAY = 86_400_000
  /** Day offsets are counted back from noon today, so they stay on the same calendar day in any time zone. */
  const at = (daysAgo: number) => startOfDay(Date.now() - daysAgo * DAY) + 12 * 3600_000
  /** A finished workout moved to a day in the past. Returns its id. */
  async function past(clientId: string, daysAgo: number, name: string, sets: [number, number][], minutes = 45) {
    await doWorkout(clientId, name, sets)
    const w = (await listWorkouts(clientId))[0].workout
    await updateWorkout(w.id, { title: '', notes: '', started_at: at(daysAgo), duration_ms: minutes * 60_000, price_cents: w.price_cents })
    return w.id
  }
  const range = (fromDaysAgo: number, toDaysAgo = 0) => [startOfDay(at(fromDaysAgo)), endOfDay(at(toDaysAgo))] as const

  it('says plainly when there is nothing in the range', async () => {
    const r = await clientReport(selfId, ...range(30))
    expect(r.empty).toBe(true)
    expect(r.attendance).toMatchObject({ sessions: 0, totalSets: 0, volumeKg: 0, avgDurationMs: null, longestGapDays: null })
    expect(r.exercises).toEqual([])
  })

  it('counts sessions, sets, volume and the average duration, leaving warm-ups out', async () => {
    await past(selfId, 20, 'Tlak na rovnej', [[60, 10], [80, 5]], 40)
    await past(selfId, 10, 'Tlak na rovnej', [[85, 5]], 60)
    // a warm-up set must not count
    const w = await startWorkout(selfId)
    await addExercises(w, [(await exercise('Tlak na rovnej')).id])
    const s = (await getActiveWorkout())!.exercises[0].sets[0]
    await updateSet(s.id, { weight_kg: 20, reps: 15, set_type: 'warm_up' })
    await setCompleted(s.id, true)
    await finishWorkout(w, { title: '', notes: '' })
    const r = await clientReport(selfId, ...range(30))
    expect(r.attendance.sessions).toBe(3)
    expect(r.attendance.totalSets).toBe(3)
    expect(r.attendance.volumeKg).toBe(60 * 10 + 80 * 5 + 85 * 5)
    expect(r.attendance.avgDurationMs).not.toBeNull()
    expect(r.exercises[0].sessions).toHaveLength(2)
    expect(r.exercises[0].sessions[0].volumeKg).toBe(60 * 10 + 80 * 5)
  })

  it('finds the longest gap and the sessions per week', async () => {
    await past(selfId, 27, 'Tlak na rovnej', [[60, 8]])
    await past(selfId, 20, 'Tlak na rovnej', [[60, 8]])
    await past(selfId, 6, 'Tlak na rovnej', [[60, 8]])
    const r = await clientReport(selfId, ...range(27))
    expect(r.attendance.longestGapDays).toBe(14)
    expect(r.attendance.perWeek).toBeCloseTo(3 / (27 / 7), 1)
  })

  it('groups by week for a short range and by month for a long one, with empty buckets kept', async () => {
    await past(selfId, 100, 'Tlak na rovnej', [[60, 8]])
    await past(selfId, 5, 'Tlak na rovnej', [[60, 8]])
    const short = await clientReport(selfId, ...range(14))
    expect(short.attendance.bucket).toBe('week')
    expect(short.attendance.buckets.reduce((n, b) => n + b.sessions, 0)).toBe(1)
    expect(short.attendance.buckets.length).toBeGreaterThanOrEqual(2)
    const long = await clientReport(selfId, ...range(200))
    expect(long.attendance.bucket).toBe('month')
    expect(long.attendance.buckets.reduce((n, b) => n + b.sessions, 0)).toBe(2)
    expect(long.attendance.buckets.some((b) => b.sessions === 0)).toBe(true)
  })

  it('shows progress per exercise: first, last, change, best and e1RM', async () => {
    await past(selfId, 30, 'Tlak na rovnej', [[60, 10]])
    await past(selfId, 15, 'Tlak na rovnej', [[70, 8]])
    await past(selfId, 2, 'Tlak na rovnej', [[80, 5]])
    const p = (await clientReport(selfId, ...range(40))).exercises[0]
    expect(p.metric).toBe('weight')
    expect(p.values).toEqual([60, 70, 80])
    expect(p.first).toBe(60)
    expect(p.last).toBe(80)
    expect(p.change).toBe(20)
    expect(p.changePct).toBeCloseTo(33.33, 1)
    expect(p.bestWeightKg).toBe(80)
    expect(p.bestE1rmKg).toBeCloseTo(Math.max(60 * (1 + 10 / 30), 70 * (1 + 8 / 30), 80 * (1 + 5 / 30)), 5)
    expect(p.records).toBe(2) // the first session ever is the starting point
  })

  it('compares records with history from before the range', async () => {
    await past(selfId, 60, 'Tlak na rovnej', [[100, 5]])
    await past(selfId, 10, 'Tlak na rovnej', [[90, 5]])
    await past(selfId, 3, 'Tlak na rovnej', [[105, 3]])
    const p = (await clientReport(selfId, ...range(20))).exercises[0]
    expect(p.sessions).toHaveLength(2)
    expect(p.records).toBe(1) // 90 does not beat the earlier 100, 105 does
  })

  it('uses reps for bodyweight and time for timed exercises', async () => {
    const plank = (await db.exercises.where('name').equals('Plank').first())!
    const w = await startWorkout(selfId)
    await addExercises(w, [plank.id])
    const s = (await getActiveWorkout())!.exercises[0].sets[0]
    await updateSet(s.id, { duration_s: 75 })
    await setCompleted(s.id, true)
    await finishWorkout(w, { title: '', notes: '' })
    await past(selfId, 4, 'Kliky', [[0, 20]])
    const r = await clientReport(selfId, ...range(10))
    const byName = (n: string) => r.exercises.find((e) => e.exercise.name === n)!
    expect(byName('Plank')).toMatchObject({ metric: 'duration', last: 75, bestDurationS: 75 })
    expect(byName('Kliky')).toMatchObject({ metric: 'reps', last: 20, bestReps: 20 })
  })

  it('only shows this client, and only finished workouts', async () => {
    const other = await createClient({ name: 'Zuzana' })
    await past(selfId, 5, 'Tlak na rovnej', [[60, 8]])
    await past(other, 5, 'Drep s činkou', [[100, 5]])
    await startWorkout(other) // in progress: not in the report
    const mine = await clientReport(selfId, ...range(10))
    const hers = await clientReport(other, ...range(10))
    expect(mine.exercises.map((e) => e.exercise.name)).toEqual(['Tlak na rovnej lavičke'])
    expect(hers.exercises.map((e) => e.exercise.name)).toEqual(['Drep s činkou'])
    expect(hers.client.name).toBe('Zuzana')
    expect(hers.attendance.sessions).toBe(1)
  })

  it('follows an edit: a deleted workout leaves the report', async () => {
    const id = await past(selfId, 5, 'Tlak na rovnej', [[60, 8]])
    await past(selfId, 3, 'Tlak na rovnej', [[70, 8]])
    await deleteWorkout(id)
    const r = await clientReport(selfId, ...range(10))
    expect(r.attendance.sessions).toBe(1)
    expect(r.exercises[0].values).toEqual([70])
  })

  it('includes the first and last day of the range completely', async () => {
    await past(selfId, 7, 'Tlak na rovnej', [[60, 8]])
    expect((await clientReport(selfId, startOfDay(at(7)), endOfDay(at(7)))).attendance.sessions).toBe(1)
    expect((await clientReport(selfId, startOfDay(at(6)), endOfDay(at(0)))).attendance.sessions).toBe(0)
  })

  it('estimates the one-rep max only for 1 to 12 reps', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100)
    expect(estimateOneRepMax(100, 10)).toBeCloseTo(133.33, 1)
    expect(estimateOneRepMax(100, 13)).toBeNull()
    expect(estimateOneRepMax(0, 5)).toBeNull()
  })
})

describe('copying routines to clients', () => {
  async function routineFor(clientId: string, name = 'Push A') {
    const ex = (await exercise('Tlak na rovnej')).id
    return saveRoutine({
      client_id: clientId,
      folder_id: null,
      name,
      notes: 'Pokojne',
      exercises: [
        {
          exercise_id: ex,
          rest_seconds: 120,
          notes: 'Pauza',
          sets: [
            { set_type: 'warm_up', target_weight_kg: 40, target_reps_min: 10, target_reps_max: 10, target_duration_s: null },
            { set_type: 'normal', target_weight_kg: 80, target_reps_min: 6, target_reps_max: 8, target_duration_s: null },
          ],
        },
      ],
    })
  }

  it('gives each chosen client their own full copy and leaves the source alone', async () => {
    const a = await createClient({ name: 'Anna' })
    const b = await createClient({ name: 'Boris' })
    const src = await routineFor(selfId)
    const ids = await copyRoutineToClients(src, [a, b])
    expect(ids).toHaveLength(2)
    for (const [i, c] of [a, b].entries()) {
      const copy = (await getRoutine(ids[i]))!
      expect(copy).toMatchObject({ client_id: c, name: 'Push A', notes: 'Pokojne', folder_id: null })
      expect(copy.exercises[0]).toMatchObject({ rest_seconds: 120, notes: 'Pauza' })
      expect(copy.exercises[0].sets.map((s) => [s.set_type, s.target_weight_kg, s.target_reps_min, s.target_reps_max])).toEqual([['warm_up', 40, 10, 10], ['normal', 80, 6, 8]])
    }
    expect((await getRoutine(src))!.client_id).toBe(selfId)
    expect(await db.routines.count()).toBe(3)
  })

  it('copies are independent: changing one does not change the other', async () => {
    const a = await createClient({ name: 'Anna' })
    const src = await routineFor(selfId)
    const [copy] = await copyRoutineToClients(src, [a])
    const edit = (await getRoutine(copy))!
    edit.name = 'Anna push'
    edit.exercises[0].sets[1].target_weight_kg = 50
    await saveRoutine(edit)
    expect((await getRoutine(src))!.name).toBe('Push A')
    expect((await getRoutine(src))!.exercises[0].sets[1].target_weight_kg).toBe(80)
  })

  it('puts the copy outside folders, keeps the source in its folder', async () => {
    const a = await createClient({ name: 'Anna' })
    const f = await createFolder(selfId, 'Sila')
    const src = await routineFor(selfId)
    const draft = (await getRoutine(src))!
    await saveRoutine({ ...draft, folder_id: f })
    const [copy] = await copyRoutineToClients(src, [a])
    expect((await getRoutine(copy))!.folder_id).toBeNull()
    expect((await getRoutine(src))!.folder_id).toBe(f)
  })

  it('ignores the source client and duplicates, and refuses nobody, a missing or an archived client, changing nothing', async () => {
    const a = await createClient({ name: 'Anna' })
    const old = await createClient({ name: 'Stary' })
    await archiveClient(old, true)
    const src = await routineFor(selfId)
    await expect(copyRoutineToClients(src, [])).rejects.toMatchObject({ code: 'no_clients' })
    await expect(copyRoutineToClients(src, [selfId])).rejects.toMatchObject({ code: 'no_clients' })
    expect(await copyRoutineToClients(src, [a, a, selfId])).toHaveLength(1)
    await expect(copyRoutineToClients(src, [a, old])).rejects.toMatchObject({ code: 'no_client' })
    await expect(copyRoutineToClients(src, ['nobody'])).rejects.toMatchObject({ code: 'no_client' })
    await expect(copyRoutineToClients('nope', [a])).rejects.toMatchObject({ code: 'not_found' })
    // the failed attempts left no half-made copies behind
    expect((await listRoutines(a)).routines).toHaveLength(1)
    expect(await db.routines.count()).toBe(2)
  })

  it('a copied routine starts a workout for the new client', async () => {
    const a = await createClient({ name: 'Anna' })
    const [copy] = await copyRoutineToClients(await routineFor(selfId), [a])
    await startWorkout(a, copy)
    expect((await getActiveWorkout())!.exercises[0].sets).toHaveLength(2)
  })
})

describe('client activity and erasing a client', () => {
  it('reports the last workout and the sessions of the last 7 days', async () => {
    const id = await createClient({ name: 'Anna' })
    expect(await getActivity(id)).toEqual({ lastAt: null, last7: 0 })
    await doWorkout(id, 'Tlak na rovnej', [[60, 8]])
    await doWorkout(id, 'Tlak na rovnej', [[60, 8]])
    const old = (await listWorkouts(id))[1].workout
    await updateWorkout(old.id, { title: '', notes: '', started_at: Date.now() - 20 * 86_400_000, duration_ms: 60_000, price_cents: 0 })
    const a = await getActivity(id)
    expect(a.last7).toBe(1)
    expect(Date.now() - a.lastAt!).toBeLessThan(60_000)
    await startWorkout(id) // in progress does not count
    expect((await getActivity(id)).last7).toBe(1)
  })

  it('erases one client with everything that is theirs and nothing of anybody else', async () => {
    const a = await createClient({ name: 'Anna', session_price_cents: 2500 })
    const b = await createClient({ name: 'Boris', session_price_cents: 3000 })
    for (const c of [a, b]) {
      await addPayment(c, { amount_cents: 10000 })
      await doWorkout(c, 'Tlak na rovnej', [[60, 8], [60, 7]])
      await createFolder(c, 'Priecinok')
      await saveRoutine({
        client_id: c,
        folder_id: null,
        name: 'R',
        notes: '',
        exercises: [{ exercise_id: (await exercise('Drep s činkou')).id, rest_seconds: null, notes: '', sets: [{ set_type: 'normal', target_weight_kg: null, target_reps_min: null, target_reps_max: null, target_duration_s: null }] }],
      })
    }
    await db.plans.bulkAdd([{ id: 'pa', client_id: a }, { id: 'pb', client_id: b }] as never)
    await db.plan_items.bulkAdd([{ id: 'ia', plan_id: 'pa' }, { id: 'ib', plan_id: 'pb' }] as never)
    await db.body_measurements.bulkAdd([{ id: 'ma', client_id: a, measured_on: '2026-12-01', type: 'weight', value: 70, created_at: 0 }, { id: 'mb', client_id: b, measured_on: '2026-12-01', type: 'weight', value: 80, created_at: 0 }])
    await setCurrentClient(a)
    const counts = await eraseClient(a)
    expect((await db.plans.toArray()).map((p) => p.id)).toEqual(['pb'])
    expect((await db.plan_items.toArray()).map((p) => p.id)).toEqual(['ib'])
    expect((await db.body_measurements.toArray()).map((p) => p.id)).toEqual(['mb'])
    expect(counts).toEqual({ workouts: 1, sets: 2, routines: 1, payments: 1 })
    expect(await db.clients.get(a)).toBeUndefined()
    for (const t of ['workouts', 'workout_exercises', 'workout_sets', 'routines', 'routine_exercises', 'routine_sets', 'routine_folders', 'payments'] as const) {
      const rows = (await db.table(t).toArray()) as { client_id?: string }[]
      expect(rows.some((r) => r.client_id === a)).toBe(false)
    }
    // Boris is untouched
    expect((await listWorkouts(b))).toHaveLength(1)
    expect((await getCredit(b)).balanceCents).toBe(10000 - 3000)
    expect((await listRoutines(b)).routines).toHaveLength(1)
    expect((await listRoutines(b)).folders).toHaveLength(1)
    expect(await db.workout_sets.count()).toBe(2)
    // and the current client falls back to "me"
    expect((await getCurrentClient()).id).toBe(selfId)
  })

  it('refuses to erase yourself, a missing client, or a client in the middle of a workout', async () => {
    const a = await createClient({ name: 'Anna' })
    await expect(eraseClient(selfId)).rejects.toMatchObject({ code: 'cannot_erase_self' })
    await expect(eraseClient('nobody')).rejects.toMatchObject({ code: 'not_found' })
    await startWorkout(a)
    await expect(eraseClient(a)).rejects.toMatchObject({ code: 'workout_active' })
    expect(await db.clients.get(a)).toBeDefined()
  })

  it('lists archived clients and brings one back', async () => {
    const a = await createClient({ name: 'Anna' })
    await archiveClient(a, true)
    expect((await listArchivedClients()).map((c) => c.name)).toEqual(['Anna'])
    expect((await listClients()).map((c) => c.name)).toEqual(['Ja'])
    await archiveClient(a, false)
    expect(await listArchivedClients()).toEqual([])
  })
})

describe('personal records during a workout', () => {
  async function bench() {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Tlak na rovnej')).id])
    return (await getActiveWorkout())!.exercises[0]
  }
  const tick = async (setId: string, w: number, r: number) => {
    await updateSet(setId, { weight_kg: w, reps: r })
    await setCompleted(setId, true)
  }

  it('marks the ticked set that beats every earlier session, and nothing the first time', async () => {
    const first = await bench()
    await tick(first.sets[0].id, 80, 8)
    expect((await getActiveWorkout())!.exercises[0].prSetId).toBeNull() // nothing to beat yet
    await discardWorkout((await getActiveWorkout())!.workout.id)

    await doWorkout(selfId, 'Tlak na rovnej', [[80, 8]])
    const ae = await bench()
    await tick(ae.sets[0].id, 77.5, 8)
    expect((await getActiveWorkout())!.exercises[0].prSetId).toBeNull() // lighter than last time
    await addSet(ae.we.id)
    const second = (await getActiveWorkout())!.exercises[0].sets[1]
    await tick(second.id, 85, 6)
    expect((await getActiveWorkout())!.exercises[0].prSetId).toBe(second.id)
    await setCompleted(second.id, false) // unticked: no longer a record
    expect((await getActiveWorkout())!.exercises[0].prSetId).toBeNull()
  })

  it('marks only the best set of the workout, the first of equal ones', async () => {
    await doWorkout(selfId, 'Tlak na rovnej', [[80, 8]])
    const ae = await bench()
    await addSet(ae.we.id)
    await addSet(ae.we.id)
    const [a, b, c] = (await getActiveWorkout())!.exercises[0].sets
    await tick(a.id, 85, 8)
    await tick(b.id, 85, 8)
    expect((await getActiveWorkout())!.exercises[0].prSetId).toBe(a.id)
    await tick(c.id, 90, 8)
    expect((await getActiveWorkout())!.exercises[0].prSetId).toBe(c.id)
  })

  it('leaves warm-up sets out', async () => {
    await doWorkout(selfId, 'Tlak na rovnej', [[80, 8]])
    const ae = await bench()
    await updateSet(ae.sets[0].id, { set_type: 'warm_up' })
    await tick(ae.sets[0].id, 100, 8)
    expect((await getActiveWorkout())!.exercises[0].prSetId).toBeNull()
  })
})

describe('a set added on top of last time', () => {
  it('borrows the set before it when ticked empty', async () => {
    await doWorkout(selfId, 'Tlak na rovnej', [[80, 8]])
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Tlak na rovnej')).id])
    await addSet((await getActiveWorkout())!.exercises[0].we.id)
    const [a, b] = (await getActiveWorkout())!.exercises[0].sets
    await updateSet(a.id, { weight_kg: 82.5, reps: 6 })
    await setCompleted(a.id, true)
    expect(await setCompleted(b.id, true)).toEqual({ ok: true })
    expect((await getActiveWorkout())!.exercises[0].sets[1]).toMatchObject({ weight_kg: 82.5, reps: 6, completed: true })
  })

  it('falls back to the last set of last session when nothing is typed yet', async () => {
    await doWorkout(selfId, 'Tlak na rovnej', [[80, 8], [75, 6]])
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Tlak na rovnej')).id])
    await addSet((await getActiveWorkout())!.exercises[0].we.id)
    await addSet((await getActiveWorkout())!.exercises[0].we.id)
    const third = (await getActiveWorkout())!.exercises[0].sets[2]
    expect(await setCompleted(third.id, true)).toEqual({ ok: true })
    expect((await getActiveWorkout())!.exercises[0].sets[2]).toMatchObject({ weight_kg: 75, reps: 6 })
  })
})

describe('taking back a removal', () => {
  it('puts a removed set back in its place, and an exercise with all its sets', async () => {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Kliky')).id, (await exercise('Zhyby nadhmatom')).id])
    await addSet((await getActiveWorkout())!.exercises[0].we.id)
    const before = (await getActiveWorkout())!
    const [s1, s2] = before.exercises[0].sets
    await updateSet(s1.id, { reps: 12 })

    const gone = await removeSet(s1.id)
    expect((await getActiveWorkout())!.exercises[0].sets.map((x) => x.id)).toEqual([s2.id])
    await restoreSet(gone!)
    expect((await getActiveWorkout())!.exercises[0].sets.map((x) => x.id)).toEqual([s1.id, s2.id])
    expect((await getActiveWorkout())!.exercises[0].sets[0].reps).toBe(12)

    const removed = await removeExercise(before.exercises[0].we.id)
    expect((await getActiveWorkout())!.exercises).toHaveLength(1)
    await restoreRemovedExercise(removed!)
    const after = (await getActiveWorkout())!
    expect(after.exercises.map((e) => e.we.id)).toEqual(before.exercises.map((e) => e.we.id))
    expect(after.exercises[0].sets.map((x) => x.id)).toEqual([s1.id, s2.id])
  })

  it('does nothing once the workout is over', async () => {
    const id = await startWorkout(selfId)
    await addExercises(id, [(await exercise('Kliky')).id, (await exercise('Zhyby nadhmatom')).id])
    const view = (await getActiveWorkout())!
    await updateSet(view.exercises[1].sets[0].id, { reps: 5 })
    await setCompleted(view.exercises[1].sets[0].id, true)
    const gone = await removeSet(view.exercises[0].sets[0].id)
    const removed = await removeExercise(view.exercises[0].we.id)
    await finishWorkout(id, { title: 'Test', notes: '', charge: false })
    await restoreSet(gone!)
    await restoreRemovedExercise(removed!)
    expect(await db.workout_exercises.where('workout_id').equals(id).count()).toBe(1)
    expect(await db.workout_sets.where('workout_id').equals(id).count()).toBe(1)
  })
})

describe('editing a finished workout', () => {
  it('changes the numbers of a done set, keeps it complete, and refuses to change an active workout', async () => {
    const sled = await createExercise({ name: 'Sane', muscle_primary: 'Celé telo', equipment: 'Iné', type: 'weight_duration' })
    const id = await startWorkout(selfId)
    await addExercises(id, [sled])
    const set = (await getActiveWorkout())!.exercises[0].sets[0]
    await updateSet(set.id, { duration_s: 45 })
    expect(await setCompleted(set.id, true)).toEqual({ ok: true })
    // still running: not a finished workout
    await expect(updatePastSet(set.id, { weight_kg: 40, reps: null, duration_s: 45 })).rejects.toThrow()
    await finishWorkout(id, { title: 'Sane', notes: '' })
    // add the weight to yesterday's sled
    expect(await updatePastSet(set.id, { weight_kg: 40, reps: null, duration_s: 45 })).toEqual({ ok: true })
    expect((await getWorkoutDetail(id))!.exercises[0].sets[0]).toMatchObject({ weight_kg: 40, duration_s: 45 })
    // reps are not recorded by this exercise: ignored; weight only is fine
    expect(await updatePastSet(set.id, { weight_kg: 60, reps: 8, duration_s: null })).toEqual({ ok: true })
    expect((await getWorkoutDetail(id))!.exercises[0].sets[0]).toMatchObject({ weight_kg: 60, reps: null, duration_s: null })
    // neither: refused, nothing changes
    expect(await updatePastSet(set.id, { weight_kg: null, reps: null, duration_s: null })).toEqual({ ok: false, reason: 'weight_missing' })
    expect((await getWorkoutDetail(id))!.exercises[0].sets[0].weight_kg).toBe(60)
  })
})

describe('weight and time exercises', () => {
  it('scores the heavier set higher, and the longer one between equal weights', () => {
    const f = fieldsOf('weight_duration')
    const sc = (weight_kg: number | null, duration_s: number | null) => setScore({ weight_kg, reps: null, duration_s }, f)
    expect(sc(null, null)).toBeNull()
    expect(sc(60, 10)!).toBeGreaterThan(sc(50, 600)!)
    expect(sc(50, 90)!).toBeGreaterThan(sc(50, 60)!)
    expect(sc(50, null)!).toBeGreaterThan(sc(null, 120)!)
    expect(sc(null, 120)).toBe(120)
  })

  it('adds a set to a finished workout, at the end, only when it is complete', async () => {
    const sled = await createExercise({ name: 'Sane', muscle_primary: 'Celé telo', equipment: 'Iné', type: 'weight_duration' })
    const id = await startWorkout(selfId)
    await addExercises(id, [sled])
    const view = (await getActiveWorkout())!
    await updateSet(view.exercises[0].sets[0].id, { weight_kg: 40 })
    await setCompleted(view.exercises[0].sets[0].id, true)
    const weId = view.exercises[0].we.id
    await expect(addPastSet(weId, { weight_kg: 50, reps: null, duration_s: 30 })).rejects.toThrow()
    await finishWorkout(id, { title: 'Sane', notes: '' })
    expect(await addPastSet(weId, { weight_kg: null, reps: null, duration_s: null })).toEqual({ ok: false, reason: 'weight_missing' })
    expect(await addPastSet(weId, { weight_kg: 50, reps: null, duration_s: 30 })).toEqual({ ok: true })
    const d = (await getWorkoutDetail(id))!
    expect(d.setCount).toBe(2)
    expect(d.exercises[0].sets.map((x) => [x.position, x.weight_kg, x.duration_s])).toEqual([[0, 40, null], [1, 50, 30]])
  })
})

describe('adding an exercise to a finished workout', () => {
  it('adds the exercise with its first set at the end, only when the set is complete', async () => {
    const id = await doWorkout(selfId, 'Tlak na rovnej', [[60, 8]])
    const squat = await exercise('Drep s činkou')
    expect(await addPastExercise(id, squat.id, { weight_kg: null, reps: 5, duration_s: null })).toEqual({ ok: false, reason: 'weight_missing' })
    expect((await getWorkoutDetail(id))!.exercises).toHaveLength(1)
    expect(await addPastExercise(id, squat.id, { weight_kg: 100, reps: 5, duration_s: null })).toEqual({ ok: true })
    const d = (await getWorkoutDetail(id))!
    expect(d.exercises.map((x) => x.exercise.name)).toEqual([(await exercise('Tlak na rovnej')).name, squat.name])
    expect(d.exercises[1].sets.map((x) => [x.weight_kg, x.reps])).toEqual([[100, 5]])
    expect(d.setCount).toBe(2)
    // a workout still in progress is not changed this way
    const active = await startWorkout(selfId)
    await expect(addPastExercise(active, squat.id, { weight_kg: 100, reps: 5, duration_s: null })).rejects.toThrow()
  })
})
