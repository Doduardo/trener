import { db } from './db'
import { fieldsOf } from './exercises'
import type { Client, Exercise, WorkoutSet } from './types'

/** The heaviest set of one exercise in one workout. */
export interface TopSet {
  at: number
  kg: number
  /** Most repetitions done with that weight, null when none were written down. */
  reps: number | null
}

export interface ProgressCard {
  exercise: Exercise
  /** Workouts with a weight above zero, oldest first; at least MIN_WORKOUTS of them. */
  points: TopSet[]
  /** The heaviest workout, when it is heavier than both the first and the last one. */
  peak: number | null
  changePct: number
  /** Not done for more than a month before the end of the report. */
  stale: boolean
}

export interface ProgressSection {
  /** The workout's name, for example "Fullbody A". */
  title: string
  volumeKg: number
  medianPct: number
  /** Biggest growth first. */
  cards: ProgressCard[]
}

export interface ProgressReport {
  client: Pick<Client, 'id' | 'name' | 'is_self'>
  /** Start of the first and of the last workout in the period; null when there is none. */
  span: { from: number; to: number } | null
  sessions: number
  volumeKg: number
  /** Only workouts with something to draw. The totals above cover every workout. */
  sections: ProgressSection[]
}

export const MIN_WORKOUTS = 3
const STALE_MS = 30 * 86_400_000

const volume = (sets: WorkoutSet[]) => sets.reduce((sum, s) => sum + (s.weight_kg ?? 0) * (s.reps ?? 0), 0)

function topSet(at: number, sets: WorkoutSet[]): TopSet | null {
  const kg = Math.max(0, ...sets.map((s) => s.weight_kg ?? 0))
  if (kg <= 0) return null
  const reps = Math.max(0, ...sets.filter((s) => s.weight_kg === kg).map((s) => s.reps ?? 0))
  return { at, kg, reps: reps || null }
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

function group<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const item of items) {
    const list = out.get(key(item))
    if (list) list.push(item)
    else out.set(key(item), [item])
  }
  return out
}

/** The printed progress report as plain data. The screen and the PDF both draw this. */
export async function progressReport(clientId: string, from: number, to: number): Promise<ProgressReport> {
  const client = await db.clients.get(clientId)
  if (!client) throw new Error('No such client')
  const workouts = (await db.workouts.where('[client_id+started_at]').between([clientId, from], [clientId, to], true, true).toArray())
    .filter((w) => w.status === 'done')
    .sort((a, b) => a.started_at - b.started_at)
  const sets = (await db.workout_sets.where('workout_id').anyOf(workouts.map((w) => w.id)).toArray()).filter((s) => s.completed && s.set_type !== 'warm_up')
  const byWorkout = group(sets, (s) => s.workout_id)
  const exercises = new Map((await db.exercises.bulkGet([...new Set(sets.map((s) => s.exercise_id))])).flatMap((e) => (e ? [[e.id, e] as const] : [])))
  const end = workouts.at(-1)?.started_at ?? 0

  const sections: ProgressSection[] = []
  for (const [title, list] of group(workouts, (w) => w.title.trim())) {
    const history = new Map<string, TopSet[]>()
    let volumeKg = 0
    for (const w of list) {
      const done = byWorkout.get(w.id) ?? []
      volumeKg += volume(done)
      for (const [exerciseId, own] of group(done, (s) => s.exercise_id)) {
        const top = topSet(w.started_at, own)
        if (top) history.set(exerciseId, [...(history.get(exerciseId) ?? []), top])
      }
    }
    const cards: ProgressCard[] = []
    for (const [exerciseId, points] of history) {
      const exercise = exercises.get(exerciseId)
      if (!exercise || !fieldsOf(exercise.type).weight || points.length < MIN_WORKOUTS) continue
      const first = points[0]
      const last = points[points.length - 1]
      let best = 0
      points.forEach((p, i) => {
        if (p.kg > points[best].kg || (p.kg === points[best].kg && (p.reps ?? 0) > (points[best].reps ?? 0))) best = i
      })
      cards.push({
        exercise,
        points,
        peak: points[best].kg > Math.max(first.kg, last.kg) ? best : null,
        changePct: (last.kg / first.kg - 1) * 100,
        stale: end - last.at > STALE_MS,
      })
    }
    if (cards.length === 0) continue
    cards.sort((a, b) => b.changePct - a.changePct || b.points.length - a.points.length || a.exercise.name.localeCompare(b.exercise.name, 'sk'))
    sections.push({ title, volumeKg, medianPct: median(cards.map((c) => c.changePct)), cards })
  }
  sections.sort((a, b) => a.title.localeCompare(b.title, 'sk', { numeric: true }))

  return {
    client: { id: client.id, name: client.name, is_self: client.is_self },
    span: workouts.length > 0 ? { from: workouts[0].started_at, to: end } : null,
    sessions: workouts.length,
    volumeKg: volume(sets),
    sections,
  }
}

/** Rough weights for the comparison, in kg: a grown male African elephant, an empty Boeing 737-800, a Škoda Octavia. */
export const compareWeight = (kg: number) => ({ elephants: Math.floor(kg / 6000), planes: Math.floor(kg / 41_000), cars: Math.round(kg / 1400) })

/** Six cards fill a page; seven or eight still fit when drawn lower. More go on, six to a page. */
export function cardPages(cards: ProgressCard[]): ProgressCard[][] {
  if (cards.length <= 8) return [cards]
  const pages: ProgressCard[][] = []
  for (let i = 0; i < cards.length; i += 6) pages.push(cards.slice(i, i + 6))
  return pages
}
