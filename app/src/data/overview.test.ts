import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addPayment, createClient } from './clients'
import { initData, listExercises } from './core'
import { CoachDb, db, switchDatabase } from './db'
import { coachOverview } from './overview'
import { dayOfDate, getMissed, mondayOfDay, savePlan, textOfDay } from './plans'
import { saveRoutine } from './routines'
import { finishWorkout, getActiveWorkout, setCompleted, startWorkout, updateWorkout } from './workouts'

let n = 0
let selfId: string
beforeEach(async () => {
  switchDatabase(new CoachDb('overview-' + ++n))
  selfId = (await initData()).selfId
})

const DAY = 86_400_000

async function routine(clientId: string, name = 'A') {
  const ex = (await listExercises({ query: 'Drep s činkou' }))[0]
  return saveRoutine({
    client_id: clientId,
    folder_id: null,
    name,
    notes: '',
    exercises: [{ exercise_id: ex.id, rest_seconds: null, notes: '', sets: [{ set_type: 'normal', target_weight_kg: 60, target_reps_min: 5, target_reps_max: 5, target_duration_s: null }] }],
  })
}

/** One finished workout from a routine; `daysAgo` moves it into the past. */
async function train(clientId: string, routineId: string | null, daysAgo = 0, charge = true) {
  const id = await startWorkout(clientId, routineId)
  if (!routineId) throw new Error('needs a routine')
  await setCompleted((await getActiveWorkout())!.exercises[0].sets[0].id, true)
  await finishWorkout(id, { title: 'T', notes: '', charge })
  if (daysAgo > 0) {
    const w = (await db.workouts.get(id))!
    await updateWorkout(id, { title: 'T', notes: '', started_at: w.started_at - daysAgo * DAY, duration_ms: 60_000, price_cents: w.price_cents })
  }
  return id
}

const today = () => dayOfDate(new Date())
const thisMonday = () => mondayOfDay(today())
const weekdayToday = () => ((((today() + 3) % 7) + 7) % 7) + 1

describe('coach overview', () => {
  it('is empty without clients and leaves your own profile out', async () => {
    const r = await routine(selfId)
    await train(selfId, r)
    expect(await coachOverview()).toEqual({ today: [], attention: [], activeClients: 0, sessions7: 0, sessions30: 0, paid30Cents: 0, owedCents: 0 })
  })

  it('counts sessions, payments and active clients of the last 7 and 30 days', async () => {
    const a = await createClient({ name: 'Anna', session_price_cents: 2000 })
    const b = await createClient({ name: 'Boris', session_price_cents: 2000 })
    const ra = await routine(a)
    const rb = await routine(b)
    await addPayment(a, { amount_cents: 20000 })
    await addPayment(b, { amount_cents: 10000, paid_at: Date.now() - 10 * DAY })
    await addPayment(b, { amount_cents: 5000, paid_at: Date.now() - 40 * DAY }) // too old
    await addPayment(b, { amount_cents: -1000 }) // write-off
    await train(a, ra)
    await train(a, ra, 3)
    await train(b, rb, 10)
    await train(b, rb, 45)
    const o = await coachOverview()
    expect(o.activeClients).toBe(2)
    expect(o.sessions7).toBe(2)
    expect(o.sessions30).toBe(3)
    expect(o.paid30Cents).toBe(20000 + 10000 - 1000)
  })

  it('does not count archived clients', async () => {
    const a = await createClient({ name: 'Anna' })
    const ra = await routine(a)
    await train(a, ra)
    const { archiveClient } = await import('./clients')
    await archiveClient(a, true)
    const o = await coachOverview()
    expect(o.activeClients).toBe(0)
    expect(o.sessions7).toBe(0)
  })
})

describe('who needs attention', () => {
  it('reports a debt, no credit left and one session left, worst first', async () => {
    const owes = await createClient({ name: 'Dlžník', session_price_cents: 2000 })
    const none = await createClient({ name: 'Nula', session_price_cents: 2000 })
    const low = await createClient({ name: 'Jedna', session_price_cents: 2000 })
    const fine = await createClient({ name: 'Dosť', session_price_cents: 2000 })
    await addPayment(owes, { amount_cents: 2000 })
    await addPayment(none, { amount_cents: 2000 })
    await addPayment(low, { amount_cents: 4000 })
    await addPayment(fine, { amount_cents: 10000 })
    for (const [c, times] of [[owes, 2], [none, 1], [low, 1], [fine, 1]] as const) {
      const r = await routine(c)
      for (let i = 0; i < times; i++) await train(c, r)
    }
    const o = await coachOverview()
    expect(o.attention.map((a) => [a.client.name, a.reasons.map((r) => r.kind)])).toEqual([
      ['Dlžník', ['owes']],
      ['Nula', ['no_credit']],
      ['Jedna', ['low']],
    ])
    expect(o.attention[0].reasons[0]).toEqual({ kind: 'owes', cents: 2000 })
    expect(o.owedCents).toBe(2000)
  })

  it('leaves a client without a price alone, and asks a new client with a price for the first payment', async () => {
    await createClient({ name: 'Bez ceny' })
    await createClient({ name: 'Nový', session_price_cents: 2000 })
    const o = await coachOverview()
    expect(o.attention.map((a) => [a.client.name, a.reasons.map((r) => r.kind)])).toEqual([['Nový', ['no_credit']]])
  })

  it('flags a client who trained before but not for two weeks', async () => {
    const a = await createClient({ name: 'Anna' })
    const b = await createClient({ name: 'Boris' })
    await train(a, await routine(a), 20, false)
    await train(b, await routine(b), 14, false) // exactly two weeks is not yet quiet
    const o = await coachOverview()
    expect(o.attention).toHaveLength(1)
    expect(o.attention[0].client.name).toBe('Anna')
    expect(o.attention[0].reasons).toEqual([{ kind: 'quiet', days: 20 }])
  })

  it('flags planned sessions of the last 7 days that were not trained, but never today', async () => {
    const a = await createClient({ name: 'Anna' })
    const r = await routine(a)
    const mon = thisMonday()
    // Mondays of the last and this week: yesterday-or-earlier sessions are missed unless trained
    await savePlan({
      client_id: a,
      name: 'P',
      weeks: 3,
      start_date: textOfDay(mon - 7),
      notes: '',
      items: [
        { week: 1, weekday: 1, routine_id: r }, // Monday last week
        { week: 2, weekday: weekdayToday(), routine_id: r }, // today
        { week: 3, weekday: 1, routine_id: r }, // Monday next week
      ],
    })
    const missed = await getMissed(a, today())
    // Monday last week is 7 + (weekday-1) days back: only inside the window when today is Monday to... check the rule itself
    const daysBack = today() - (mon - 7)
    expect(missed.length).toBe(daysBack <= 7 ? 1 : 0)
    expect(missed.every((m) => m.day < today())).toBe(true)
  })

  it('a planned session that was trained that day is not missed', async () => {
    const a = await createClient({ name: 'Anna' })
    const r = await routine(a)
    const day = today() - 2
    const weekday = ((((day + 3) % 7) + 7) % 7) + 1
    await savePlan({ client_id: a, name: 'P', weeks: 8, start_date: textOfDay(mondayOfDay(day)), notes: '', items: [{ week: 1, weekday, routine_id: r }] })
    expect(await getMissed(a, today())).toHaveLength(1)
    await train(a, r, 2)
    expect(await getMissed(a, today())).toHaveLength(0)
  })

  it('shows a missed session in the overview together with a credit reason', async () => {
    const a = await createClient({ name: 'Anna', session_price_cents: 2000 })
    const r = await routine(a)
    const day = today() - 3
    const weekday = ((((day + 3) % 7) + 7) % 7) + 1
    await savePlan({ client_id: a, name: 'P', weeks: 8, start_date: textOfDay(mondayOfDay(day)), notes: '', items: [{ week: 1, weekday, routine_id: r }] })
    await addPayment(a, { amount_cents: 2000 })
    await train(a, r, 1)
    const o = await coachOverview()
    expect(o.attention[0].reasons.map((x) => x.kind)).toEqual(['no_credit', 'missed'])
  })
})

describe('trains today', () => {
  it('lists the planned sessions of all clients and puts the finished ones last', async () => {
    const a = await createClient({ name: 'Anna' })
    const b = await createClient({ name: 'Boris' })
    const ra = await routine(a, 'Drep A')
    const rb = await routine(b, 'Tlak B')
    for (const [c, r] of [[a, ra], [b, rb]] as const)
      await savePlan({ client_id: c, name: 'P', weeks: 4, start_date: textOfDay(thisMonday()), notes: '', items: [{ week: 1, weekday: weekdayToday(), routine_id: r }] })
    await train(a, ra)
    const o = await coachOverview()
    expect(o.today.map((t) => [t.client.name, t.session.routine_name, t.session.done])).toEqual([
      ['Boris', 'Tlak B', false],
      ['Anna', 'Drep A', true],
    ])
  })
})
