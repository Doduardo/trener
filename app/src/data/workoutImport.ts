import { parseCsv } from '../lib/csv'
import { createClient } from './clients'
import { db, newId, now } from './db'
import { routineFromWorkout } from './routines'
import type { Exercise, ExerciseType, SetType, Workout, WorkoutExercise, WorkoutSet } from './types'
import type { MUSCLES } from './seed'
import { t } from '../i18n'

// Import of finished workouts from the CSV that the Hevy app exports.
// It is the user's own data, brought into this app's own layout.

export class ImportError extends Error {
  code: 'not_csv' | 'missing_columns' | 'no_workouts' | 'bad_date' | 'bad_client'
  constructor(code: ImportError['code'], message: string) {
    super(message)
    this.code = code
  }
}

export interface ParsedSet {
  type: SetType
  weight_kg: number | null
  reps: number | null
  duration_s: number | null
  distance_m: number | null
  rpe: number | null
}
export interface ParsedExercise {
  name: string
  superset: number | null
  notes: string
  sets: ParsedSet[]
}
export interface ParsedWorkout {
  title: string
  notes: string
  started_at: number
  ended_at: number
  exercises: ParsedExercise[]
}

const LB_PER_KG = 2.2046226218
const M_PER_MILE = 1609.344

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }

const TIME = String.raw`(\d{1,2}):(\d{2})(?::\d{2})? ?([AaPp][Mm])?`
const US_DATE = new RegExp(String.raw`^([A-Za-z]{3})[a-z]* (\d{1,2}),? (\d{4}),? ` + TIME + '$')
const EU_DATE = new RegExp(String.raw`^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4}),? ` + TIME + '$')

/** "Dec 9, 2026, 4:10 PM" or "9 Dec 2026, 16:10", read as the phone's local time. null when it is neither. */
export function parseWhen(text: string): number | null {
  const s = text.trim()
  const us = US_DATE.exec(s)
  const eu = us ? null : EU_DATE.exec(s)
  if (!us && !eu) return null
  const [mon, day, year, h, min, ap] = us ? us.slice(1) : [eu![2]!, eu![1]!, ...eu!.slice(3)]
  const month = MONTHS[mon!.toLowerCase()]
  if (month === undefined) return null
  let hour = Number(h)
  if (ap) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (ap.toLowerCase() === 'pm' ? 12 : 0)
  }
  if (hour > 23 || Number(min) > 59) return null
  const d = new Date(Number(year), month, Number(day), hour, Number(min))
  return Number.isNaN(d.getTime()) || d.getMonth() !== month ? null : d.getTime()
}

const num = (s: string | undefined): number | null => {
  if (s == null || s.trim() === '') return null
  const n = Number(s.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

const SET_TYPES: Record<string, SetType> = { normal: 'normal', warmup: 'warm_up', warm_up: 'warm_up', dropset: 'drop', drop: 'drop', failure: 'failure' }

/** Read the export into workouts. Nothing is stored. Throws ImportError with a sentence for the person. */
export function parseWorkoutCsv(text: string): ParsedWorkout[] {
  const rows = parseCsv(text)
  const head = rows[0]?.map((h) => h.trim().toLowerCase())
  if (!head || head.length < 4) throw new ImportError('not_csv', t('Súbor nevyzerá ako export tréningov (CSV).'))
  const col = (name: string) => head.indexOf(name)
  const need = ['title', 'start_time', 'exercise_title', 'set_index']
  const lacking = need.filter((n) => col(n) < 0)
  if (lacking.length > 0) throw new ImportError('missing_columns', t('V súbore chýbajú stĺpce: {columns}.', { columns: lacking.join(', ') }))
  const c = {
    title: col('title'),
    start: col('start_time'),
    end: col('end_time'),
    desc: col('description'),
    ex: col('exercise_title'),
    sup: col('superset_id'),
    exNotes: col('exercise_notes'),
    type: col('set_type'),
    kg: col('weight_kg'),
    lb: col('weight_lbs'),
    reps: col('reps'),
    km: col('distance_km'),
    mi: col('distance_miles'),
    dur: col('duration_seconds'),
    rpe: col('rpe'),
  }
  const cell = (r: string[], i: number) => (i < 0 ? undefined : r[i])

  const byWorkout = new Map<string, ParsedWorkout>()
  const order: string[] = []
  for (let line = 1; line < rows.length; line++) {
    const r = rows[line]!
    const startText = cell(r, c.start) ?? ''
    const start = parseWhen(startText)
    if (start == null) throw new ImportError('bad_date', t('Riadok {line}: nerozumiem dátumu „{date}“.', { line: line + 1, date: startText }))
    const title = (cell(r, c.title) ?? '').trim()
    const endText = cell(r, c.end)
    const end = endText ? parseWhen(endText) : null
    const key = start + '|' + title
    let w = byWorkout.get(key)
    if (!w) {
      w = { title, notes: (cell(r, c.desc) ?? '').trim(), started_at: start, ended_at: end != null && end >= start ? end : start, exercises: [] }
      byWorkout.set(key, w)
      order.push(key)
    }
    const name = (cell(r, c.ex) ?? '').trim()
    if (!name) continue
    let ex = w.exercises.at(-1)
    if (!ex || ex.name !== name) {
      ex = { name, superset: num(cell(r, c.sup)), notes: (cell(r, c.exNotes) ?? '').trim(), sets: [] }
      w.exercises.push(ex)
    }
    const kg = num(cell(r, c.kg))
    const lb = num(cell(r, c.lb))
    const weight = kg ?? (lb != null ? lb / LB_PER_KG : null)
    const km = num(cell(r, c.km))
    const mi = num(cell(r, c.mi))
    const set: ParsedSet = {
      type: SET_TYPES[(cell(r, c.type) ?? 'normal').trim().toLowerCase()] ?? 'normal',
      weight_kg: weight != null && weight > 0 ? weight : null,
      reps: num(cell(r, c.reps)),
      duration_s: num(cell(r, c.dur)),
      distance_m: km != null ? km * 1000 : mi != null ? mi * M_PER_MILE : null,
      rpe: num(cell(r, c.rpe)),
    }
    // a line with nothing in it (no weight, repetitions, time or distance) is not a set
    if (set.weight_kg == null && !set.reps && !set.duration_s && !set.distance_m) continue
    ex.sets.push(set)
  }
  const out = order.map((k) => byWorkout.get(k)!).filter((w) => w.exercises.some((e) => e.sets.length > 0))
  for (const w of out) w.exercises = w.exercises.filter((e) => e.sets.length > 0)
  if (out.length === 0) throw new ImportError('no_workouts', t('V súbore nie je žiadny tréning so sériami.'))
  return out.sort((a, b) => a.started_at - b.started_at)
}

// ---------- exercises ----------

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

type Muscle = (typeof MUSCLES)[number]

/** A first guess of the muscle group from the exercise name. It can be changed afterwards in the exercise list. */
export function guessMuscle(name: string): Muscle {
  const n = fold(name)
  const has = (re: RegExp) => re.test(n)
  if (has(/calf/)) return 'Lýtka'
  if (has(/triceps|pushdown|skull/)) return 'Triceps'
  if (has(/wrist/)) return 'Predlaktie'
  if (has(/y raise|lateral raise|face pull|rear delt|shoulder press|overhead press|front raise|arnold|upright row|shoulder tap/)) return 'Ramená'
  if (has(/leg curl|romanian|stiff|good morning|hamstring|deadlift/)) return 'Zadné stehná'
  if (has(/hip thrust|glute|kickback|abduction|adduction|bridge|donkey/)) return 'Sedacie svaly'
  if (has(/\brow\b|pulldown|pull up|pullup|chin up|chinup|\blat\b|pullover|back extension|hyperextension|shrug/)) return 'Chrbát'
  if (has(/curl/)) return 'Biceps'
  if (has(/bench|chest|\bfly\b|flye|butterfly|pec deck|push up|pushup|\bdip\b/)) return 'Prsia'
  if (has(/squat|leg press|lunge|leg extension|step up|split/)) return 'Štvorhlavý sval'
  if (has(/plank|crunch|dead bug|sit up|situp|leg raise|woodchop|russian|hollow|mountain|ab wheel|roll out/)) return 'Brucho'
  return 'Celé telo'
}

export function guessEquipment(name: string): string {
  const n = fold(name)
  if (/kettlebell/.test(n)) return 'Kettlebell'
  if (/dumbbell/.test(n)) return 'Jednoručky'
  if (/smith/.test(n)) return 'Stroj'
  if (/barbell|trap bar|ez bar/.test(n)) return 'Činka'
  if (/cable/.test(n)) return 'Kladka'
  if (/machine|pec deck|assisted|plates/.test(n)) return 'Stroj'
  if (/push up|pull up|chin up|plank|dead bug|crunch|sit up/.test(n)) return 'Vlastná váha'
  return 'Iné'
}

/** What kind of numbers the sets of an exercise record, judged from the sets themselves. */
export function guessType(name: string, sets: ParsedSet[]): ExerciseType {
  const any = (f: (s: ParsedSet) => boolean) => sets.some(f)
  if (any((s) => s.distance_m != null)) return 'distance_duration'
  if (any((s) => !s.reps && s.duration_s != null)) return 'duration'
  if (/assisted/.test(fold(name)) && any((s) => s.weight_kg != null)) return 'assisted_bodyweight'
  // "Weighted pull-up" is a weight field even when the file has no weight in it yet
  if (/weighted/.test(fold(name))) return 'weighted_bodyweight'
  if (!any((s) => s.weight_kg != null)) return 'bodyweight_reps'
  return 'weight_reps'
}

// ---------- plan and apply ----------

/** A short, stable id from text, so importing the same file twice finds the rows it made before. */
function hash(text: string): string {
  const mix = (seed: number) => {
    let h1 = 0xdeadbeef ^ seed
    let h2 = 0x41c6ce57 ^ seed
    for (let i = 0; i < text.length; i++) {
      const ch = text.charCodeAt(i)
      h1 = Math.imul(h1 ^ ch, 2654435761)
      h2 = Math.imul(h2 ^ ch, 1597334677)
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
  }
  return mix(1) + mix(2)
}
export const importedWorkoutId = (clientId: string, startedAt: number, title: string) => 'imp-' + hash(clientId + '|' + startedAt + '|' + title)

export interface NewExercise {
  name: string
  muscle: Muscle
  equipment: string
  type: ExerciseType
}

export interface ImportPlan {
  /** Workouts that would be added. */
  add: ParsedWorkout[]
  /** Workouts of this client that are already in the app (same start and title, or the same start). */
  already: number
  sets: number
  from: number | null
  to: number | null
  titles: { title: string; count: number }[]
  newExercises: NewExercise[]
  matchedExercises: number
}

/** What an import would do, without storing anything. `clientId` is null for a client that does not exist yet. */
export async function planImport(parsed: ParsedWorkout[], clientId: string | null): Promise<ImportPlan> {
  const exercises = await db.exercises.toArray()
  const byName = new Map(exercises.map((e) => [fold(e.name), e]))
  const add: ParsedWorkout[] = []
  let already = 0
  for (const w of parsed) {
    let exists = false
    if (clientId) {
      exists = (await db.workouts.get(importedWorkoutId(clientId, w.started_at, w.title))) !== undefined
      if (!exists) exists = (await db.workouts.where('[client_id+started_at]').equals([clientId, w.started_at]).count()) > 0
    }
    if (exists) already++
    else add.push(w)
  }
  const seen = new Map<string, ParsedSet[]>()
  const labels = new Map<string, string>()
  for (const w of add)
    for (const e of w.exercises) {
      const k = fold(e.name)
      labels.set(k, labels.get(k) ?? e.name)
      seen.set(k, [...(seen.get(k) ?? []), ...e.sets])
    }
  const newExercises: NewExercise[] = []
  let matched = 0
  for (const [k, sets] of seen) {
    if (byName.has(k)) matched++
    else {
      const name = labels.get(k)!
      newExercises.push({ name, muscle: guessMuscle(name), equipment: guessEquipment(name), type: guessType(name, sets) })
    }
  }
  newExercises.sort((a, b) => a.name.localeCompare(b.name, 'sk'))
  const titles = new Map<string, number>()
  for (const w of add) titles.set(w.title, (titles.get(w.title) ?? 0) + 1)
  return {
    add,
    already,
    sets: add.reduce((s, w) => s + w.exercises.reduce((t, e) => t + e.sets.length, 0), 0),
    from: add.length > 0 ? add[0]!.started_at : null,
    to: add.length > 0 ? add[add.length - 1]!.started_at : null,
    titles: [...titles].map(([title, count]) => ({ title, count })).sort((a, b) => b.count - a.count),
    newExercises,
    matchedExercises: matched,
  }
}

export interface ImportResult {
  clientId: string
  workouts: number
  sets: number
  newExercises: number
  routines: number
}

export type ImportTarget = { clientId: string } | { newClientName: string }

/**
 * Store the workouts for one client. All or nothing. Imported workouts are free (they do not use up the
 * client's credit): they are history, not sessions to charge. Optionally makes a routine for each workout
 * title from its latest workout, unless the client already has a routine of that name.
 */
export async function applyImport(parsed: ParsedWorkout[], target: ImportTarget, options: { makeRoutines: boolean }): Promise<ImportResult> {
  const latestByTitle = new Map<string, string>()
  const result = await db.transaction('rw', db.tables, async () => {
    let clientId: string
    if ('clientId' in target) {
      if (!(await db.clients.get(target.clientId))) throw new ImportError('bad_client', t('Vybraný klient už neexistuje.'))
      clientId = target.clientId
    } else {
      clientId = await createClient({ name: target.newClientName })
    }
    const plan = await planImport(parsed, clientId)

    // exercises: match by name, create what is missing
    const idByName = new Map((await db.exercises.toArray()).map((e) => [fold(e.name), e.id]))
    const t0 = now()
    const created: Exercise[] = []
    for (const n of plan.newExercises) {
      const e: Exercise = { id: newId(), name: n.name, muscle_primary: n.muscle, muscles_secondary: [], equipment: n.equipment, type: n.type, is_custom: true, archived: false, created_at: t0, updated_at: t0 }
      created.push(e)
      idByName.set(fold(n.name), e.id)
    }
    if (created.length > 0) await db.exercises.bulkAdd(created)

    const workouts: Workout[] = []
    const wes: WorkoutExercise[] = []
    const sets: WorkoutSet[] = []
    for (const w of plan.add) {
      const id = importedWorkoutId(clientId, w.started_at, w.title)
      workouts.push({ id, client_id: clientId, routine_id: null, title: w.title || t('Tréning'), notes: w.notes, status: 'done', price_cents: 0, started_at: w.started_at, ended_at: w.ended_at, rest_ends_at: null, created_at: t0, updated_at: t0 })
      latestByTitle.set(w.title, id) // plan.add is oldest first, so the last one written is the latest
      w.exercises.forEach((e, ei) => {
        const weId = id + '-e' + ei
        const exerciseId = idByName.get(fold(e.name))!
        wes.push({ id: weId, workout_id: id, exercise_id: exerciseId, position: ei, superset_group: e.superset, rest_seconds: null, notes: e.notes })
        e.sets.forEach((s, si) =>
          sets.push({
            id: weId + '-s' + si,
            workout_exercise_id: weId,
            workout_id: id,
            client_id: clientId,
            exercise_id: exerciseId,
            position: si,
            set_type: s.type,
            weight_kg: s.weight_kg,
            reps: s.reps,
            duration_s: s.duration_s,
            distance_m: s.distance_m,
            rpe: s.rpe,
            completed: true,
            completed_at: w.ended_at,
            performed_at: w.started_at,
          }),
        )
      })
    }
    await db.workouts.bulkAdd(workouts)
    await db.workout_exercises.bulkAdd(wes)
    await db.workout_sets.bulkAdd(sets)
    return { clientId, workouts: workouts.length, sets: sets.length, newExercises: created.length }
  })

  let routines = 0
  if (options.makeRoutines) {
    const have = new Set((await db.routines.where('client_id').equals(result.clientId).toArray()).map((r) => fold(r.name)))
    for (const [title, workoutId] of latestByTitle) {
      if (!title || have.has(fold(title))) continue
      await routineFromWorkout(workoutId, title)
      routines++
    }
  }
  return { ...result, routines }
}
