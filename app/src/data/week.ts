import Dexie from 'dexie'
import { db } from './db'
import { getSetting } from './core'
import { dayOfDate } from './plans'
import { volumeOf } from './workouts'

export const DEFAULT_WEEKLY_GOAL = 3
export const MAX_WEEKLY_GOAL = 7

/** How the week of one client goes: workouts against the goal, weeks in a row that met it, and the muscles worked. */
export interface WeekSummary {
  /** finished workouts since Monday */
  done: number
  goal: number
  /** weeks in a row that met the goal, this one included once it does */
  streak: number
  /** sets per main muscle group over the last 7 days (warm-ups left out) */
  muscles: Record<string, number>
}

/** The Monday of the week of a calendar day (see dayOfDate). Day 0, 1.1.1970, was a Thursday. */
export const mondayOf = (day: number) => day - ((day + 3) % 7)

/** Weeks in a row, newest first, that reach the goal. A week still running counts once it does, and never breaks it. */
export function streakOf(perWeek: Map<number, number>, thisMonday: number, goal: number): number {
  let n = (perWeek.get(thisMonday) ?? 0) >= goal ? 1 : 0
  for (let m = thisMonday - 7; (perWeek.get(m) ?? 0) >= goal; m -= 7) n++
  return n
}

export async function weeklyGoal(): Promise<number> {
  const v = Number(await getSetting('weekly_goal'))
  return Number.isInteger(v) && v >= 1 && v <= MAX_WEEKLY_GOAL ? v : DEFAULT_WEEKLY_GOAL
}

export async function weekSummary(clientId: string, now = new Date()): Promise<WeekSummary> {
  const goal = await weeklyGoal()
  const workouts = (
    await db.workouts.where('[client_id+started_at]').between([clientId, Dexie.minKey], [clientId, Dexie.maxKey]).toArray()
  ).filter((w) => w.status === 'done')
  const today = dayOfDate(now)
  const thisMonday = mondayOf(today)
  const perWeek = new Map<number, number>()
  for (const w of workouts) {
    const m = mondayOf(dayOfDate(new Date(w.started_at)))
    perWeek.set(m, (perWeek.get(m) ?? 0) + 1)
  }
  // muscles of the last 7 days, today included
  const since = now.getTime() - 7 * 86_400_000
  const recent = workouts.filter((w) => w.started_at >= since).map((w) => w.id)
  const muscles = await musclesOf(recent)
  return { done: perWeek.get(thisMonday) ?? 0, goal, streak: streakOf(perWeek, thisMonday, goal), muscles }
}

/** Ticked working sets per main muscle group (warm-ups left out) in the given workouts. */
export async function musclesOf(workoutIds: string[]): Promise<Record<string, number>> {
  const muscles: Record<string, number> = {}
  if (workoutIds.length === 0) return muscles
  const sets = (await db.workout_sets.where('workout_id').anyOf(workoutIds).toArray()).filter((s) => s.completed && s.set_type !== 'warm_up')
  const exercises = new Map((await db.exercises.bulkGet([...new Set(sets.map((s) => s.exercise_id))])).flatMap((e) => (e ? [[e.id, e]] : [])))
  for (const s of sets) {
    const m = exercises.get(s.exercise_id)?.muscle_primary
    if (m) muscles[m] = (muscles[m] ?? 0) + 1
  }
  return muscles
}

/** Ticked working sets per muscle group of one client's finished workouts in the last `days` days. */
export async function musclesSince(clientId: string, days: number, now = new Date()): Promise<Record<string, number>> {
  const since = now.getTime() - days * 86_400_000
  const ids = (
    await db.workouts.where('[client_id+started_at]').between([clientId, since], [clientId, Dexie.maxKey]).toArray()
  ).flatMap((w) => (w.status === 'done' ? [w.id] : []))
  return musclesOf(ids)
}

/** Time trained and weight lifted by one client in finished workouts since Monday. Only reads. */
export async function weekTotals(clientId: string, now = new Date()): Promise<{ durationMs: number; volumeKg: number }> {
  const thisMonday = mondayOf(dayOfDate(now))
  // a day of slack for time zones; the calendar day decides
  const since = now.getTime() - 8 * 86_400_000
  const workouts = (
    await db.workouts.where('[client_id+started_at]').between([clientId, since], [clientId, Dexie.maxKey]).toArray()
  ).filter((w) => w.status === 'done' && dayOfDate(new Date(w.started_at)) >= thisMonday)
  const sets = workouts.length ? await db.workout_sets.where('workout_id').anyOf(workouts.map((w) => w.id)).toArray() : []
  return { durationMs: workouts.reduce((n, w) => n + ((w.ended_at ?? w.started_at) - w.started_at), 0), volumeKg: volumeOf(sets) }
}
