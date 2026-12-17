import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addPayment, createClient, getCredit } from './clients'
import { initData } from './core'
import { CoachDb, switchDatabase, db } from './db'
import { applyImport, guessEquipment, guessMuscle, guessType, ImportError, parseWhen, parseWorkoutCsv, planImport } from './workoutImport'

// An invented export: two clients' worth of nothing real.
const HEAD = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"'
const CSV = [
  HEAD,
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","Deload","Squat (Machine)",,"pomaly",0,"warmup",40,12,,,',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","Deload","Squat (Machine)",,"pomaly",1,"normal",60,10,,,8',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","Deload","Squat (Machine)",,"pomaly",2,"normal",60.5,9,,,',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","Deload","Bicep Curl (Cable)",1,"",0,"normal",20,12,,,',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","Deload","Triceps Rope Pushdown",1,"",0,"dropset",25,15,,,',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","Deload","Hollow Hold",,"",0,"normal",,,,60,',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","Deload","Hollow Hold",,"",1,"normal",,,,,',
  '"Plán B","Dec 2, 2026, 12:05 PM","Dec 2, 2026, 12:50 PM","","Push Up",,"",0,"normal",,15,,,',
  '"Plán B","Dec 2, 2026, 12:05 PM","Dec 2, 2026, 12:50 PM","","Pull Up (Assisted)",,"",0,"failure",30,6,,,',
  '"Plán A","Dec 1, 2026, 4:10 PM","Dec 1, 2026, 5:00 PM","","Squat (Machine)",,"",0,"normal",55,10,,,',
  '"Cardio","Nov 30, 2026, 7:00 AM","Nov 30, 2026, 7:30 AM","","Run",,"",0,"normal",,,5.2,1800,',
].join('\r\n')

let n = 0
async function fresh() {
  const d = new CoachDb('import-test-' + ++n)
  switchDatabase(d)
  await initData()
  return d
}
beforeEach(fresh)

describe('reading the export', () => {
  it('turns rows into workouts with their exercises and sets', () => {
    const w = parseWorkoutCsv(CSV)
    expect(w).toHaveLength(4)
    expect(w.map((x) => x.title)).toEqual(['Cardio', 'Plán A', 'Plán B', 'Plán A']) // oldest first
    const last = w[3]!
    expect(new Date(last.started_at).getHours()).toBe(16)
    expect((last.ended_at - last.started_at) / 60000).toBe(57)
    expect(last.notes).toBe('Deload')
    expect(last.exercises.map((e) => e.name)).toEqual(['Squat (Machine)', 'Bicep Curl (Cable)', 'Triceps Rope Pushdown', 'Hollow Hold'])
    const squat = last.exercises[0]!
    expect(squat.sets.map((s) => s.type)).toEqual(['warm_up', 'normal', 'normal'])
    expect(squat.sets[2]!.weight_kg).toBe(60.5)
    expect(squat.sets[1]!.rpe).toBe(8)
    expect(squat.notes).toBe('pomaly')
    expect(last.exercises[1]!.superset).toBe(1)
    expect(last.exercises[2]!.superset).toBe(1)
    expect(last.exercises[2]!.sets[0]!.type).toBe('drop')
    // the second plank line has nothing in it: it is not a set
    expect(last.exercises[3]!.sets).toHaveLength(1)
    expect(last.exercises[3]!.sets[0]!.duration_s).toBe(60)
    expect(w[0]!.exercises[0]!.sets[0]!.distance_m).toBeCloseTo(5200)
  })

  it('reads pounds, semicolons and the day-first date', () => {
    const csv = ['title;start_time;end_time;exercise_title;set_index;weight_lbs;reps', 'Doma;15 Jan 2025, 18:30;15 Jan 2025, 19:10;Bench Press (Barbell);0;135;5'].join('\n')
    const [w] = parseWorkoutCsv(csv)
    expect(w!.exercises[0]!.sets[0]!.weight_kg).toBeCloseTo(61.23, 2)
    expect(new Date(w!.started_at).getHours()).toBe(18)
  })

  it('dates in both layouts, and nonsense', () => {
    const a = parseWhen('Dec 9, 2026, 4:10 PM')!
    expect(parseWhen('9 Dec 2026, 16:10')).toBe(a)
    expect(parseWhen('Dec 9, 2026, 12:05 AM')).toBe(new Date(2026, 11, 9, 0, 5).getTime())
    expect(parseWhen('Feb 30, 2026, 4:10 PM')).toBeNull()
    expect(parseWhen('yesterday')).toBeNull()
  })

  it('explains what is wrong with the file', () => {
    expect(() => parseWorkoutCsv('hello')).toThrow(ImportError)
    expect(() => parseWorkoutCsv('a,b,c,d\n1,2,3,4')).toThrow(/chýbajú stĺpce/)
    expect(() => parseWorkoutCsv(HEAD + '\n"X","not a date","","","Squat",,"",0,"normal",1,1,,,')).toThrow(/Riadok 2/)
    expect(() => parseWorkoutCsv(HEAD)).toThrow(/žiadny tréning/)
  })
})

describe('guessing what a new exercise is', () => {
  it('muscle, equipment and type from the name and the sets', () => {
    expect(guessMuscle('Romanian Deadlift (Barbell)')).toBe('Zadné stehná')
    expect(guessMuscle('Hip Thrust (Barbell)')).toBe('Sedacie svaly')
    expect(guessMuscle('Lat Pulldown (Cable)')).toBe('Chrbát')
    expect(guessMuscle('Lateral Raise (Machine)')).toBe('Ramená')
    expect(guessMuscle('Chest Supported Incline Row (Dumbbell)')).toBe('Chrbát')
    expect(guessMuscle('Bicep Curl (Cable)')).toBe('Biceps')
    expect(guessMuscle('Seated Leg Curl (Machine)')).toBe('Zadné stehná')
    expect(guessMuscle('Leg Press (Machine)')).toBe('Štvorhlavý sval')
    expect(guessMuscle('Butterfly (Pec Deck)')).toBe('Prsia')
    expect(guessMuscle('Plank')).toBe('Brucho')
    expect(guessMuscle('Something odd')).toBe('Celé telo')
    expect(guessEquipment('Squat (Smith Machine)')).toBe('Stroj')
    expect(guessEquipment('Hip Thrust (Barbell)')).toBe('Činka')
    expect(guessEquipment('Kettlebell Goblet Squat')).toBe('Kettlebell')
    expect(guessEquipment('Standing Cable Glute Kickbacks')).toBe('Kladka')
    const s = (o: object) => ({ type: 'normal' as const, weight_kg: null, reps: null, duration_s: null, distance_m: null, rpe: null, ...o })
    expect(guessType('Hollow Hold', [s({ duration_s: 60 })])).toBe('duration')
    expect(guessType('Push Up', [s({ reps: 15 })])).toBe('bodyweight_reps')
    expect(guessType('Pull Up (Assisted)', [s({ reps: 6, weight_kg: 30 })])).toBe('assisted_bodyweight')
    expect(guessType('Squat', [s({ reps: 6, weight_kg: 30 })])).toBe('weight_reps')
    expect(guessType('Run', [s({ distance_m: 5000, duration_s: 1800 })])).toBe('distance_duration')
  })
})

describe('importing for a client', () => {
  it('shows what would happen without storing anything', async () => {
    const id = await createClient({ name: 'Ala' })
    const plan = await planImport(parseWorkoutCsv(CSV), id)
    expect(plan.add).toHaveLength(4)
    expect(plan.sets).toBe(10)
    expect(plan.titles[0]).toEqual({ title: 'Plán A', count: 2 })
    expect(plan.newExercises.map((e) => e.name)).toContain('Hollow Hold')
    expect(await db.workouts.count()).toBe(0)
  })

  it('creates a new client, matches known exercises and adds the unknown as custom ones', async () => {
    const before = await db.exercises.count()
    const r = await applyImport(parseWorkoutCsv(CSV), { newClientName: 'Ala Pekárová' }, { makeRoutines: false })
    expect(r.workouts).toBe(4)
    expect(r.sets).toBe(10)
    const client = await db.clients.get(r.clientId)
    expect(client?.name).toBe('Ala Pekárová')
    expect(await db.exercises.count()).toBe(before + r.newExercises)
    const plank = (await db.exercises.toArray()).find((e) => e.name === 'Hollow Hold')
    expect(plank).toMatchObject({ is_custom: true, type: 'duration', muscle_primary: 'Brucho' })
    const done = await db.workouts.toArray()
    expect(done.every((w) => w.status === 'done' && w.client_id === r.clientId && w.price_cents === 0)).toBe(true)
    expect((await db.workout_sets.toArray()).every((s) => s.completed && s.client_id === r.clientId)).toBe(true)
    const a = done.find((w) => w.notes === 'Deload')!
    const exs = await db.workout_exercises.where('workout_id').equals(a.id).sortBy('position')
    expect(exs).toHaveLength(4)
    expect(exs[1]!.superset_group).toBe(1)
  })

  it('does not touch the credit of the client', async () => {
    const id = await createClient({ name: 'Boris', session_price_cents: 3000 })
    await addPayment(id, { amount_cents: 30000 })
    const before = await getCredit(id)
    await applyImport(parseWorkoutCsv(CSV), { clientId: id }, { makeRoutines: false })
    expect(await getCredit(id)).toEqual(before)
  })

  it('importing the same file again adds nothing', async () => {
    const id = await createClient({ name: 'Cyril' })
    await applyImport(parseWorkoutCsv(CSV), { clientId: id }, { makeRoutines: false })
    const counts = async () => [await db.workouts.count(), await db.workout_exercises.count(), await db.workout_sets.count(), await db.exercises.count()]
    const first = await counts()
    const again = await applyImport(parseWorkoutCsv(CSV), { clientId: id }, { makeRoutines: false })
    expect(again.workouts).toBe(0)
    expect(await counts()).toEqual(first)
  })

  it('skips a workout the client already has at the same start', async () => {
    const id = await createClient({ name: 'Dana' })
    const start = parseWhen('Dec 1, 2026, 4:10 PM')!
    await db.workouts.add({ id: 'own', client_id: id, routine_id: null, title: 'Ručne', notes: '', status: 'done', price_cents: 0, started_at: start, ended_at: start + 1, rest_ends_at: null, created_at: 1, updated_at: 1 })
    const plan = await planImport(parseWorkoutCsv(CSV), id)
    expect(plan.already).toBe(1)
    expect(plan.add).toHaveLength(3)
  })

  it('makes a routine per title from the latest workout, once', async () => {
    const id = await createClient({ name: 'Eva' })
    const r = await applyImport(parseWorkoutCsv(CSV), { clientId: id }, { makeRoutines: true })
    expect(r.routines).toBe(3)
    const routines = await db.routines.where('client_id').equals(id).toArray()
    expect(routines.map((x) => x.name).sort()).toEqual(['Cardio', 'Plán A', 'Plán B'])
    const a = routines.find((x) => x.name === 'Plán A')!
    expect(await db.routine_exercises.where('routine_id').equals(a.id).count()).toBe(4) // from the Dec 9 workout, not Dec 1
    const again = await applyImport(parseWorkoutCsv(CSV), { clientId: id }, { makeRoutines: true })
    expect(again.routines).toBe(0)
  })

  it('stores nothing when the client is gone', async () => {
    await expect(applyImport(parseWorkoutCsv(CSV), { clientId: 'missing' }, { makeRoutines: false })).rejects.toThrow(/neexistuje/)
    expect(await db.workouts.count()).toBe(0)
  })
})

describe('adding many clients', () => {
  it('reads a list of names and skips repeats and existing clients', async () => {
    const { createClients, parseNameList } = await import('./clients')
    expect(parseNameList('  Ala Pekárová\n\n- Zdenko\r\nala  pekarova\n2) Samo')).toEqual(['Ala Pekárová', 'Zdenko', 'Samo'])
    await createClient({ name: 'Zdenko' })
    const r = await createClients(['Ala Pekárová', 'zdenko', 'Samo'])
    expect(r.created).toEqual(['Ala Pekárová', 'Samo'])
    expect(r.existing).toEqual(['zdenko'])
    expect((await db.clients.toArray()).filter((c) => !c.is_self)).toHaveLength(3)
  })
})
