import Dexie from 'dexie'
import { chargeFor } from './clients'
import { DEFAULT_REST_SECONDS } from './core'
import { db, newId, now } from './db'
import { fieldsOf } from './exercises'
import type { Fields } from './exercises'
import type { Exercise, Workout, WorkoutExercise, WorkoutSet } from './types'

/** Thrown for problems the screen should explain in words. `code` is stable, `message` is for logs. */
export class WorkoutError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export interface PreviousSet {
  /** set only on a warm-up */
  warm_up?: true
  weight_kg: number | null
  reps: number | null
  duration_s: number | null
}

/** An exercise of the running workout as it is now. Cheap to read: only this workout's own rows. */
export interface ActiveExerciseBase {
  we: WorkoutExercise
  exercise: Exercise
  sets: WorkoutSet[]
}

export interface ActiveExercise extends ActiveExerciseBase {
  previous: PreviousSet[]
  /** The ticked set of this workout that beats everything done before (a personal record), or null. */
  prSetId: string | null
}

export interface ActiveWorkoutBase<E extends ActiveExerciseBase = ActiveExerciseBase> {
  workout: Workout
  exercises: E[]
  /** Other workouts in progress: one device allows only one, but two devices can each start one before they sync. */
  othersActive: Workout[]
}

/** A running workout with no set ticked for this long was most likely forgotten. The server's reminder uses the same time (supabase/0005_workout_reminder.sql). */
export const FORGOTTEN_MS = 90 * 60_000

/** When a set of this workout was last ticked, or null when none is. */
export function lastTick(active: ActiveWorkoutBase): number | null {
  const at = active.exercises.flatMap((e) => e.sets).flatMap((s) => (s.completed && s.completed_at != null ? [s.completed_at] : []))
  return at.length ? Math.max(...at) : null
}

/** Is the workout still running only because nobody ended it? */
export const isForgotten = (active: ActiveWorkoutBase, at = now()) => at - Math.max(active.workout.started_at, lastTick(active) ?? 0) >= FORGOTTEN_MS

/** When a forgotten workout really ended: with its last ticked set, or an hour after the start when nothing was ticked. */
export const forgottenEnd = (active: ActiveWorkoutBase) => lastTick(active) ?? active.workout.started_at + 60 * 60_000

/** The running workout with each exercise's history (last time, best so far). */
export type ActiveWorkout = ActiveWorkoutBase<ActiveExercise> & {
  /** false while the earlier workouts are still being read: no "previous" values or records yet */
  historyLoaded: boolean
}

/** Per exercise: last session's sets and the best score before this workout. Depends only on rows before it started. */
export type ExerciseHistory = Map<string, { previous: PreviousSet[]; best: { count: number; best: number } }>

// ---------- reading ----------

/** The last session's completed sets of one exercise for one client, before a point in time. */
export async function lastValues(clientId: string, exerciseId: string, before: number): Promise<PreviousSet[]> {
  const last = await db.workout_sets
    .where('[client_id+exercise_id+performed_at]')
    .between([clientId, exerciseId, Dexie.minKey], [clientId, exerciseId, before], true, false)
    .reverse()
    .filter((s) => s.completed)
    .first()
  if (!last) return []
  const sets = await db.workout_sets
    .where('workout_id')
    .equals(last.workout_id)
    .filter((s) => s.exercise_id === exerciseId && s.completed)
    .toArray()
  return sets.sort((a, b) => a.position - b.position).map((s) => ({ weight_kg: s.weight_kg, reps: s.reps, duration_s: s.duration_s, ...(s.set_type === 'warm_up' ? { warm_up: true as const } : {}) }))
}

/**
 * One number that says how good a set is, so two sets of the same exercise can be compared: the estimated one-rep
 * max for weight and reps, the reps alone without a weight, the seconds for a timed exercise, the weight first and
 * then the seconds for an exercise with both. null when the set has
 * nothing to compare yet.
 */
export function setScore(s: Pick<WorkoutSet, 'weight_kg' | 'reps' | 'duration_s'>, f: Fields): number | null {
  if (f.duration && f.weight) {
    // weight and time (a sled): the heavier set is better, the longer one wins between equal weights
    const kg = s.weight_kg != null && s.weight_kg > 0 ? s.weight_kg : 0
    const sec = s.duration_s != null && s.duration_s > 0 ? Math.min(s.duration_s, 99_999) : 0
    return kg > 0 || sec > 0 ? kg * 100_000 + sec : null
  }
  if (f.duration) return s.duration_s != null && s.duration_s > 0 ? s.duration_s : null
  if (s.reps == null || s.reps <= 0) return null
  if (f.weight && s.weight_kg != null && s.weight_kg > 0) return s.reps === 1 ? s.weight_kg : s.weight_kg * (1 + s.reps / 30)
  return s.reps
}

/** How many working sets of this exercise this client did before a point in time, and the best of them. */
async function bestBefore(clientId: string, exerciseId: string, before: number, f: Fields): Promise<{ count: number; best: number }> {
  const sets = await db.workout_sets
    .where('[client_id+exercise_id+performed_at]')
    .between([clientId, exerciseId, Dexie.minKey], [clientId, exerciseId, before], true, false)
    .filter((s) => s.completed && s.set_type !== 'warm_up')
    .toArray()
  let best = 0
  for (const s of sets) best = Math.max(best, setScore(s, f) ?? 0)
  return { count: sets.length, best }
}

/**
 * The set of this workout that is a personal record: the best ticked set, if it beats every earlier session. The
 * first time an exercise is done nothing is a record yet. One set per exercise, the first of equal ones.
 */
export function prSetOf(sets: WorkoutSet[], history: { count: number; best: number }, f: Fields): string | null {
  if (history.count === 0) return null
  let top = history.best
  let id: string | null = null
  for (const s of sets) {
    if (!s.completed || s.set_type === 'warm_up') continue
    const score = setScore(s, f)
    if (score != null && score > top) {
      top = score
      id = s.id
    }
  }
  return id
}

/**
 * The same set of last session: the first working set goes with the first working set, a warm-up with a warm-up, so
 * a warm-up left out last time does not move the weights by one row.
 */
export function previousOf(sets: WorkoutSet[], index: number, previous: PreviousSet[]): PreviousSet | undefined {
  const warm = sets[index]?.set_type === 'warm_up'
  const nth = sets.slice(0, index).filter((s) => (s.set_type === 'warm_up') === warm).length
  return previous.filter((p) => (p.warm_up === true) === warm)[nth]
}

/**
 * What an empty set can borrow: the same set of last session; failing that (a set added on top of last time's) the
 * set before it in this workout, or the last working set of last session. A warm-up borrows only from a warm-up.
 */
export function suggestionFor(sets: WorkoutSet[], index: number, previous: PreviousSet[]): PreviousSet | undefined {
  const same = previousOf(sets, index, previous)
  if (same || sets[index]?.set_type === 'warm_up') return same
  for (let i = index - 1; i >= 0; i--) {
    const s = sets[i]
    if (s.set_type !== 'warm_up' && (s.weight_kg != null || s.reps != null || s.duration_s != null)) return { weight_kg: s.weight_kg, reps: s.reps, duration_s: s.duration_s }
  }
  return previous.findLast((p) => !p.warm_up)
}

/**
 * The running workout, without history. What the screens read on every change, so it reads nothing but this workout's
 * own rows: a keystroke in a set must not scan the client's whole past.
 */
export async function getActiveWorkoutBase(): Promise<ActiveWorkoutBase | null> {
  // the one started last is shown; the others come up one by one as each is finished or thrown away
  const all = (await db.workouts.where('status').equals('active').toArray()).sort((a, b) => b.started_at - a.started_at || (a.id < b.id ? -1 : 1))
  const workout = all[0]
  if (!workout) return null
  const wes = await db.workout_exercises
    .where('[workout_id+position]')
    .between([workout.id, Dexie.minKey], [workout.id, Dexie.maxKey])
    .toArray()
  const sets = await db.workout_sets.where('workout_id').equals(workout.id).toArray()
  const exercises = await db.exercises.bulkGet(wes.map((w) => w.exercise_id))
  const out: ActiveExerciseBase[] = []
  for (let i = 0; i < wes.length; i++) {
    const exercise = exercises[i]
    if (!exercise) continue
    out.push({ we: wes[i], exercise, sets: sets.filter((s) => s.workout_exercise_id === wes[i].id).sort((a, b) => a.position - b.position) })
  }
  return { workout, exercises: out, othersActive: all.slice(1) }
}

/**
 * Last time's sets and the best so far, for these exercises of a client, from before `before`. In its own live query it
 * runs again only when that past changes, not on every change to the running workout (whose sets are not before it).
 */
export async function getExerciseHistory(clientId: string, before: number, exercises: Exercise[]): Promise<ExerciseHistory> {
  const out: ExerciseHistory = new Map()
  for (const e of exercises) {
    if (out.has(e.id)) continue
    out.set(e.id, { previous: await lastValues(clientId, e.id, before), best: await bestBefore(clientId, e.id, before, fieldsOf(e.type)) })
  }
  return out
}

/** Put the history next to each exercise of the running workout. An exercise whose history is not read yet gets none. */
export function withHistory(base: ActiveWorkoutBase, history: ExerciseHistory | undefined): ActiveWorkout {
  return {
    ...base,
    historyLoaded: history !== undefined,
    exercises: base.exercises.map((ae) => {
      const h = history?.get(ae.exercise.id)
      const f = fieldsOf(ae.exercise.type)
      return { ...ae, previous: h?.previous ?? [], prSetId: h ? prSetOf(ae.sets, h.best, f) : null }
    }),
  }
}

export async function getActiveWorkout(): Promise<ActiveWorkout | null> {
  const base = await getActiveWorkoutBase()
  if (!base) return null
  return withHistory(base, await getExerciseHistory(base.workout.client_id, base.workout.started_at, base.exercises.map((e) => e.exercise)))
}

export interface HistoryItem {
  workout: Workout
  exercises: { exercise: Exercise; sets: WorkoutSet[] }[]
  setCount: number
  volumeKg: number
}

export function volumeOf(sets: WorkoutSet[]): number {
  return sets.reduce((sum, s) => (s.completed && s.set_type !== 'warm_up' ? sum + (s.weight_kg ?? 0) * (s.reps ?? 0) : sum), 0)
}

async function toHistoryItem(workout: Workout): Promise<HistoryItem> {
  const wes = await db.workout_exercises
    .where('[workout_id+position]')
    .between([workout.id, Dexie.minKey], [workout.id, Dexie.maxKey])
    .toArray()
  const sets = await db.workout_sets.where('workout_id').equals(workout.id).toArray()
  const exercises = await db.exercises.bulkGet(wes.map((w) => w.exercise_id))
  const rows = wes.flatMap((we, i) =>
    exercises[i]
      ? [
          {
            exercise: exercises[i],
            sets: sets.filter((s) => s.workout_exercise_id === we.id && s.completed).sort((a, b) => a.position - b.position),
          },
        ]
      : [],
  )
  return { workout, exercises: rows, setCount: sets.filter((s) => s.completed).length, volumeKg: volumeOf(sets) }
}

export async function listWorkouts(clientId: string, limit = 50): Promise<HistoryItem[]> {
  const workouts = await db.workouts
    .where('[client_id+started_at]')
    .between([clientId, Dexie.minKey], [clientId, Dexie.maxKey])
    .reverse()
    .filter((w) => w.status === 'done')
    .limit(limit)
    .toArray()
  const items: HistoryItem[] = []
  for (const workout of workouts) items.push(await toHistoryItem(workout))
  return items
}

/** Finished workouts of every client, newest first, or of all but one. For the coach's overall history. */
export function listAllWorkouts(limit = 50, except?: string): Promise<HistoryItem[]> {
  return db.transaction('r', [db.workouts, db.workout_exercises, db.workout_sets, db.exercises], async () => {
    const workouts = await db.workouts
      .orderBy('started_at')
      .reverse()
      .filter((w) => w.status === 'done' && w.client_id !== except)
      .limit(limit)
      .toArray()
    const items: HistoryItem[] = []
    for (const workout of workouts) items.push(await toHistoryItem(workout))
    return items
  })
}

/** The local month a moment falls in, as a key: "2026-12". */
export function monthKey(ms: number): string {
  const d = new Date(ms)
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
}

/** How many finished workouts each month has, for one client or everyone: a list that loads page by page can't count them itself. */
export async function countByMonth(clientId?: string): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  await (clientId ? db.workouts.where('client_id').equals(clientId) : db.workouts.toCollection()).each((w) => {
    if (w.status !== 'done') return
    const key = monthKey(w.started_at)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  })
  return counts
}

// ---------- writing ----------

/**
 * Start the workout in progress for a client, empty or from one of their routines.
 * From a routine the exercises, set types, goals and rest times are copied, so editing
 * the routine later never changes a workout that has already started.
 */
export async function startWorkout(clientId: string, routineId: string | null = null): Promise<string> {
  return db.transaction(
    'rw',
    [db.workouts, db.workout_exercises, db.workout_sets, db.exercises, db.routines, db.routine_exercises, db.routine_sets],
    async () => {
      if (await db.workouts.where('status').equals('active').first())
        throw new WorkoutError('already_active', 'A workout is already in progress')
      const routine = routineId ? await db.routines.get(routineId) : null
      if (routineId && (!routine || routine.client_id !== clientId)) throw new WorkoutError('routine_not_found', 'No such routine for this client')
      const t = now()
      const workout: Workout = {
        id: newId(),
        client_id: clientId,
        routine_id: routine?.id ?? null,
        title: '',
        notes: '',
        status: 'active',
        price_cents: 0,
        started_at: t,
        ended_at: null,
        rest_ends_at: null,
        created_at: t,
        updated_at: t,
      }
      await db.workouts.add(workout)
      if (!routine) return workout.id

      const rows = (await db.routine_exercises.where('routine_id').equals(routine.id).toArray()).sort((a, b) => a.position - b.position)
      const known = new Set((await db.exercises.bulkGet(rows.map((r) => r.exercise_id))).flatMap((e) => (e ? [e.id] : [])))
      let position = 0
      for (const row of rows) {
        if (!known.has(row.exercise_id)) continue
        const we: WorkoutExercise = {
          id: newId(),
          workout_id: workout.id,
          exercise_id: row.exercise_id,
          position: position++,
          superset_group: row.superset_group,
          rest_seconds: row.rest_seconds,
          notes: row.notes,
        }
        await db.workout_exercises.add(we)
        const goals = (await db.routine_sets.where('routine_exercise_id').equals(row.id).toArray()).sort((a, b) => a.position - b.position)
        for (let i = 0; i < Math.max(goals.length, 1); i++) {
          const g = goals[i]
          await db.workout_sets.add({
            ...blankSet(we, workout, i),
            set_type: g?.set_type ?? 'normal',
            target_weight_kg: g?.target_weight_kg ?? null,
            target_reps_min: g?.target_reps_min ?? null,
            target_reps_max: g?.target_reps_max ?? null,
            target_duration_s: g?.target_duration_s ?? null,
          })
        }
      }
      return workout.id
    },
  )
}

/**
 * Write down a workout of a routine that already happened: a finished workout at that time, every set done as
 * the routine planned it, charged to the client like any other finished workout. Does not touch a workout in progress.
 */
export async function logPastWorkout(clientId: string, routineId: string, startedAt: number, durationMs = 60 * 60_000): Promise<string> {
  if (!Number.isFinite(startedAt) || startedAt > now() + 60_000) throw new WorkoutError('in_future', 'A workout cannot start in the future')
  return db.transaction(
    'rw',
    [db.workouts, db.workout_exercises, db.workout_sets, db.exercises, db.routines, db.routine_exercises, db.routine_sets, db.clients],
    async () => {
      const routine = await db.routines.get(routineId)
      if (!routine || routine.client_id !== clientId) throw new WorkoutError('routine_not_found', 'No such routine for this client')
      const t = now()
      const workout: Workout = {
        id: newId(),
        client_id: clientId,
        routine_id: routine.id,
        title: routine.name,
        notes: '',
        status: 'done',
        price_cents: await priceOf(clientId),
        started_at: startedAt,
        ended_at: startedAt + durationMs,
        rest_ends_at: null,
        created_at: t,
        updated_at: t,
      }
      const rows = (await db.routine_exercises.where('routine_id').equals(routine.id).toArray()).sort((a, b) => a.position - b.position)
      const known = new Set((await db.exercises.bulkGet(rows.map((r) => r.exercise_id))).flatMap((e) => (e ? [e.id] : [])))
      const exercises: WorkoutExercise[] = []
      const sets: WorkoutSet[] = []
      for (const row of rows) {
        if (!known.has(row.exercise_id)) continue
        const we: WorkoutExercise = {
          id: newId(),
          workout_id: workout.id,
          exercise_id: row.exercise_id,
          position: exercises.length,
          superset_group: row.superset_group,
          rest_seconds: row.rest_seconds,
          notes: row.notes,
        }
        exercises.push(we)
        const goals = (await db.routine_sets.where('routine_exercise_id').equals(row.id).toArray()).sort((a, b) => a.position - b.position)
        for (let i = 0; i < Math.max(goals.length, 1); i++) {
          const g = goals[i]
          sets.push({
            ...blankSet(we, workout, i),
            set_type: g?.set_type ?? 'normal',
            weight_kg: g?.target_weight_kg ?? null,
            reps: g?.target_reps_min ?? g?.target_reps_max ?? null,
            duration_s: g?.target_duration_s ?? null,
            completed: true,
            completed_at: startedAt,
            target_weight_kg: g?.target_weight_kg ?? null,
            target_reps_min: g?.target_reps_min ?? null,
            target_reps_max: g?.target_reps_max ?? null,
            target_duration_s: g?.target_duration_s ?? null,
          })
        }
      }
      if (sets.length === 0) throw new WorkoutError('nothing_done', 'The routine has no exercises')
      await db.workouts.add(workout)
      await db.workout_exercises.bulkAdd(exercises)
      await db.workout_sets.bulkAdd(sets)
      return workout.id
    },
  )
}

/**
 * Start a new workout that repeats a finished one: the same exercises in the same order, and the sets of last
 * time as this time's goals. For the client who trained that workout. Nothing of the old workout is changed.
 */
export async function startFromWorkout(workoutId: string): Promise<string> {
  return db.transaction('rw', [db.workouts, db.workout_exercises, db.workout_sets, db.exercises], async () => {
    if (await db.workouts.where('status').equals('active').first()) throw new WorkoutError('already_active', 'A workout is already in progress')
    const source = await db.workouts.get(workoutId)
    if (!source || source.status !== 'done') throw new WorkoutError('workout_not_found', 'No such finished workout')
    const t = now()
    const workout: Workout = {
      id: newId(),
      client_id: source.client_id,
      routine_id: source.routine_id,
      title: '',
      notes: '',
      status: 'active',
      price_cents: 0,
      started_at: t,
      ended_at: null,
      rest_ends_at: null,
      created_at: t,
      updated_at: t,
    }
    await db.workouts.add(workout)
    const rows = (await db.workout_exercises.where('workout_id').equals(source.id).toArray()).sort((a, b) => a.position - b.position)
    const known = new Set((await db.exercises.bulkGet(rows.map((r) => r.exercise_id))).flatMap((e) => (e ? [e.id] : [])))
    let position = 0
    for (const row of rows) {
      if (!known.has(row.exercise_id)) continue
      const done = (await db.workout_sets.where('workout_exercise_id').equals(row.id).toArray()).filter((x) => x.completed).sort((a, b) => a.position - b.position)
      if (done.length === 0) continue
      const we: WorkoutExercise = {
        id: newId(),
        workout_id: workout.id,
        exercise_id: row.exercise_id,
        position: position++,
        superset_group: row.superset_group,
        rest_seconds: row.rest_seconds,
        notes: '',
      }
      await db.workout_exercises.add(we)
      for (let i = 0; i < done.length; i++) {
        const g = done[i]
        await db.workout_sets.add({
          ...blankSet(we, workout, i),
          set_type: g.set_type,
          target_weight_kg: g.weight_kg,
          target_reps_min: g.reps,
          target_reps_max: g.reps,
          target_duration_s: g.duration_s,
        })
      }
    }
    return workout.id
  })
}

function blankSet(we: WorkoutExercise, workout: Workout, position: number): WorkoutSet {
  return {
    id: newId(),
    workout_exercise_id: we.id,
    workout_id: workout.id,
    client_id: workout.client_id,
    exercise_id: we.exercise_id,
    position,
    set_type: 'normal',
    weight_kg: null,
    reps: null,
    duration_s: null,
    distance_m: null,
    rpe: null,
    completed: false,
    completed_at: null,
    performed_at: workout.started_at,
  }
}

async function activeOrThrow(workoutId: string): Promise<Workout> {
  const w = await db.workouts.get(workoutId)
  if (!w || w.status !== 'active') throw new WorkoutError('not_active', 'This workout is not in progress')
  return w
}

/** Add exercises at the end, each with one empty set. */
export async function addExercises(workoutId: string, exerciseIds: string[]): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, db.workout_sets, async () => {
    const workout = await activeOrThrow(workoutId)
    const existing = await db.workout_exercises.where('workout_id').equals(workoutId).toArray()
    let position = existing.reduce((m, e) => Math.max(m, e.position + 1), 0)
    for (const exercise_id of exerciseIds) {
      const we: WorkoutExercise = {
        id: newId(),
        workout_id: workoutId,
        exercise_id,
        position: position++,
        superset_group: null,
        rest_seconds: null,
        notes: '',
      }
      await db.workout_exercises.add(we)
      await db.workout_sets.add(blankSet(we, workout, 0))
    }
    await db.workouts.update(workoutId, { updated_at: now() })
  })
}

/**
 * Starts (or resumes) the stopwatch of a timed set (a plank). It carries on from the time the set already has, as if it
 * had been started that long ago, so pause and play add up. Counted from a start time, so it stays right when the phone sleeps.
 */
export async function startSetTimer(setId: string): Promise<void> {
  const s = await db.workout_sets.get(setId)
  if (!s || s.timer_started_at != null) return
  await db.workout_sets.update(setId, { timer_started_at: now() - (s.duration_s ?? 0) * 1000, completed: false, completed_at: null })
}

/** Pauses the stopwatch and puts the elapsed seconds into the set. */
export async function stopSetTimer(setId: string): Promise<void> {
  const s = await db.workout_sets.get(setId)
  if (!s || s.timer_started_at == null) return
  const seconds = Math.round((now() - s.timer_started_at) / 1000)
  await db.workout_sets.update(setId, { timer_started_at: null, ...(seconds >= 1 ? { duration_s: seconds } : {}) })
}

/** The rest after sets of this exercise in this workout: seconds, 0 for no rest timer, null for the usual one from settings. */
export async function setExerciseRest(workoutExerciseId: string, seconds: number | null): Promise<void> {
  await db.workout_exercises.update(workoutExerciseId, { rest_seconds: seconds })
}

/** Moves an exercise one place up (-1) or down (1) in the running workout. */
export async function moveExercise(workoutExerciseId: string, delta: -1 | 1): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, async () => {
    const we = await db.workout_exercises.get(workoutExerciseId)
    if (!we) return
    const all = (await db.workout_exercises.where('workout_id').equals(we.workout_id).toArray()).sort((a, b) => a.position - b.position)
    const i = all.findIndex((x) => x.id === we.id)
    const other = all[i + delta]
    if (i < 0 || !other) return
    await db.workout_exercises.update(we.id, { position: other.position })
    await db.workout_exercises.update(other.id, { position: we.position })
    await db.workouts.update(we.workout_id, { updated_at: now() })
  })
}

/** Moves an exercise to the place `index` (0-based) in the running workout; the ones between shift by one. */
export async function moveExerciseTo(workoutExerciseId: string, index: number): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, async () => {
    const we = await db.workout_exercises.get(workoutExerciseId)
    if (!we) return
    const all = (await db.workout_exercises.where('workout_id').equals(we.workout_id).toArray()).sort((a, b) => a.position - b.position)
    const from = all.findIndex((x) => x.id === we.id)
    const to = Math.max(0, Math.min(all.length - 1, index))
    if (from < 0 || from === to) return
    const slots = all.map((x) => x.position)
    const [moved] = all.splice(from, 1)
    all.splice(to, 0, moved)
    // the same positions as before, handed out in the new order: only the ones that moved are written
    for (let i = 0; i < all.length; i++) if (all[i].position !== slots[i]) await db.workout_exercises.update(all[i].id, { position: slots[i] })
    await db.workouts.update(we.workout_id, { updated_at: now() })
  })
}

/**
 * Swaps the exercise for another one and keeps the number of sets. What was typed and ticked belongs to the old
 * exercise, so the sets start empty again.
 */
export async function replaceExercise(workoutExerciseId: string, exerciseId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, db.workout_sets, async () => {
    const we = await db.workout_exercises.get(workoutExerciseId)
    if (!we || we.exercise_id === exerciseId) return
    await activeOrThrow(we.workout_id)
    await db.workout_exercises.update(we.id, { exercise_id: exerciseId })
    const sets = await db.workout_sets.where('workout_exercise_id').equals(we.id).toArray()
    for (const s of sets) {
      await db.workout_sets.put({
        id: s.id, workout_exercise_id: s.workout_exercise_id, workout_id: s.workout_id, client_id: s.client_id,
        exercise_id: exerciseId, position: s.position, set_type: s.set_type,
        weight_kg: null, reps: null, duration_s: null, distance_m: null, rpe: null,
        completed: false, completed_at: null, performed_at: s.performed_at,
      })
    }
    await db.workouts.update(we.workout_id, { updated_at: now() })
  })
}

/** Puts two exercises into one superset (joins the other one's group if it has one). */
export async function addToSuperset(workoutExerciseId: string, otherId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, async () => {
    const we = await db.workout_exercises.get(workoutExerciseId)
    const other = await db.workout_exercises.get(otherId)
    if (!we || !other || we.workout_id !== other.workout_id) return
    const all = await db.workout_exercises.where('workout_id').equals(we.workout_id).toArray()
    const group = other.superset_group ?? all.reduce((m, e) => Math.max(m, e.superset_group ?? 0), 0) + 1
    await db.workout_exercises.update(other.id, { superset_group: group })
    await db.workout_exercises.update(we.id, { superset_group: group })
  })
}

/** Takes an exercise out of its superset; a group of one is no group. */
export async function leaveSuperset(workoutExerciseId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, async () => {
    const we = await db.workout_exercises.get(workoutExerciseId)
    if (!we || we.superset_group == null) return
    const group = we.superset_group
    await db.workout_exercises.update(we.id, { superset_group: null })
    const left = (await db.workout_exercises.where('workout_id').equals(we.workout_id).toArray()).filter((e) => e.superset_group === group)
    if (left.length === 1) await db.workout_exercises.update(left[0]!.id, { superset_group: null })
  })
}

export async function addSet(workoutExerciseId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, db.workout_sets, async () => {
    const we = await db.workout_exercises.get(workoutExerciseId)
    if (!we) return
    const workout = await activeOrThrow(we.workout_id)
    const sets = await db.workout_sets.where('workout_exercise_id').equals(we.id).toArray()
    const position = sets.reduce((m, s) => Math.max(m, s.position + 1), 0)
    await db.workout_sets.add(blankSet(we, workout, position))
  })
}

export async function updateSet(
  setId: string,
  patch: Partial<Pick<WorkoutSet, 'weight_kg' | 'reps' | 'duration_s' | 'rpe' | 'set_type'>>,
): Promise<void> {
  await db.workout_sets.update(setId, patch)
}

/** A note about the exercise in this workout, for example a cue or a setting of the machine. */
export async function updateExerciseNote(workoutExerciseId: string, text: string): Promise<void> {
  await db.workout_exercises.update(workoutExerciseId, { notes: text })
}

/** Deletes a set and hands it back, so the screen can offer to put it back. */
export async function removeSet(setId: string): Promise<WorkoutSet | undefined> {
  const set = await db.workout_sets.get(setId)
  await db.workout_sets.delete(setId)
  return set
}

/** Puts back a set that was just removed, in its place. Does nothing once the workout is over. */
export async function restoreSet(set: WorkoutSet): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, db.workout_sets, async () => {
    const workout = await db.workouts.get(set.workout_id)
    if (workout?.status !== 'active' || !(await db.workout_exercises.get(set.workout_exercise_id))) return
    await db.workout_sets.put(set)
  })
}

export interface RemovedExercise {
  we: WorkoutExercise
  sets: WorkoutSet[]
}

/** Deletes an exercise with its sets and hands them back, so the screen can offer to put them back. */
export async function removeExercise(workoutExerciseId: string): Promise<RemovedExercise | undefined> {
  return db.transaction('rw', db.workout_exercises, db.workout_sets, async () => {
    const we = await db.workout_exercises.get(workoutExerciseId)
    const sets = await db.workout_sets.where('workout_exercise_id').equals(workoutExerciseId).toArray()
    await db.workout_sets.where('workout_exercise_id').equals(workoutExerciseId).delete()
    await db.workout_exercises.delete(workoutExerciseId)
    return we ? { we, sets } : undefined
  })
}

/** Puts back an exercise that was just removed, with its sets, in its place. Does nothing once the workout is over. */
export async function restoreExercise(removed: RemovedExercise): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, db.workout_sets, async () => {
    const workout = await db.workouts.get(removed.we.workout_id)
    if (workout?.status !== 'active') return
    await db.workout_exercises.put(removed.we)
    await db.workout_sets.bulkPut(removed.sets)
  })
}

/** What a set of this exercise still lacks to count, or null when it is complete. */
export function missingValue(f: Fields, v: { weight_kg: number | null; reps: number | null; duration_s: number | null }): 'weight_missing' | 'reps_missing' | 'duration_missing' | null {
  // An exercise with weight and time (a sled) takes a set with only the weight, or only the time
  const both = f.weight && f.duration
  const noTime = v.duration_s == null || v.duration_s <= 0
  if (f.weight && v.weight_kg == null && !(both && !noTime)) return 'weight_missing'
  if (f.reps && (v.reps == null || v.reps <= 0)) return 'reps_missing'
  if (f.duration && noTime && !(both && v.weight_kg != null)) return 'duration_missing'
  return null
}

export type CompleteResult = { ok: true } | { ok: false; reason: 'weight_missing' | 'reps_missing' | 'duration_missing' }

/**
 * Tick or untick a set. Ticking an empty set copies the previous session's
 * values (or the set before it, for a set added on top), then checks that the set is complete enough to count, and starts the
 * rest timer as an absolute end time.
 */
export async function setCompleted(setId: string, done: boolean): Promise<CompleteResult> {
  return db.transaction('rw', [db.workouts, db.workout_exercises, db.workout_sets, db.exercises, db.settings], async () => {
    let set = await db.workout_sets.get(setId)
    if (!set) return { ok: true }
    if (done && set.timer_started_at != null) {
      // ticking a set that is still on the stopwatch stops it first
      await stopSetTimer(setId)
      set = (await db.workout_sets.get(setId)) ?? set
    }
    if (!done) {
      await db.workout_sets.update(setId, { completed: false, completed_at: null })
      return { ok: true }
    }
    const we = await db.workout_exercises.get(set.workout_exercise_id)
    const workout = we && (await activeOrThrow(we.workout_id))
    const exercise = we && (await db.exercises.get(we.exercise_id))
    if (!we || !workout || !exercise) return { ok: true }

    const siblings = (await db.workout_sets.where('workout_exercise_id').equals(we.id).toArray()).sort(
      (a, b) => a.position - b.position,
    )
    const previous = suggestionFor(siblings, siblings.findIndex((s) => s.id === set.id), await lastValues(workout.client_id, exercise.id, workout.started_at))
    const f = fieldsOf(exercise.type)
    // An empty field takes last time's value first, then the routine's goal (the lower end of a rep range). The screen shows the same as a hint
    const weight = f.weight ? (set.weight_kg ?? previous?.weight_kg ?? set.target_weight_kg ?? null) : null
    const reps = f.reps ? (set.reps ?? previous?.reps ?? set.target_reps_min ?? null) : null
    const duration = f.duration ? (set.duration_s ?? previous?.duration_s ?? set.target_duration_s ?? null) : null

    const missing = missingValue(f, { weight_kg: weight, reps, duration_s: duration })
    if (missing) return { ok: false, reason: missing }

    const t = now()
    await db.workout_sets.update(setId, { weight_kg: weight, reps, duration_s: duration, completed: true, completed_at: t })
    // In a superset the rest comes after the round: only once no other exercise of the group still has a set of this round to do
    if (we.superset_group != null && !(await roundDone(we, siblings.findIndex((s) => s.id === set.id)))) {
      await db.workouts.update(workout.id, { rest_ends_at: null, updated_at: t })
      return { ok: true }
    }
    const rest = we.rest_seconds ?? Number((await db.settings.get('default_rest_seconds'))?.value ?? DEFAULT_REST_SECONDS)
    // 0 means this exercise has no rest timer
    await db.workouts.update(workout.id, { rest_ends_at: rest > 0 ? t + rest * 1000 : null, updated_at: t })
    return { ok: true }
  })
}

/** Whether every other exercise of this one's superset has done its sets up to the given round (0-based; a missing set counts as done). */
async function roundDone(we: WorkoutExercise, round: number): Promise<boolean> {
  const group = (await db.workout_exercises.where('workout_id').equals(we.workout_id).toArray()).filter(
    (e) => e.id !== we.id && e.superset_group === we.superset_group,
  )
  for (const other of group) {
    const sets = (await db.workout_sets.where('workout_exercise_id').equals(other.id).toArray()).sort((a, b) => a.position - b.position)
    if (sets.slice(0, round + 1).some((s) => !s.completed)) return false
  }
  return true
}

/** The unticked sets of a running workout whose own typed numbers are enough to count (placeholders do not count). Same rule as tickFilledSets. */
export function filledUnticked(active: ActiveWorkoutBase): WorkoutSet[] {
  return active.exercises.flatMap(({ exercise, sets }) => sets.filter((s) => !s.completed && s.timer_started_at == null && missingValue(fieldsOf(exercise.type), s) == null))
}

/** Tick, in one go, the sets that were filled in but not ticked (on the finish screen). No rest timer starts. Returns how many. */
export async function tickFilledSets(workoutId: string): Promise<number> {
  return db.transaction('rw', [db.workouts, db.workout_exercises, db.workout_sets, db.exercises], async () => {
    await activeOrThrow(workoutId)
    const t = now()
    let n = 0
    for (const we of await db.workout_exercises.where('workout_id').equals(workoutId).toArray()) {
      const exercise = await db.exercises.get(we.exercise_id)
      if (!exercise) continue
      const f = fieldsOf(exercise.type)
      for (const s of await db.workout_sets.where('workout_exercise_id').equals(we.id).toArray()) {
        // a set still on the stopwatch is not done yet
        if (s.completed || s.timer_started_at != null || missingValue(f, s) != null) continue
        await db.workout_sets.update(s.id, { completed: true, completed_at: t })
        n++
      }
    }
    if (n > 0) await db.workouts.update(workoutId, { updated_at: t })
    return n
  })
}

/** Move the rest timer's end by some seconds. Reaching the past clears it. */
export async function adjustRest(workoutId: string, deltaSeconds: number): Promise<void> {
  const w = await db.workouts.get(workoutId)
  if (!w || w.rest_ends_at == null) return
  const next = w.rest_ends_at + deltaSeconds * 1000
  await db.workouts.update(workoutId, { rest_ends_at: next > now() ? next : null })
}

export async function skipRest(workoutId: string): Promise<void> {
  await db.workouts.update(workoutId, { rest_ends_at: null })
}

export interface FinishSummary {
  exerciseCount: number
  setCount: number
  volumeKg: number
  durationMs: number
  /** What the client is charged for this session, in cents. 0 when free. */
  priceCents: number
}

/** What finishing would keep: only completed sets, and only exercises that still have one. */
async function priceOf(clientId: string): Promise<number> {
  const client = await db.clients.get(clientId)
  return client ? chargeFor(client) : 0
}

export async function previewFinish(workoutId: string): Promise<FinishSummary> {
  const w = await db.workouts.get(workoutId)
  if (!w) throw new WorkoutError('not_found', 'No such workout')
  const sets = (await db.workout_sets.where('workout_id').equals(workoutId).toArray()).filter((s) => s.completed)
  return {
    exerciseCount: new Set(sets.map((s) => s.workout_exercise_id)).size,
    setCount: sets.length,
    volumeKg: volumeOf(sets),
    durationMs: (w.ended_at ?? now()) - w.started_at,
    priceCents: await priceOf(w.client_id),
  }
}

/**
 * The name and notes typed on the finish screen are kept on the running workout as they are typed, so going back
 * to add or remove an exercise and returning does not start them over.
 */
export async function saveWorkoutText(workoutId: string, text: { title?: string; notes?: string }): Promise<void> {
  const w = await db.workouts.get(workoutId)
  if (!w || w.status !== 'active') return
  await db.workouts.update(workoutId, { ...text, updated_at: now() })
}

/** `charge: false` saves the session as free (a trial, a gift) without touching the client's price. */
export async function finishWorkout(
  workoutId: string,
  /** `endedAt`: when it really ended, for a workout nobody stopped in time; now when left out */
  input: { title: string; notes: string; charge?: boolean; endedAt?: number },
): Promise<FinishSummary> {
  return db.transaction('rw', [db.workouts, db.workout_exercises, db.workout_sets, db.clients], async () => {
    const workout = await activeOrThrow(workoutId)
    const sets = await db.workout_sets.where('workout_id').equals(workoutId).toArray()
    const kept = sets.filter((s) => s.completed)
    if (kept.length === 0) throw new WorkoutError('nothing_done', 'No completed sets to save')
    await db.workout_sets.bulkDelete(sets.filter((s) => !s.completed).map((s) => s.id))
    const usedWe = new Set(kept.map((s) => s.workout_exercise_id))
    const wes = await db.workout_exercises.where('workout_id').equals(workoutId).toArray()
    await db.workout_exercises.bulkDelete(wes.filter((e) => !usedWe.has(e.id)).map((e) => e.id))
    const t = now()
    const endedAt = Math.min(t, Math.max(workout.started_at, input.endedAt ?? t))
    const priceCents = input.charge === false ? 0 : await priceOf(workout.client_id)
    await db.workouts.update(workoutId, {
      status: 'done',
      price_cents: priceCents,
      title: input.title.trim(),
      notes: input.notes.trim(),
      ended_at: endedAt,
      rest_ends_at: null,
      updated_at: t,
    })
    return { exerciseCount: usedWe.size, setCount: kept.length, volumeKg: volumeOf(kept), durationMs: endedAt - workout.started_at, priceCents }
  })
}

export async function discardWorkout(workoutId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, db.workout_sets, async () => {
    await db.workout_sets.where('workout_id').equals(workoutId).delete()
    await db.workout_exercises.where('workout_id').equals(workoutId).delete()
    await db.workouts.delete(workoutId)
  })
}

// ---------- finished workouts ----------

export interface WorkoutDetail {
  workout: Workout
  exercises: { we: WorkoutExercise; exercise: Exercise; sets: WorkoutSet[] }[]
  setCount: number
  volumeKg: number
}

/** A finished workout with its completed sets, for the detail screen. null when there is none. */
export async function getWorkoutDetail(id: string): Promise<WorkoutDetail | null> {
  const workout = await db.workouts.get(id)
  if (!workout || workout.status !== 'done') return null
  const wes = (await db.workout_exercises.where('workout_id').equals(id).toArray()).sort((a, b) => a.position - b.position)
  const sets = (await db.workout_sets.where('workout_id').equals(id).toArray()).filter((s) => s.completed)
  const exercises = await db.exercises.bulkGet(wes.map((w) => w.exercise_id))
  const rows = wes.flatMap((we, i) =>
    exercises[i] ? [{ we, exercise: exercises[i], sets: sets.filter((s) => s.workout_exercise_id === we.id).sort((a, b) => a.position - b.position) }] : [],
  )
  return { workout, exercises: rows, setCount: sets.length, volumeKg: volumeOf(sets) }
}

export interface WorkoutEdit {
  title: string
  notes: string
  started_at: number
  duration_ms: number
  /** Euro cents charged to the client for this session. 0 makes it free. */
  price_cents: number
}

/** Change the details of a finished workout. Sets keep following the start time, which "last time" depends on. */
export async function updateWorkout(id: string, edit: WorkoutEdit): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_sets, async () => {
    const w = await db.workouts.get(id)
    if (!w || w.status !== 'done') throw new WorkoutError('not_found', 'No finished workout with this id')
    if (!Number.isFinite(edit.started_at) || edit.started_at > now() + 60_000) throw new WorkoutError('in_future', 'A workout cannot start in the future')
    if (!Number.isFinite(edit.duration_ms) || edit.duration_ms < 60_000) throw new WorkoutError('bad_duration', 'A workout lasts at least a minute')
    if (!Number.isInteger(edit.price_cents) || edit.price_cents < 0) throw new WorkoutError('bad_price', 'The price must be zero or more')
    await db.workouts.update(id, {
      title: edit.title.trim(),
      notes: edit.notes.trim(),
      started_at: edit.started_at,
      ended_at: edit.started_at + edit.duration_ms,
      price_cents: edit.price_cents,
      updated_at: now(),
    })
    await db.workout_sets.where('workout_id').equals(id).modify({ performed_at: edit.started_at })
  })
}

/** Change the numbers of a set in a finished workout. The set must still be complete, as when it was ticked. */
export async function updatePastSet(setId: string, v: { weight_kg: number | null; reps: number | null; duration_s: number | null }): Promise<CompleteResult> {
  return db.transaction('rw', db.workouts, db.workout_exercises, db.workout_sets, db.exercises, async () => {
    const set = await db.workout_sets.get(setId)
    const workout = set && (await db.workouts.get(set.workout_id))
    const exercise = set && (await db.exercises.get(set.exercise_id))
    if (!set || !workout || workout.status !== 'done' || !set.completed || !exercise) throw new WorkoutError('not_found', 'No finished set with this id')
    const f = fieldsOf(exercise.type)
    const next = { weight_kg: f.weight ? v.weight_kg : null, reps: f.reps ? v.reps : null, duration_s: f.duration ? v.duration_s : null }
    const missing = missingValue(f, next)
    if (missing) return { ok: false, reason: missing } as const
    await db.workout_sets.update(setId, next)
    await db.workouts.update(set.workout_id, { updated_at: now() })
    return { ok: true } as const
  })
}

/** Add a set to an exercise of a finished workout, at the end. Like a ticked set, it must be complete. */
export async function addPastSet(workoutExerciseId: string, v: { weight_kg: number | null; reps: number | null; duration_s: number | null }): Promise<CompleteResult> {
  return db.transaction('rw', db.workouts, db.workout_exercises, db.workout_sets, db.exercises, async () => {
    const we = await db.workout_exercises.get(workoutExerciseId)
    const workout = we && (await db.workouts.get(we.workout_id))
    const exercise = we && (await db.exercises.get(we.exercise_id))
    if (!we || !workout || workout.status !== 'done' || !exercise) throw new WorkoutError('not_found', 'No exercise of a finished workout with this id')
    const f = fieldsOf(exercise.type)
    const next = { weight_kg: f.weight ? v.weight_kg : null, reps: f.reps ? v.reps : null, duration_s: f.duration ? v.duration_s : null }
    const missing = missingValue(f, next)
    if (missing) return { ok: false, reason: missing } as const
    const sets = await db.workout_sets.where('workout_exercise_id').equals(we.id).toArray()
    const position = sets.reduce((m, s) => Math.max(m, s.position + 1), 0)
    const t = now()
    await db.workout_sets.add({ ...blankSet(we, workout, position), ...next, completed: true, completed_at: Math.min(t, workout.ended_at ?? t) })
    await db.workouts.update(workout.id, { updated_at: t })
    return { ok: true } as const
  })
}

/** Add an exercise to a finished workout, at the end, together with its first set (an exercise without sets would not exist). */
export async function addPastExercise(workoutId: string, exerciseId: string, v: { weight_kg: number | null; reps: number | null; duration_s: number | null }): Promise<CompleteResult> {
  return db.transaction('rw', db.workouts, db.workout_exercises, db.workout_sets, db.exercises, async () => {
    const workout = await db.workouts.get(workoutId)
    const exercise = await db.exercises.get(exerciseId)
    if (!workout || workout.status !== 'done' || !exercise) throw new WorkoutError('not_found', 'No finished workout or exercise with this id')
    const f = fieldsOf(exercise.type)
    const next = { weight_kg: f.weight ? v.weight_kg : null, reps: f.reps ? v.reps : null, duration_s: f.duration ? v.duration_s : null }
    const missing = missingValue(f, next)
    if (missing) return { ok: false, reason: missing } as const
    const existing = await db.workout_exercises.where('workout_id').equals(workoutId).toArray()
    const we: WorkoutExercise = {
      id: newId(),
      workout_id: workoutId,
      exercise_id: exerciseId,
      position: existing.reduce((m, e) => Math.max(m, e.position + 1), 0),
      superset_group: null,
      rest_seconds: null,
      notes: '',
    }
    const t = now()
    await db.workout_exercises.add(we)
    await db.workout_sets.add({ ...blankSet(we, workout, 0), ...next, completed: true, completed_at: Math.min(t, workout.ended_at ?? t) })
    await db.workouts.update(workoutId, { updated_at: t })
    return { ok: true } as const
  })
}

/** Remove a set from a finished workout. The last set cannot go: delete the workout instead. */
export async function removePastSet(setId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, db.workout_sets, async () => {
    const set = await db.workout_sets.get(setId)
    if (!set) return
    const all = await db.workout_sets.where('workout_id').equals(set.workout_id).filter((s) => s.completed).toArray()
    if (all.length <= 1) throw new WorkoutError('last_set', 'A workout needs at least one set')
    await db.workout_sets.delete(setId)
    const left = await db.workout_sets.where('workout_exercise_id').equals(set.workout_exercise_id).count()
    if (left === 0) await db.workout_exercises.delete(set.workout_exercise_id)
    await db.workouts.update(set.workout_id, { updated_at: now() })
  })
}

/** Delete a finished workout for good. Its price goes back to the client's credit because the balance is computed. */
export async function deleteWorkout(id: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.workout_exercises, db.workout_sets, async () => {
    const w = await db.workouts.get(id)
    if (!w || w.status !== 'done') throw new WorkoutError('not_found', 'No finished workout with this id')
    await db.workout_sets.where('workout_id').equals(id).delete()
    await db.workout_exercises.where('workout_id').equals(id).delete()
    await db.workouts.delete(id)
  })
}

/** The running number of every finished workout within its client's workouts: the first is 1. For "#014" in lists. */
export async function workoutNumbers(): Promise<Map<string, number>> {
  const done = await db.workouts.filter((w) => w.status === 'done').toArray()
  done.sort((a, b) => a.started_at - b.started_at)
  const count = new Map<string, number>()
  const out = new Map<string, number>()
  for (const w of done) {
    const n = (count.get(w.client_id) ?? 0) + 1
    count.set(w.client_id, n)
    out.set(w.id, n)
  }
  return out
}
