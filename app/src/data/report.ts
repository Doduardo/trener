import Dexie from 'dexie'
import { db } from './db'
import { fieldsOf } from './exercises'
import type { Client, Exercise, Workout, WorkoutSet } from './types'

/** Where a number in a report comes from is always the completed, non-warm-up sets of finished workouts. */
export interface SessionPoint {
  workoutId: string
  at: number
  sets: number
  topWeightKg: number | null
  topReps: number | null
  bestDurationS: number | null
  volumeKg: number
  e1rmKg: number | null
}

export type Metric = 'weight' | 'reps' | 'duration'

export interface ExerciseProgress {
  exercise: Exercise
  metric: Metric
  /** In range, oldest first. */
  sessions: SessionPoint[]
  /** The headline value of each session: top weight in kg, top reps, or best seconds. */
  values: number[]
  first: number
  last: number
  change: number
  /** null when the first value is zero. */
  changePct: number | null
  bestWeightKg: number | null
  bestE1rmKg: number | null
  bestReps: number | null
  bestDurationS: number | null
  /** Sessions in range that beat every earlier session (also from before the range). The very first session ever is not a record. */
  records: number
}

export interface Bucket {
  start: number
  sessions: number
  volumeKg: number
}

export interface Attendance {
  sessions: number
  totalSets: number
  volumeKg: number
  avgDurationMs: number | null
  /** Longest stretch between two sessions in whole days, null with fewer than two sessions. */
  longestGapDays: number | null
  perWeek: number
  bucket: 'week' | 'month'
  buckets: Bucket[]
}

export interface Report {
  client: Pick<Client, 'id' | 'name' | 'is_self'>
  from: number
  to: number
  generatedAt: number
  /** True when there is no finished workout in the range. */
  empty: boolean
  attendance: Attendance
  exercises: ExerciseProgress[]
}

const DAY = 86_400_000

export const startOfDay = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
export const endOfDay = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime()
}

/** Epley estimate of the best single repetition, for sets of 1 to 12 reps. */
export function estimateOneRepMax(weightKg: number, reps: number): number | null {
  if (!(weightKg > 0) || !Number.isInteger(reps) || reps < 1 || reps > 12) return null
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30)
}

function weekStart(ms: number): number {
  const d = new Date(ms)
  const back = (d.getDay() + 6) % 7 // Monday is the first day
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime()
}
function monthStart(ms: number): number {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
}
function nextBucket(ms: number, bucket: 'week' | 'month'): number {
  const d = new Date(ms)
  return bucket === 'week' ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7).getTime() : new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()
}

export function point(workout: Workout, sets: WorkoutSet[]): SessionPoint {
  let topWeight: number | null = null
  let topReps: number | null = null
  let bestDuration: number | null = null
  let volume = 0
  let e1rm: number | null = null
  for (const s of sets) {
    if (s.weight_kg != null && (topWeight == null || s.weight_kg > topWeight)) topWeight = s.weight_kg
    if (s.reps != null && (topReps == null || s.reps > topReps)) topReps = s.reps
    if (s.duration_s != null && (bestDuration == null || s.duration_s > bestDuration)) bestDuration = s.duration_s
    volume += (s.weight_kg ?? 0) * (s.reps ?? 0)
    const e = s.weight_kg != null && s.reps != null ? estimateOneRepMax(s.weight_kg, s.reps) : null
    if (e != null && (e1rm == null || e > e1rm)) e1rm = e
  }
  return { workoutId: workout.id, at: workout.started_at, sets: sets.length, topWeightKg: topWeight, topReps, bestDurationS: bestDuration, volumeKg: volume, e1rmKg: e1rm }
}

const max = (xs: (number | null)[]): number | null => xs.reduce<number | null>((m, x) => (x != null && (m == null || x > m) ? x : m), null)

/**
 * Everything a client report shows, as plain data. The screen and the printed page both
 * render this, so a number in a PDF is the number on the screen. Nothing is stored.
 */
export async function clientReport(clientId: string, from: number, to: number): Promise<Report> {
  const client = await db.clients.get(clientId)
  if (!client) throw new Error('No such client')
  const workouts = (
    await db.workouts
      .where('[client_id+started_at]')
      .between([clientId, from], [clientId, to], true, true)
      .toArray()
  )
    .filter((w) => w.status === 'done')
    .sort((a, b) => a.started_at - b.started_at)

  // --- attendance and volume
  const sets = await db.workout_sets.where('workout_id').anyOf(workouts.map((w) => w.id)).toArray()
  const counted = sets.filter((s) => s.completed && s.set_type !== 'warm_up')
  // each workout's volume, worked out once instead of searching every set for every workout
  const volumeOf = new Map<string, number>()
  for (const s of counted) volumeOf.set(s.workout_id, (volumeOf.get(s.workout_id) ?? 0) + (s.weight_kg ?? 0) * (s.reps ?? 0))
  const rangeDays = Math.max(1, Math.round((to - from) / DAY))
  const bucket: 'week' | 'month' = rangeDays <= 100 ? 'week' : 'month'
  const buckets: Bucket[] = []
  if (workouts.length > 0) {
    const first = bucket === 'week' ? weekStart(from) : monthStart(from)
    for (let t = first; t <= to && buckets.length < 600; t = nextBucket(t, bucket)) buckets.push({ start: t, sessions: 0, volumeKg: 0 })
    for (const w of workouts) {
      const at = bucket === 'week' ? weekStart(w.started_at) : monthStart(w.started_at)
      const b = buckets.find((x) => x.start === at)
      if (b) {
        b.sessions++
        b.volumeKg += volumeOf.get(w.id) ?? 0
      }
    }
  }
  let longestGap: number | null = null
  for (let i = 1; i < workouts.length; i++) {
    const gap = Math.round((startOfDay(workouts[i].started_at) - startOfDay(workouts[i - 1].started_at)) / DAY)
    if (longestGap == null || gap > longestGap) longestGap = gap
  }
  const durations = workouts.map((w) => (w.ended_at ?? w.started_at) - w.started_at)
  const attendance: Attendance = {
    sessions: workouts.length,
    totalSets: counted.length,
    volumeKg: counted.reduce((n, s) => n + (s.weight_kg ?? 0) * (s.reps ?? 0), 0),
    avgDurationMs: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null,
    longestGapDays: longestGap,
    perWeek: Math.round((workouts.length / (rangeDays / 7)) * 10) / 10,
    bucket,
    buckets,
  }

  // --- progress per exercise
  const exerciseIds = [...new Set(counted.map((s) => s.exercise_id))]
  const exercises: ExerciseProgress[] = []
  for (const id of exerciseIds) {
    const exercise = await db.exercises.get(id)
    if (!exercise) continue
    // History up to the end of the range, so "record" means better than everything before it
    const all = (
      await db.workout_sets
        .where('[client_id+exercise_id+performed_at]')
        .between([clientId, id, Dexie.minKey], [clientId, id, to], true, true)
        .toArray()
    ).filter((s) => s.completed && s.set_type !== 'warm_up')
    const owners = new Map((await db.workouts.bulkGet([...new Set(all.map((s) => s.workout_id))])).flatMap((w) => (w && w.status === 'done' ? [[w.id, w] as const] : [])))
    const byWorkout = new Map<string, WorkoutSet[]>()
    for (const s of all) {
      if (!owners.has(s.workout_id)) continue
      const list = byWorkout.get(s.workout_id)
      if (list) list.push(s)
      else byWorkout.set(s.workout_id, [s])
    }
    const history = [...byWorkout.entries()].map(([wid, ss]) => point(owners.get(wid)!, ss)).sort((a, b) => a.at - b.at)
    const f = fieldsOf(exercise.type)
    const metric: Metric = f.duration && !(f.weight && history.some((p) => (p.topWeightKg ?? 0) > 0)) ? 'duration' : f.weight && history.some((p) => (p.topWeightKg ?? 0) > 0) ? 'weight' : 'reps'
    const value = (p: SessionPoint) => (metric === 'weight' ? (p.topWeightKg ?? 0) : metric === 'reps' ? (p.topReps ?? 0) : (p.bestDurationS ?? 0))

    let best = -Infinity
    let records = 0
    for (const p of history) {
      if (p.at >= from && best !== -Infinity && value(p) > best) records++
      best = Math.max(best, value(p))
    }
    const sessions = history.filter((p) => p.at >= from && p.at <= to)
    if (sessions.length === 0) continue
    const values = sessions.map(value)
    const first = values[0]
    const last = values[values.length - 1]
    exercises.push({
      exercise,
      metric,
      sessions,
      values,
      first,
      last,
      change: last - first,
      changePct: first > 0 ? ((last - first) / first) * 100 : null,
      bestWeightKg: max(sessions.map((p) => p.topWeightKg)),
      bestE1rmKg: max(sessions.map((p) => p.e1rmKg)),
      bestReps: max(sessions.map((p) => p.topReps)),
      bestDurationS: max(sessions.map((p) => p.bestDurationS)),
      records,
    })
  }
  // Most trained first, then by name
  exercises.sort((a, b) => b.sessions.length - a.sessions.length || a.exercise.name.localeCompare(b.exercise.name, 'sk'))

  return {
    client: { id: client.id, name: client.name, is_self: client.is_self },
    from,
    to,
    generatedAt: Date.now(),
    empty: workouts.length === 0,
    attendance,
    exercises,
  }
}

/** When the client's first finished workout started, for a "whole history" range. null when there is none. */
export async function firstWorkoutAt(clientId: string): Promise<number | null> {
  const first = await db.workouts
    .where('[client_id+started_at]')
    .between([clientId, Dexie.minKey], [clientId, Dexie.maxKey])
    .filter((w) => w.status === 'done')
    .first()
  return first?.started_at ?? null
}
