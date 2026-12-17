import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addPayment, archiveClient, previewBackcharge, cleanEmail, createClient, getCredit, recentClients, updateClient } from './clients'
import { initData, listExercises } from './core'
import { CoachDb, db, switchDatabase } from './db'
import { todayForAll, upcomingForAll } from './overview'
import { dayOfText, deletePlan, getAgenda, listPlans, listSessions, PlanError, rescheduleSession, savePlan, scheduleSession } from './plans'
import { saveRoutine } from './routines'
import { finishWorkout, getActiveWorkout, getWorkoutDetail, listWorkouts, logPastWorkout, setCompleted, startFromWorkout, startWorkout, WorkoutError } from './workouts'

let n = 0
let selfId: string
beforeEach(async () => {
  switchDatabase(new CoachDb('today-' + ++n))
  selfId = (await initData()).selfId
})

async function routine(clientId: string, name: string) {
  const ex = (await listExercises({ query: 'Drep s činkou' }))[0]
  return saveRoutine({
    client_id: clientId,
    folder_id: null,
    name,
    notes: '',
    exercises: [{ exercise_id: ex.id, rest_seconds: null, notes: '', sets: [{ set_type: 'normal', target_weight_kg: 60, target_reps_min: 5, target_reps_max: 5, target_duration_s: null }] }],
  })
}

const MONDAY_10 = new Date(2026, 11, 7, 10).getTime()
const planFor = (clientId: string, routineId: string) =>
  savePlan({ client_id: clientId, name: 'Sila', weeks: 4, start_date: '2026-12-07', notes: '', items: [{ week: 1, weekday: 1, routine_id: routineId }] })

/** Train a workout to the end: one set done at the given weight and reps. */
async function train(clientId: string, routineId: string | null, weight: number, reps: number): Promise<string> {
  const id = await startWorkout(clientId, routineId)
  const w = (await getActiveWorkout())!
  const set = w.exercises[0].sets[0]
  await db.workout_sets.update(set.id, { weight_kg: weight, reps })
  await setCompleted(set.id, true)
  await finishWorkout(id, { title: 'Tlak', notes: '', charge: false })
  return id
}

describe('what is planned for today across clients', () => {
  it('lists every client and your own profile, and puts what is still open first', async () => {
    const ala = await createClient({ name: 'Ala' })
    const boris = await createClient({ name: 'Boris' })
    const rAla = await routine(ala, 'Nohy A')
    const rBoris = await routine(boris, 'Hrudník B')
    const rMe = await routine(selfId, 'Moje')
    await planFor(ala, rAla)
    await planFor(boris, rBoris)
    await planFor(selfId, rMe)

    const items = await todayForAll(MONDAY_10)
    expect(items.map((i) => i.client.name + ':' + i.session.routine_name).sort()).toEqual(['Ala:Nohy A', 'Boris:Hrudník B', 'Ja:Moje'].sort())
    // nothing on another day
    expect(await todayForAll(new Date(2026, 11, 8, 10).getTime())).toEqual([])
  })

  it('leaves out a client who is archived', async () => {
    const ala = await createClient({ name: 'Ala' })
    await planFor(ala, await routine(ala, 'Nohy A'))
    await archiveClient(ala, true)
    expect(await todayForAll(MONDAY_10)).toEqual([])
    expect(dayOfText('2026-12-07')).not.toBeNull()
  })
})

describe('repeating a finished workout', () => {
  it('starts the same exercises with last time as the goals, and leaves the old workout alone', async () => {
    const ala = await createClient({ name: 'Ala' })
    const r = await routine(ala, 'Nohy A')
    const old = await train(ala, r, 72.5, 6)

    const id = await startFromWorkout(old)
    const active = (await getActiveWorkout())!
    expect(active.workout.id).toBe(id)
    expect(active.workout.client_id).toBe(ala)
    expect(active.workout.routine_id).toBe(r)
    expect(active.exercises).toHaveLength(1)
    const set = active.exercises[0].sets[0]
    expect(set.completed).toBe(false)
    expect([set.target_weight_kg, set.target_reps_min, set.target_reps_max]).toEqual([72.5, 6, 6])

    const before = await db.workouts.get(old)
    expect(before?.status).toBe('done')
  })

  it('refuses while another workout is in progress, and for a workout that is not finished', async () => {
    const ala = await createClient({ name: 'Ala' })
    const old = await train(ala, await routine(ala, 'Nohy A'), 50, 8)
    const running = await startWorkout(ala, null)
    await expect(startFromWorkout(old)).rejects.toMatchObject({ code: 'already_active' })
    await expect(startFromWorkout(running)).rejects.toBeInstanceOf(WorkoutError)
  })
})

describe('recent clients', () => {
  it('lists who trained last, newest first, once each, without archived ones', async () => {
    const ala = await createClient({ name: 'Ala' })
    const boris = await createClient({ name: 'Boris' })
    const cyril = await createClient({ name: 'Cyril' })
    const r = (id: string) => routine(id, 'R')
    await train(ala, await r(ala), 50, 5)
    await new Promise((res) => setTimeout(res, 5))
    await train(boris, await r(boris), 50, 5)
    await new Promise((res) => setTimeout(res, 5))
    await train(cyril, await r(cyril), 50, 5)
    await new Promise((res) => setTimeout(res, 5))
    await train(ala, await r(ala), 55, 5)

    expect((await recentClients()).map((c) => c.name)).toEqual(['Ala', 'Cyril', 'Boris'])
    expect((await recentClients(2)).map((c) => c.name)).toEqual(['Ala', 'Cyril'])
    await archiveClient(cyril, true)
    expect((await recentClients()).map((c) => c.name)).toEqual(['Ala', 'Boris'])
  })
})

describe('one workout scheduled on its own day', () => {
  const day = (t: string) => dayOfText(t)!

  it('shows up on its day for that client, and is flagged as a single workout', async () => {
    const ala = await createClient({ name: 'Ala' })
    const boris = await createClient({ name: 'Boris' })
    const r = await routine(ala, 'Nohy A')
    await scheduleSession(ala, r, '2026-12-09')

    expect((await getAgenda(ala, day('2026-12-09'))).today).toMatchObject([{ routine_name: 'Nohy A', single: true, day: day('2026-12-09'), done: false }])
    expect((await getAgenda(ala, day('2026-12-08'))).today).toEqual([])
    expect((await getAgenda(ala, day('2026-12-08'))).next?.day).toBe(day('2026-12-09'))
    expect((await getAgenda(boris, day('2026-12-09'))).today).toEqual([])
    // it appears with the client's plans, marked, so the screen can keep it out of the programmes
    expect((await listPlans(ala))[0].plan.single).toBe(true)
  })

  it('refuses a bad date, a routine of another client and a client who is archived', async () => {
    const ala = await createClient({ name: 'Ala' })
    const boris = await createClient({ name: 'Boris' })
    const r = await routine(ala, 'Nohy A')
    await expect(scheduleSession(ala, r, '2026-02-31')).rejects.toMatchObject({ code: 'bad_date' })
    await expect(scheduleSession(boris, r, '2026-12-09')).rejects.toMatchObject({ code: 'bad_routine' })
    await archiveClient(ala, true)
    await expect(scheduleSession(ala, r, '2026-12-09')).rejects.toBeInstanceOf(PlanError)
  })

  it('can be moved to another day or routine, and removed', async () => {
    const ala = await createClient({ name: 'Ala' })
    const a = await routine(ala, 'Nohy A')
    const b = await routine(ala, 'Nohy B')
    const id = await scheduleSession(ala, a, '2026-12-09')
    await rescheduleSession(id, '2026-12-11', b)
    const moved = await listSessions(ala, day('2026-12-01'), day('2026-12-31'))
    expect(moved).toHaveLength(1)
    expect(moved[0]).toMatchObject({ day: day('2026-12-11'), routine_name: 'Nohy B', weekday: 5, single: true })

    const boris = await createClient({ name: 'Boris' })
    await expect(rescheduleSession(id, '2026-12-12', await routine(boris, 'Cudzia'))).rejects.toMatchObject({ code: 'bad_routine' })
    // a multi-week plan is not a single workout and cannot be moved this way
    const planId = await planFor(ala, a)
    await expect(rescheduleSession(planId, '2026-12-12')).rejects.toMatchObject({ code: 'not_found' })

    await deletePlan(id)
    expect(await listSessions(ala, day('2026-12-01'), day('2026-12-31'))).toHaveLength(1) // only the plan's own session is left
  })

  it('is listed with the plans for the days ahead of every client, without today', async () => {
    const ala = await createClient({ name: 'Ala' })
    const boris = await createClient({ name: 'Boris' })
    const a = await routine(ala, 'Nohy A')
    const b = await routine(boris, 'Hrudník')
    await scheduleSession(boris, b, '2026-12-10')
    await scheduleSession(ala, a, '2026-12-09')
    await scheduleSession(ala, a, '2026-12-07') // today: not "upcoming"
    await scheduleSession(ala, a, '2027-03-01') // too far ahead

    const up = await upcomingForAll(MONDAY_10, 30)
    expect(up.map((u) => u.client.name + ' ' + u.session.day)).toEqual(['Ala ' + day('2026-12-09'), 'Boris ' + day('2026-12-10')])
  })
})

describe('time of day and calendar email', () => {
  const day = (t: string) => dayOfText(t)!

  it('keeps the time, sorts a day by it, and refuses a bad one', async () => {
    const ala = await createClient({ name: 'Ala' })
    const boris = await createClient({ name: 'Boris' })
    const a = await routine(ala, 'Nohy A')
    const b = await routine(boris, 'Hrudník')
    await scheduleSession(ala, a, '2026-12-09', '18:05')
    const early = await scheduleSession(boris, b, '2026-12-09', '07:30')
    await scheduleSession(ala, a, '2026-12-09') // no time: after the ones with a time

    const up = await upcomingForAll(MONDAY_10, 30)
    expect(up.map((u) => u.session.time)).toEqual(['07:30', '18:05', null])
    await expect(scheduleSession(ala, a, '2026-12-09', '25:00')).rejects.toMatchObject({ code: 'bad_time' })
    await expect(scheduleSession(ala, a, '2026-12-09', '9:00')).rejects.toMatchObject({ code: 'bad_time' })

    // moving without a new time keeps the old one; a new time replaces it; empty removes it
    await rescheduleSession(early, '2026-12-10')
    expect((await listSessions(boris, day('2026-12-10'), day('2026-12-10')))[0].time).toBe('07:30')
    await rescheduleSession(early, '2026-12-10', undefined, '08:15')
    expect((await listSessions(boris, day('2026-12-10'), day('2026-12-10')))[0].time).toBe('08:15')
    await rescheduleSession(early, '2026-12-10', undefined, '')
    expect((await listSessions(boris, day('2026-12-10'), day('2026-12-10')))[0].time).toBeNull()
  })

  it('stores a client email in lower case, allows none, and refuses nonsense', async () => {
    expect(cleanEmail('  Ala@Example.COM ')).toBe('ala@example.com')
    expect(cleanEmail('')).toBe('')
    expect(() => cleanEmail('ala@')).toThrow()
    expect(() => cleanEmail('a b@c.sk')).toThrow()
    expect(() => cleanEmail('a@b.sk, c@d.sk')).toThrow()
    const id = await createClient({ name: 'Ala', email: 'Ala@Example.com' })
    expect((await db.clients.get(id))?.email).toBe('ala@example.com')
    await updateClient(id, { email: '' })
    expect((await db.clients.get(id))?.email).toBe('')
  })
})

describe('a workout that already happened', () => {
  it('is written as a finished workout on that day and takes its price from the credit', async () => {
    const ala = await createClient({ name: 'Ala', session_price_cents: 2500 })
    await addPayment(ala, { amount_cents: 10000 })
    const r = await routine(ala, 'Nohy A')
    const when = new Date(2026, 11, 1, 17, 30).getTime()
    const id = await logPastWorkout(ala, r, when)

    const d = (await getWorkoutDetail(id))!
    expect(d.workout).toMatchObject({ status: 'done', title: 'Nohy A', price_cents: 2500, started_at: when, routine_id: r })
    expect(d.setCount).toBe(1)
    expect(d.exercises[0].sets[0]).toMatchObject({ completed: true, weight_kg: 60, reps: 5 })
    expect((await getCredit(ala)).balanceCents).toBe(7500)
    expect((await listWorkouts(ala))[0].workout.id).toBe(id)
  })

  it('is free for your own training, can run while another workout is in progress, and refuses the future', async () => {
    const r = await routine(selfId, 'Moje A')
    await startWorkout(selfId, r)
    const id = await logPastWorkout(selfId, r, Date.now() - 86_400_000)
    expect((await getWorkoutDetail(id))?.workout.price_cents).toBe(0)
    expect((await getActiveWorkout())?.workout.status).toBe('active')
    await expect(logPastWorkout(selfId, r, Date.now() + 3_600_000)).rejects.toMatchObject({ code: 'in_future' })
    const ala = await createClient({ name: 'Ala' })
    await expect(logPastWorkout(ala, r, Date.now() - 1000)).rejects.toMatchObject({ code: 'routine_not_found' })
  })
})

describe('a payment dated in the past', () => {
  /** Four workouts done before any price was set (so never charged), a week apart from 1 Nov. */
  async function unpricedHistory() {
    const ala = await createClient({ name: 'Ala' })
    const r = await routine(ala, 'Nohy A')
    const days = [1, 8, 15, 22]
    for (const d of days) await logPastWorkout(ala, r, new Date(2026, 10, d, 17).getTime())
    await updateClient(ala, { session_price_cents: 2500 })
    return ala
  }

  it('pays for the uncharged workouts since that day, oldest first, as many as it covers', async () => {
    const ala = await unpricedHistory()
    const paidAt = new Date(2026, 10, 8, 9).getTime()
    expect(await previewBackcharge(ala, 5000, paidAt)).toEqual({ count: 2, priceCents: 2500 })
    await addPayment(ala, { amount_cents: 5000, paid_at: paidAt, charge_past: true })
    const prices = (await listWorkouts(ala, 10)).map((i) => [new Date(i.workout.started_at).getDate(), i.workout.price_cents]).sort((a, b) => a[0] - b[0])
    // 1 Nov is before the payment and stays free; 8 and 15 Nov are charged; 22 Nov waits for the next payment
    expect(prices).toEqual([[1, 0], [8, 2500], [15, 2500], [22, 0]])
    expect((await getCredit(ala)).balanceCents).toBe(0)
  })

  it('does nothing unless asked, never charges twice, and counts only what the amount covers', async () => {
    const ala = await unpricedHistory()
    const paidAt = new Date(2026, 10, 1, 9).getTime()
    await addPayment(ala, { amount_cents: 10000, paid_at: paidAt })
    expect((await getCredit(ala)).balanceCents).toBe(10000)
    await addPayment(ala, { amount_cents: 10000, paid_at: paidAt, charge_past: true })
    expect((await getCredit(ala)).chargedSessions).toBe(4) // all four, once
    expect(await previewBackcharge(ala, 10000, paidAt)).toEqual({ count: 0, priceCents: 2500 }) // nothing left to charge
    await addPayment(ala, { amount_cents: 10000, paid_at: paidAt, charge_past: true })
    expect((await getCredit(ala)).balanceCents).toBe(30000 - 10000) // three payments, four workouts charged once
  })

  it('leaves your own training and clients without a price alone', async () => {
    const r = await routine(selfId, 'Moje A')
    await logPastWorkout(selfId, r, Date.now() - 86_400_000)
    expect(await previewBackcharge(selfId, 5000, Date.now() - 5 * 86_400_000)).toMatchObject({ count: 0 })
    const bez = await createClient({ name: 'Bez ceny' })
    expect(await previewBackcharge(bez, 5000, 0)).toEqual({ count: 0, priceCents: 0 })
  })
})
