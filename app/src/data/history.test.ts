import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { getClientStats } from './clients'
import { initData } from './core'
import { CoachDb, switchDatabase } from './db'
import { countByMonth, listAllWorkouts, monthKey, listWorkouts } from './workouts'
import { applyImport, parseWorkoutCsv } from './workoutImport'

const HEAD = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"'
const row = (title: string, day: number) => `"${title}","Dec ${day}, 2026, 4:10 PM","Dec ${day}, 2026, 5:00 PM","","Squat (Machine)",,"",0,"normal",50,10,,,`

let n = 0
beforeEach(async () => {
  switchDatabase(new CoachDb('history-test-' + ++n))
  await initData()
})

describe('history across clients', () => {
  it('counts the workouts of each month, for everyone or one client', async () => {
    const a = await applyImport(parseWorkoutCsv([HEAD, row('A1', 1), row('A2', 5), row('A3', 5).replaceAll('Dec', 'Nov')].join('\n')), { newClientName: 'Ala' }, { makeRoutines: false })
    await applyImport(parseWorkoutCsv([HEAD, row('B1', 3)].join('\n')), { newClientName: 'Boris' }, { makeRoutines: false })
    expect([...(await countByMonth())].sort()).toEqual([['2026-11', 1], ['2026-12', 3]])
    expect((await countByMonth(a.clientId)).get('2026-12')).toBe(2)
    expect(monthKey(new Date(2026, 0, 31, 23, 59).getTime())).toBe('2026-01')
  })

  it('lists every client\'s workouts newest first, and one client\'s on their own', async () => {
    const a = await applyImport(parseWorkoutCsv([HEAD, row('A1', 1), row('A2', 5)].join('\n')), { newClientName: 'Ala' }, { makeRoutines: false })
    const b = await applyImport(parseWorkoutCsv([HEAD, row('B1', 3), row('B2', 9)].join('\n')), { newClientName: 'Boris' }, { makeRoutines: false })

    const all = await listAllWorkouts()
    expect(all.map((i) => i.workout.title)).toEqual(['B2', 'A2', 'B1', 'A1'])
    expect(await listAllWorkouts(2)).toHaveLength(2)
    const first = all[0].workout.client_id
    const others = await listAllWorkouts(50, first)
    expect(others).toHaveLength(all.filter((x) => x.workout.client_id !== first).length)
    expect(others.some((x) => x.workout.client_id === first)).toBe(false)
    expect((await listWorkouts(a.clientId)).map((i) => i.workout.title)).toEqual(['A2', 'A1'])
    expect((await listWorkouts(b.clientId)).map((i) => i.workout.title)).toEqual(['B2', 'B1'])
  })

  it('counts a client\'s finished workouts and finds the last one', async () => {
    const a = await applyImport(parseWorkoutCsv([HEAD, row('A1', 1), row('A2', 5)].join('\n')), { newClientName: 'Ala' }, { makeRoutines: false })
    const stats = await getClientStats(a.clientId)
    expect(stats.workouts).toBe(2)
    expect(new Date(stats.lastAt!).getDate()).toBe(5)
  })

  it('keeps each client\'s count apart, and reports none for an unknown id', async () => {
    const a = await applyImport(parseWorkoutCsv([HEAD, row('A1', 1)].join('\n')), { newClientName: 'Ala' }, { makeRoutines: false })
    const other = await applyImport(parseWorkoutCsv([HEAD, row('B1', 2)].join('\n')), { newClientName: 'Boris' }, { makeRoutines: false })
    expect((await getClientStats(other.clientId)).workouts).toBe(1)
    expect(await getClientStats('nobody')).toEqual({ workouts: 0, lastAt: null })
    expect(a.clientId).not.toBe(other.clientId)
  })
})
