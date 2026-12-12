import Dexie from 'dexie'
import { db } from './db'
import { point, type SessionPoint } from './report'
import type { WorkoutSet } from './types'

export interface DetailSession {
  workoutId: string
  title: string
  at: number
  sets: WorkoutSet[]
  point: SessionPoint
}

export interface DetailRecords {
  bestWeightKg: number | null
  bestE1rmKg: number | null
  bestReps: number | null
  bestDurationS: number | null
  bestVolumeKg: number | null
}

/** Every finished session of one exercise for one client, oldest first. Warm-up sets are left out. */
export async function exerciseSessions(clientId: string, exerciseId: string): Promise<DetailSession[]> {
  const sets = await db.workout_sets
    .where('[client_id+exercise_id+performed_at]')
    .between([clientId, exerciseId, Dexie.minKey], [clientId, exerciseId, Dexie.maxKey])
    .filter((s) => s.completed && s.set_type !== 'warm_up')
    .toArray()
  const byWorkout = new Map<string, WorkoutSet[]>()
  for (const s of sets) byWorkout.set(s.workout_id, [...(byWorkout.get(s.workout_id) ?? []), s])
  const workouts = await db.workouts.bulkGet([...byWorkout.keys()])
  const out: DetailSession[] = []
  for (const w of workouts) {
    if (!w || w.status !== 'done') continue
    const own = (byWorkout.get(w.id) ?? []).sort((a, b) => a.position - b.position)
    out.push({ workoutId: w.id, title: w.title, at: w.started_at, sets: own, point: point(w, own) })
  }
  return out.sort((a, b) => a.at - b.at)
}

export function recordsOf(sessions: DetailSession[]): DetailRecords {
  const best = (f: (p: SessionPoint) => number | null) => sessions.reduce<number | null>((m, s) => {
    const v = f(s.point)
    return v != null && (m == null || v > m) ? v : m
  }, null)
  return {
    bestWeightKg: best((p) => p.topWeightKg),
    bestE1rmKg: best((p) => p.e1rmKg),
    bestReps: best((p) => p.topReps),
    bestDurationS: best((p) => p.bestDurationS),
    bestVolumeKg: best((p) => (p.volumeKg > 0 ? p.volumeKg : null)),
  }
}
