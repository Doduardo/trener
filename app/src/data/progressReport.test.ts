import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createClient, saveReportNote } from './clients'
import { initData } from './core'
import { CoachDb, db, newId, switchDatabase } from './db'
import { cardPages, compareWeight, progressReport } from './progressReport'
import type { ProgressCard } from './progressReport'
import type { SetType } from './types'

let n = 0
let anna: string
const START = new Date(2026, 9, 1, 12).getTime()
const day = (d: number) => START + d * 86_400_000

beforeEach(async () => {
  switchDatabase(new CoachDb('progress-' + ++n))
  await initData()
  anna = await createClient({ name: 'Anna' })
})

type S = [kg: number | null, reps: number | null, more?: { type?: SetType; completed?: boolean }]

async function workout(title: string, d: number, exercises: Record<string, S[]>, status: 'done' | 'active' = 'done', client = anna) {
  const id = newId()
  const at = day(d)
  await db.workouts.add({ id, client_id: client, routine_id: null, title, notes: '', status, price_cents: 0, started_at: at, ended_at: at + 3_600_000, rest_ends_at: null, created_at: at, updated_at: at })
  for (const [name, sets] of Object.entries(exercises)) {
    const e = (await db.exercises.where('name').equals(name).first())!
    if (!e) throw new Error('no exercise ' + name)
    const we = newId()
    await db.workout_exercises.add({ id: we, workout_id: id, exercise_id: e.id, position: 0, superset_group: null, rest_seconds: null, notes: '' })
    for (const [i, [kg, reps, more]] of sets.entries())
      await db.workout_sets.add({ id: newId(), workout_exercise_id: we, workout_id: id, client_id: client, exercise_id: e.id, position: i, set_type: more?.type ?? 'normal', weight_kg: kg, reps, duration_s: null, distance_m: null, rpe: null, completed: more?.completed ?? true, completed_at: at, performed_at: at })
  }
}
const SQUAT = 'Drep s činkou'
const BENCH = 'Tlak na rovnej lavičke'
const all = () => progressReport(anna, day(-1), day(200))

describe('progress report', () => {
  it('is empty without workouts', async () => {
    expect(await all()).toMatchObject({ span: null, sessions: 0, volumeKg: 0, sections: [] })
  })

  it('makes a section per workout name and starts at the first workout with a weight', async () => {
    await workout('Fullbody B', 1, { [BENCH]: [[40, 10]] })
    await workout('Fullbody B', 3, { [BENCH]: [[42.5, 10]] })
    await workout('Fullbody B', 5, { [BENCH]: [[50, 8]] })
    await workout('Fullbody A', 0, { [SQUAT]: [[0, 12]] })
    await workout('Fullbody A', 2, { [SQUAT]: [[10, 12], [20, 6], [20, 8]] })
    await workout('Fullbody A ', 4, { [SQUAT]: [[40, 5]] })
    await workout('Fullbody A', 6, { [SQUAT]: [[30, 10]] })
    const r = await all()
    expect(r.sections.map((s) => s.title)).toEqual(['Fullbody A', 'Fullbody B'])
    const squat = r.sections[0].cards[0]
    expect(squat.points.map((p) => [p.kg, p.reps])).toEqual([[20, 8], [40, 5], [30, 10]])
    expect(squat.changePct).toBeCloseTo(50)
    expect(squat.peak).toBe(1)
    expect(r.sections[1].cards[0].peak).toBeNull()
    expect(r.span).toEqual({ from: day(0), to: day(6) })
    expect(r.sessions).toBe(7)
    expect(r.volumeKg).toBe(r.sections[0].volumeKg + r.sections[1].volumeKg)
    expect(r.sections[1].volumeKg).toBe(400 + 425 + 400)
  })

  it('leaves out exercises done fewer than three times, but counts their weight', async () => {
    await workout('A', 0, { [SQUAT]: [[20, 10]], [BENCH]: [[30, 10]] })
    await workout('A', 2, { [SQUAT]: [[20, 10]], [BENCH]: [[30, 10]] })
    await workout('A', 4, { [SQUAT]: [[25, 10]] })
    await workout('Raz', 5, { [BENCH]: [[30, 10]] })
    const r = await all()
    expect(r.sections).toHaveLength(1)
    expect(r.sections[0].cards.map((c) => c.exercise.name)).toEqual([SQUAT])
    expect(r.sessions).toBe(4)
    expect(r.volumeKg).toBe(650 + 900)
  })

  it('ignores warm-ups, unticked sets, workouts in progress and other clients', async () => {
    for (const d of [0, 2, 4]) await workout('A', d, { [SQUAT]: [[90, 5, { type: 'warm_up' }], [80, 5, { completed: false }], [20, 10]] })
    await workout('A', 5, { [SQUAT]: [[99, 1]] }, 'active')
    await workout('A', 6, { [SQUAT]: [[99, 1]] }, 'done', await createClient({ name: 'Iná' }))
    const r = await all()
    expect(r.sessions).toBe(3)
    expect(r.volumeKg).toBe(600)
    expect(r.sections[0].cards[0].points.map((p) => p.kg)).toEqual([20, 20, 20])
  })

  it('takes the middle growth, and marks an exercise not done for over a month', async () => {
    for (const [i, d] of [0, 2, 4].entries()) await workout('A', d, { [SQUAT]: [[20 + i * 10, 10]] })
    for (const [i, d] of [40, 42, 44].entries()) await workout('A', d, { [BENCH]: [[40 + i * 5, 10]] })
    const [s] = (await all()).sections
    expect(s.cards.map((c) => [c.exercise.name, Math.round(c.changePct), c.stale])).toEqual([[SQUAT, 100, true], [BENCH, 25, false]])
    expect(s.medianPct).toBeCloseTo(62.5)
  })

  it('compares the total to things people know', () => {
    expect(compareWeight(63_900)).toEqual({ elephants: 10, planes: 1, cars: 46 })
    expect(compareWeight(500)).toEqual({ elephants: 0, planes: 0, cars: 0 })
  })

  it('splits many cards into pages', () => {
    const cards = (k: number) => Array.from({ length: k }, () => ({}) as ProgressCard)
    expect(cardPages(cards(8)).map((p) => p.length)).toEqual([8])
    expect(cardPages(cards(13)).map((p) => p.length)).toEqual([6, 6, 1])
  })

  it('keeps the note with the client', async () => {
    await saveReportNote(anna, { report_title: 'Kobra' })
    await saveReportNote(anna, { report_note: 'Len tak ďalej' })
    expect(await db.clients.get(anna)).toMatchObject({ name: 'Anna', report_title: 'Kobra', report_note: 'Len tak ďalej' })
  })
})
