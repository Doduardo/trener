import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { archiveClient, createClient, eraseClient } from './clients'
import { initData, listExercises } from './core'
import { CoachDb, db, switchDatabase } from './db'
import {
  copyPlanToClients,
  dayOfDate,
  dayOfItem,
  dayOfText,
  deletePlan,
  getAgenda,
  getPlan,
  listPlans,
  mondayOfDay,
  planStatus,
  savePlan,
  textOfDay,
  weekdayOfDay,
} from './plans'
import type { PlanDraft } from './plans'
import { deleteRoutine, getRoutine, saveRoutine } from './routines'
import { finishWorkout, getActiveWorkout, setCompleted, startWorkout } from './workouts'

let n = 0
let selfId: string

beforeEach(async () => {
  switchDatabase(new CoachDb('plans-' + ++n))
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

const MON = '2026-12-07' // a Monday
const day = (text: string) => dayOfText(text)!

function draft(clientId: string, items: PlanDraft['items'], extra: Partial<PlanDraft> = {}): PlanDraft {
  return { client_id: clientId, name: 'Sila 4 týždne', weeks: 4, start_date: MON, notes: '', items, ...extra }
}

describe('calendar days', () => {
  it('turns dates into day numbers and back, and rejects impossible dates', () => {
    expect(textOfDay(day('2026-12-07'))).toBe('2026-12-07')
    expect(dayOfText('2026-02-31')).toBeNull()
    expect(dayOfText('7.12.2026')).toBeNull()
    expect(dayOfDate(new Date(2026, 11, 7, 23, 59))).toBe(day('2026-12-07'))
  })

  it('knows the weekday and that week 1 starts on the Monday of the start date', () => {
    expect(weekdayOfDay(day('2026-12-07'))).toBe(1)
    expect(weekdayOfDay(day('2026-12-13'))).toBe(7)
    expect(weekdayOfDay(day('1970-01-01'))).toBe(4) // a Thursday
    expect(textOfDay(mondayOfDay(day('2026-12-10')))).toBe('2026-12-07') // started on a Thursday
    expect(textOfDay(dayOfItem({ start_date: '2026-12-10' }, { week: 2, weekday: 3 })!)).toBe('2026-12-16')
    expect(dayOfItem({ start_date: null }, { week: 1, weekday: 1 })).toBeNull()
  })

  it('reports where a plan stands on a given day', () => {
    const p = { start_date: MON, weeks: 2 }
    expect(planStatus({ start_date: null, weeks: 2 }, day(MON))).toEqual({ status: 'unscheduled', week: null })
    expect(planStatus(p, day('2026-12-06'))).toEqual({ status: 'upcoming', week: null })
    expect(planStatus(p, day('2026-12-07'))).toEqual({ status: 'running', week: 1 })
    expect(planStatus(p, day('2026-12-20'))).toEqual({ status: 'running', week: 2 })
    expect(planStatus(p, day('2026-12-21'))).toEqual({ status: 'finished', week: null })
  })
})

describe('saving plans', () => {
  it('saves a plan with its sessions and reads it back', async () => {
    const c = await createClient({ name: 'Anna' })
    const r = await routine(c, 'A')
    const id = await savePlan(draft(c, [{ week: 1, weekday: 1, routine_id: r }, { week: 2, weekday: 3, routine_id: r }], { notes: ' Pomaly ' }))
    const got = (await getPlan(id))!
    expect(got).toMatchObject({ name: 'Sila 4 týždne', weeks: 4, start_date: MON, notes: 'Pomaly', client_id: c })
    expect(got.items).toHaveLength(2)
    const list = await listPlans(c, day('2026-12-10'))
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ sessions: 2, status: 'running', week: 1 })
  })

  it('replaces the sessions when saved again, and keeps one plan', async () => {
    const c = await createClient({ name: 'Anna' })
    const a = await routine(c, 'A')
    const b = await routine(c, 'B')
    const id = await savePlan(draft(c, [{ week: 1, weekday: 1, routine_id: a }]))
    await savePlan({ ...(await getPlan(id))!, name: 'Nový názov', items: [{ week: 1, weekday: 2, routine_id: b }, { week: 4, weekday: 5, routine_id: b }] })
    const got = (await getPlan(id))!
    expect(got.name).toBe('Nový názov')
    expect(got.items.map((i) => [i.week, i.weekday, i.routine_id])).toEqual([[1, 2, b], [4, 5, b]])
    expect(await db.plans.count()).toBe(1)
    expect(await db.plan_items.count()).toBe(2)
  })

  it('refuses bad input and changes nothing', async () => {
    const c = await createClient({ name: 'Anna' })
    const other = await createClient({ name: 'Boris' })
    const mine = await routine(c, 'A')
    const theirs = await routine(other, 'B')
    const bad: [Partial<PlanDraft>, string][] = [
      [{ name: '  ' }, 'name_required'],
      [{ weeks: 0 }, 'bad_weeks'],
      [{ weeks: 53 }, 'bad_weeks'],
      [{ weeks: 1.5 }, 'bad_weeks'],
      [{ start_date: '2026-13-01' }, 'bad_date'],
      [{ items: [{ week: 5, weekday: 1, routine_id: mine }] }, 'bad_item'],
      [{ items: [{ week: 1, weekday: 8, routine_id: mine }] }, 'bad_item'],
      [{ items: [{ week: 1, weekday: 1, routine_id: mine }, { week: 1, weekday: 1, routine_id: mine }] }, 'duplicate'],
      [{ items: [{ week: 1, weekday: 1, routine_id: theirs }] }, 'bad_routine'],
      [{ items: [{ week: 1, weekday: 1, routine_id: 'nope' }] }, 'bad_routine'],
      [{ client_id: 'nobody' }, 'no_client'],
    ]
    for (const [patch, code] of bad) await expect(savePlan(draft(c, [], patch))).rejects.toMatchObject({ code })
    expect(await db.plans.count()).toBe(0)
    const id = await savePlan(draft(c, []))
    await expect(savePlan({ ...draft(other, []), id })).rejects.toMatchObject({ code: 'wrong_client' })
    await expect(savePlan({ ...draft(c, []), id: 'nope' })).rejects.toMatchObject({ code: 'not_found' })
  })

  it('allows two routines on one day, an unscheduled plan, and deleting a plan', async () => {
    const c = await createClient({ name: 'Anna' })
    const a = await routine(c, 'A')
    const b = await routine(c, 'B')
    const id = await savePlan(draft(c, [{ week: 1, weekday: 1, routine_id: a }, { week: 1, weekday: 1, routine_id: b }], { start_date: null }))
    expect((await listPlans(c))[0].status).toBe('unscheduled')
    await deletePlan(id)
    expect(await db.plans.count()).toBe(0)
    expect(await db.plan_items.count()).toBe(0)
    expect(await getRoutine(a)).not.toBeNull() // the routines stay
  })

  it('deleting a routine takes it out of the plans that used it', async () => {
    const c = await createClient({ name: 'Anna' })
    const a = await routine(c, 'A')
    const b = await routine(c, 'B')
    const id = await savePlan(draft(c, [{ week: 1, weekday: 1, routine_id: a }, { week: 2, weekday: 1, routine_id: b }]))
    await deleteRoutine(a)
    expect((await getPlan(id))!.items.map((i) => i.routine_id)).toEqual([b])
  })
})

describe('what is planned today', () => {
  async function setup() {
    const c = await createClient({ name: 'Anna' })
    const a = await routine(c, 'Drep A')
    const b = await routine(c, 'Tlak B')
    await savePlan(
      draft(c, [
        { week: 1, weekday: 1, routine_id: a }, // Mon 7 Dec
        { week: 1, weekday: 3, routine_id: b }, // Wed 9 Dec
        { week: 2, weekday: 1, routine_id: a }, // Mon 14 Dec
      ]),
    )
    return { c, a, b }
  }

  it('lists today and the next planned day', async () => {
    const { c, b } = await setup()
    const ag = await getAgenda(c, day('2026-12-07'))
    expect(ag.today.map((s) => s.routine_name)).toEqual(['Drep A'])
    expect(ag.next).toMatchObject({ day: day('2026-12-09') })
    expect(ag.next!.sessions.map((s) => s.routine_id)).toEqual([b])
    const rest = await getAgenda(c, day('2026-12-08'))
    expect(rest.today).toEqual([])
    expect(textOfDay(rest.next!.day)).toBe('2026-12-09')
  })

  it('has nothing before the plan or after its last planned day', async () => {
    const { c } = await setup()
    expect((await getAgenda(c, day('2026-12-01'))).today).toEqual([])
    expect((await getAgenda(c, day('2026-12-01'))).next).not.toBeNull() // the plan is coming
    const after = await getAgenda(c, day('2026-12-15'))
    expect(after.today).toEqual([])
    expect(after.next).toBeNull()
  })

  it('ignores plans without a start date', async () => {
    const c = await createClient({ name: 'Anna' })
    const a = await routine(c, 'A')
    await savePlan(draft(c, [{ week: 1, weekday: 1, routine_id: a }], { start_date: null }))
    expect(await getAgenda(c, day(MON))).toEqual({ today: [], next: null })
  })

  it('marks a session done once a workout of that routine was finished that day', async () => {
    const { c, a } = await setup()
    const today = dayOfDate(new Date())
    // move the plan so that today is its Monday of week 1: shift the start to this week's Monday
    const plan = (await listPlans(c))[0].plan
    await savePlan({ ...(await getPlan(plan.id))!, start_date: textOfDay(mondayOfDay(today)), items: [{ week: 1, weekday: ((((today + 3) % 7) + 7) % 7) + 1, routine_id: a }] })
    expect((await getAgenda(c, today)).today.map((s) => s.done)).toEqual([false])
    const w = await startWorkout(c, a)
    await setCompleted((await getActiveWorkout())!.exercises[0].sets[0].id, true)
    await finishWorkout(w, { title: 'x', notes: '', charge: false })
    expect((await getAgenda(c, today)).today.map((s) => s.done)).toEqual([true])
  })

  it('belongs to one client: another client sees nothing', async () => {
    const { c } = await setup()
    const other = await createClient({ name: 'Boris' })
    expect(await getAgenda(other, day('2026-12-07'))).toEqual({ today: [], next: null })
    expect(await getAgenda(selfId, day('2026-12-07'))).toEqual({ today: [], next: null })
    expect((await listPlans(other)).length).toBe(0)
    expect((await listPlans(c)).length).toBe(1)
  })
})

describe('copying a plan to clients', () => {
  it('gives each client their own plan with their own copies of the routines', async () => {
    const c = await createClient({ name: 'Anna' })
    const b = await createClient({ name: 'Boris' })
    const d = await createClient({ name: 'Dana' })
    const r1 = await routine(c, 'A')
    const r2 = await routine(c, 'B')
    const src = await savePlan(draft(c, [{ week: 1, weekday: 1, routine_id: r1 }, { week: 2, weekday: 1, routine_id: r1 }, { week: 1, weekday: 4, routine_id: r2 }]))
    const ids = await copyPlanToClients(src, [b, d, d, c], '2027-01-04')
    expect(ids).toHaveLength(2)
    for (const [i, client] of [b, d].entries()) {
      const copy = (await getPlan(ids[i]))!
      expect(copy).toMatchObject({ client_id: client, name: 'Sila 4 týždne', weeks: 4, start_date: '2027-01-04' })
      expect(copy.items).toHaveLength(3)
      const used = new Set(copy.items.map((x) => x.routine_id))
      expect(used.size).toBe(2) // two routines, each copied once
      for (const rid of used) expect((await getRoutine(rid))!.client_id).toBe(client)
      expect(copy.items.some((x) => x.routine_id === r1 || x.routine_id === r2)).toBe(false)
    }
    // the source is untouched, and the new routines exist only once per client
    expect((await getPlan(src))!.items.every((x) => x.routine_id === r1 || x.routine_id === r2)).toBe(true)
    expect(await db.routines.count()).toBe(2 + 4)
  })

  it('keeps no start date unless one is given, and changing one copy leaves the others alone', async () => {
    const c = await createClient({ name: 'Anna' })
    const b = await createClient({ name: 'Boris' })
    const r = await routine(c, 'A')
    const src = await savePlan(draft(c, [{ week: 1, weekday: 1, routine_id: r }]))
    const [copy] = await copyPlanToClients(src, [b])
    expect((await getPlan(copy))!.start_date).toBeNull()
    await savePlan({ ...(await getPlan(copy))!, name: 'Boris plán', items: [] })
    expect((await getPlan(src))!.name).toBe('Sila 4 týždne')
    expect((await getPlan(src))!.items).toHaveLength(1)
  })

  it('is all or nothing', async () => {
    const c = await createClient({ name: 'Anna' })
    const b = await createClient({ name: 'Boris' })
    const old = await createClient({ name: 'Stary' })
    await archiveClient(old, true)
    const r = await routine(c, 'A')
    const src = await savePlan(draft(c, [{ week: 1, weekday: 1, routine_id: r }]))
    await expect(copyPlanToClients(src, [])).rejects.toMatchObject({ code: 'no_clients' })
    await expect(copyPlanToClients(src, [c])).rejects.toMatchObject({ code: 'no_clients' })
    await expect(copyPlanToClients(src, [b, old])).rejects.toMatchObject({ code: 'no_client' })
    await expect(copyPlanToClients(src, [b], '2027-02-30')).rejects.toMatchObject({ code: 'bad_date' })
    await expect(copyPlanToClients('nope', [b])).rejects.toMatchObject({ code: 'not_found' })
    expect(await db.plans.count()).toBe(1)
    expect(await db.routines.count()).toBe(1)
    expect(await db.plan_items.count()).toBe(1)
  })
})

describe('plans and erasing a client', () => {
  it('erasing a client removes their plans and sessions only', async () => {
    const a = await createClient({ name: 'Anna' })
    const b = await createClient({ name: 'Boris' })
    await savePlan(draft(a, [{ week: 1, weekday: 1, routine_id: await routine(a, 'A') }]))
    await savePlan(draft(b, [{ week: 1, weekday: 1, routine_id: await routine(b, 'B') }]))
    await eraseClient(a)
    expect((await db.plans.toArray()).map((p) => p.client_id)).toEqual([b])
    expect(await db.plan_items.count()).toBe(1)
  })
})

describe('plan from history', () => {
  it('puts each routine on the weekday it was most often trained, for every week, without a start date', async () => {
    const { planFromHistory } = await import('./plans')
    const client = await createClient({ name: 'Hist' })
    const mk = (name: string) => routine(client, name)
    const a = await mk('Fullbody A')
    const b = await mk('Fullbody B')
    const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 17).getTime()
    const add = (id: string, title: string, t: number) => db.workouts.add({ id, client_id: client, routine_id: null, title, notes: '', status: 'done', price_cents: 0, started_at: t, ended_at: t + 1, rest_ends_at: null, created_at: 1, updated_at: 1 })
    // Mondays: A, Wednesdays: B (one B on a Thursday), all within eight weeks; one very old A on a Friday is ignored
    await add('w1', 'Fullbody A', at(2026, 6, 1))
    await add('w2', 'Fullbody B', at(2026, 6, 3))
    await add('w3', 'Fullbody A', at(2026, 6, 8))
    await add('w4', 'Fullbody B', at(2026, 6, 10))
    await add('w5', 'Fullbody B', at(2026, 6, 18))
    await add('w6', 'Fullbody A', at(2025, 1, 3))
    const id = await planFromHistory(client, 3)
    const plan = await getPlan(id)
    expect(plan).toMatchObject({ weeks: 3, start_date: null })
    const byRoutine = (r: string) => plan!.items.filter((i) => i.routine_id === r)
    expect(byRoutine(a).map((i) => [i.week, i.weekday])).toEqual([[1, 1], [2, 1], [3, 1]])
    expect(byRoutine(b).map((i) => [i.week, i.weekday])).toEqual([[1, 3], [2, 3], [3, 3]])
  })
  it('says so when there is nothing to base it on', async () => {
    const { planFromHistory } = await import('./plans')
    const client = await createClient({ name: 'Empty' })
    await expect(planFromHistory(client)).rejects.toThrow(/no finished workouts/)
  })
})
