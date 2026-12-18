import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { partLoad } from '../ui/muscleMap'
import { initData, listExercises, setSetting } from './core'
import { CoachDb, db, switchDatabase } from './db'
import { dayOfDate } from './plans'
import { DEFAULT_WEEKLY_GOAL, mondayOf, streakOf, weekSummary } from './week'
import { addExercises, finishWorkout, getActiveWorkout, setCompleted, startWorkout, updateSet } from './workouts'

let n = 0
let selfId: string

beforeEach(async () => {
  switchDatabase(new CoachDb('week-' + ++n))
  selfId = (await initData()).selfId
})

/** A finished workout of one set of the named exercise, moved to the given time. */
async function workoutAt(at: Date, exerciseName = 'Drep s činkou') {
  const id = await startWorkout(selfId)
  const ex = (await listExercises({ query: exerciseName }))[0]
  await addExercises(id, [ex.id])
  const set = (await getActiveWorkout())!.exercises[0].sets[0]
  await updateSet(set.id, { weight_kg: 60, reps: 8 })
  await setCompleted(set.id, true)
  await finishWorkout(id, { title: '', notes: '', charge: false })
  await db.workouts.update(id, { started_at: at.getTime(), ended_at: at.getTime() + 3_600_000 })
}

describe('the week', () => {
  it('starts on Monday', () => {
    // Thursday 17 December 2026 -> Monday 14 December
    expect(mondayOf(dayOfDate(new Date(2026, 11, 17)))).toBe(dayOfDate(new Date(2026, 11, 14)))
    expect(mondayOf(dayOfDate(new Date(2026, 11, 14)))).toBe(dayOfDate(new Date(2026, 11, 14)))
    expect(mondayOf(dayOfDate(new Date(2026, 11, 20)))).toBe(dayOfDate(new Date(2026, 11, 14)))
  })

  it('counts weeks in a row that met the goal; a week still running only adds once it meets it', () => {
    const m = 1000
    expect(streakOf(new Map([[m - 7, 3], [m - 14, 3], [m - 21, 1]]), m, 3)).toBe(2)
    expect(streakOf(new Map([[m, 3], [m - 7, 3]]), m, 3)).toBe(2)
    expect(streakOf(new Map([[m, 1], [m - 7, 1]]), m, 3)).toBe(0)
    expect(streakOf(new Map(), m, 3)).toBe(0)
  })

  it('sums the workouts of this week, the streak and the muscles of the last 7 days', async () => {
    const now = new Date(2026, 11, 17, 18) // Thursday
    await workoutAt(new Date(2026, 11, 14, 9)) // this Monday
    await workoutAt(new Date(2026, 11, 16, 9), 'Tlak na rovnej lavičke')
    for (const d of [7, 9, 11]) await workoutAt(new Date(2026, 11, d, 9)) // last week: 3
    await workoutAt(new Date(2026, 10, 30, 9)) // two weeks ago: only two, short of the goal
    await workoutAt(new Date(2026, 11, 2, 9))
    const w = await weekSummary(selfId, now)
    expect(w.goal).toBe(DEFAULT_WEEKLY_GOAL)
    expect(w.done).toBe(2)
    expect(w.streak).toBe(1)
    // 14, 16 and 11 December are within 7 days of the 17th
    expect(w.muscles['Štvorhlavý sval']).toBe(2)
    expect(w.muscles['Prsia']).toBe(1)
  })

  it('takes the goal from the settings', async () => {
    await setSetting('weekly_goal', '5')
    expect((await weekSummary(selfId)).goal).toBe(5)
    await setSetting('weekly_goal', 'nonsense')
    expect((await weekSummary(selfId)).goal).toBe(DEFAULT_WEEKLY_GOAL)
  })

  it('lights the parts of the figure that belong to the muscle groups', () => {
    const load = partLoad({ Prsia: 6, 'Zadné stehná': 4, Ramená: 2 })
    expect(load.front.get('chest')).toBe(6)
    expect(load.back.get('thighs')).toBe(4)
    expect(load.front.get('thighs')).toBeUndefined()
    // shoulders show on both sides
    expect(load.front.get('shoulders')).toBe(2)
    expect(load.back.get('shoulders')).toBe(2)
  })
})
