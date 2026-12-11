import { db, newId, now } from './db'
import type { Plan, PlanItem } from './types'
import { getRoutine, ROUTINE_TABLES, saveRoutine } from './routines'
import { t } from '../i18n'

/** Thrown for problems the screen should explain in words. `code` is stable. */
export class PlanError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export const MAX_WEEKS = 52
/** 1 = Monday … 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7

export interface PlanItemDraft {
  week: number
  weekday: number
  routine_id: string
}

export interface PlanDraft {
  id?: string
  client_id: string
  name: string
  weeks: number
  /** Local calendar date yyyy-mm-dd, or null while the plan is not scheduled. */
  start_date: string | null
  notes: string
  items: PlanItemDraft[]
}

// ---------- calendar days ----------
// A day is a whole number: days since 1970-01-01 of the calendar date, so daylight saving never shifts it.

export function dayOfDate(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
}

export function dayOfText(text: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const ms = Date.UTC(y, mo - 1, d)
  const back = new Date(ms)
  // reject 2026-02-31 and the like
  return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d ? ms / 86_400_000 : null
}

export const textOfDay = (day: number): string => new Date(day * 86_400_000).toISOString().slice(0, 10)

/** 1 = Monday … 7 = Sunday. */
export const weekdayOfDay = (day: number): Weekday => ((((day + 3) % 7) + 7) % 7) + 1 as Weekday

/** Week 1 starts on the Monday of the week that contains the start date. */
export const mondayOfDay = (day: number): number => day - (weekdayOfDay(day) - 1)

/** The calendar day a plan item falls on, null while the plan has no start date. */
export function dayOfItem(plan: { start_date: string | null }, item: { week: number; weekday: number }): number | null {
  const start = plan.start_date ? dayOfText(plan.start_date) : null
  return start == null ? null : mondayOfDay(start) + (item.week - 1) * 7 + (item.weekday - 1)
}

export type PlanStatus = 'unscheduled' | 'upcoming' | 'running' | 'finished'

export function planStatus(plan: { start_date: string | null; weeks: number }, today: number): { status: PlanStatus; week: number | null } {
  const start = plan.start_date ? dayOfText(plan.start_date) : null
  if (start == null) return { status: 'unscheduled', week: null }
  const first = mondayOfDay(start)
  if (today < first) return { status: 'upcoming', week: null }
  const week = Math.floor((today - first) / 7) + 1
  return week > plan.weeks ? { status: 'finished', week: null } : { status: 'running', week }
}

// The only index on plan items is [plan_id+week+weekday], so a plan's items are always read as a range of it
const itemsOf = (planId: string) => db.plan_items.where('[plan_id+week+weekday]').between([planId, 0, 0], [planId, MAX_WEEKS + 1, 8])

// ---------- reading ----------

export interface PlanSummary {
  plan: Plan
  sessions: number
  status: PlanStatus
  week: number | null
}

export async function listPlans(clientId: string, today = dayOfDate(new Date())): Promise<PlanSummary[]> {
  const plans = await db.plans.where('client_id').equals(clientId).toArray()
  const out = await Promise.all(
    plans.map(async (plan) => ({
      plan,
      sessions: await itemsOf(plan.id).count(),
      ...planStatus(plan, today),
    })),
  )
  const order: Record<PlanStatus, number> = { running: 0, upcoming: 1, unscheduled: 2, finished: 3 }
  return out.sort((a, b) => order[a.status] - order[b.status] || b.plan.created_at - a.plan.created_at)
}

export async function getPlan(id: string): Promise<PlanDraft | null> {
  const plan = await db.plans.get(id)
  if (!plan || !plan.client_id) return null
  const items = await itemsOf(id).toArray()
  return {
    id: plan.id,
    client_id: plan.client_id,
    name: plan.name,
    weeks: plan.weeks,
    start_date: plan.start_date,
    notes: plan.notes,
    items: items.map((i) => ({ week: i.week, weekday: i.weekday, routine_id: i.routine_id })),
  }
}

// ---------- writing ----------

function validate(draft: PlanDraft): string {
  const name = draft.name.trim()
  if (!name) throw new PlanError('name_required', 'A plan needs a name')
  if (!Number.isInteger(draft.weeks) || draft.weeks < 1 || draft.weeks > MAX_WEEKS)
    throw new PlanError('bad_weeks', 'A plan lasts 1 to ' + MAX_WEEKS + ' weeks')
  if (draft.start_date != null && dayOfText(draft.start_date) == null) throw new PlanError('bad_date', 'That is not a date')
  const seen = new Set<string>()
  for (const i of draft.items) {
    if (!Number.isInteger(i.week) || i.week < 1 || i.week > draft.weeks) throw new PlanError('bad_item', 'A session lies outside the plan')
    if (!Number.isInteger(i.weekday) || i.weekday < 1 || i.weekday > 7) throw new PlanError('bad_item', 'A session lies on no weekday')
    const key = i.week + '/' + i.weekday + '/' + i.routine_id
    if (seen.has(key)) throw new PlanError('duplicate', 'The same routine is on one day twice')
    seen.add(key)
  }
  return name
}

/** Create or replace a plan with all of its sessions. Every routine must belong to the plan's client. Returns its id. */
export async function savePlan(draft: PlanDraft): Promise<string> {
  const name = validate(draft)
  return db.transaction('rw', [db.plans, db.plan_items, db.routines, db.clients], async () => {
    if (!(await db.clients.get(draft.client_id))) throw new PlanError('no_client', 'No such client')
    for (const rid of new Set(draft.items.map((i) => i.routine_id))) {
      const r = await db.routines.get(rid)
      if (!r || r.client_id !== draft.client_id) throw new PlanError('bad_routine', 'A routine does not belong to this client')
    }
    const t = now()
    let id = draft.id
    if (id) {
      const old = await db.plans.get(id)
      if (!old) throw new PlanError('not_found', 'No such plan')
      if (old.client_id !== draft.client_id) throw new PlanError('wrong_client', 'The plan belongs to another client')
      await itemsOf(id).delete()
      await db.plans.update(id, { name, weeks: draft.weeks, start_date: draft.start_date, notes: draft.notes.trim(), updated_at: t })
    } else {
      id = newId()
      await db.plans.add({ id, client_id: draft.client_id, name, weeks: draft.weeks, start_date: draft.start_date, notes: draft.notes.trim(), created_at: t, updated_at: t })
    }
    const items: PlanItem[] = draft.items.map((i) => ({ id: newId(), plan_id: id!, routine_id: i.routine_id, week: i.week, weekday: i.weekday }))
    await db.plan_items.bulkAdd(items)
    return id
  })
}

/** One workout on one day, scheduled by itself: a plan of a single session, kept apart from the programmes. Returns its id. */
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** "17:30" or nothing; anything else is refused. */
function cleanTime(time: string | undefined): string | undefined {
  if (time === undefined) return undefined
  if (time !== '' && !TIME.test(time)) throw new PlanError('bad_time', 'That is not a time')
  return time
}

export async function scheduleSession(clientId: string, routineId: string, date: string, time = ''): Promise<string> {
  const day = dayOfText(date)
  if (day == null) throw new PlanError('bad_date', 'That is not a date')
  const at = cleanTime(time)
  return db.transaction('rw', [db.plans, db.plan_items, db.routines, db.clients], async () => {
    const client = await db.clients.get(clientId)
    if (!client || client.archived) throw new PlanError('no_client', 'No such client')
    const routine = await db.routines.get(routineId)
    if (!routine || routine.client_id !== clientId) throw new PlanError('bad_routine', 'The routine does not belong to this client')
    const t = now()
    const id = newId()
    await db.plans.add({ id, client_id: clientId, name: routine.name, weeks: 1, start_date: date, notes: '', single: true, ...(at ? { time: at } : {}), created_at: t, updated_at: t })
    await db.plan_items.add({ id: newId(), plan_id: id, routine_id: routineId, week: 1, weekday: weekdayOfDay(day) })
    return id
  })
}

/** Move a scheduled workout to another day, and optionally to another routine of the same client. */
export async function rescheduleSession(planId: string, date: string, routineId?: string, time?: string): Promise<void> {
  const day = dayOfText(date)
  if (day == null) throw new PlanError('bad_date', 'That is not a date')
  const at = cleanTime(time)
  await db.transaction('rw', [db.plans, db.plan_items, db.routines], async () => {
    const plan = await db.plans.get(planId)
    if (!plan || plan.single !== true) throw new PlanError('not_found', 'No such scheduled workout')
    const item = await itemsOf(planId).first()
    if (!item) throw new PlanError('not_found', 'No such scheduled workout')
    const rid = routineId ?? item.routine_id
    const routine = await db.routines.get(rid)
    if (!routine || routine.client_id !== plan.client_id) throw new PlanError('bad_routine', 'The routine does not belong to this client')
    // Written whole, not patched: screens that watch the plan and its day then see the change at once
    const { time: oldTime, ...rest } = plan
    const keep = at === undefined ? oldTime : at
    await db.plans.put({ ...rest, ...(keep ? { time: keep } : {}), name: routine.name, start_date: date, updated_at: now() })
    await db.plan_items.delete(item.id)
    await db.plan_items.add({ id: newId(), plan_id: planId, routine_id: rid, week: 1, weekday: weekdayOfDay(day) })
  })
}

export interface UpcomingSession extends PlannedSession {
  client_id: string
}

/** Everything planned for one client from one day to another, both included, earliest first. Single workouts and plans alike. */
export function listSessions(clientId: string, from: number, to: number): Promise<UpcomingSession[]> {
  // One read transaction: a screen that watches this then sees every change to the plans, however many reads it takes
  return db.transaction('r', [db.plans, db.plan_items, db.routines], async () => {
    const plans = (await db.plans.where('client_id').equals(clientId).toArray()).filter((p) => p.start_date)
    const out: UpcomingSession[] = []
    for (const plan of plans) {
      for (const item of await itemsOf(plan.id).toArray()) {
        const day = dayOfItem(plan, item)
        if (day == null || day < from || day > to) continue
        const routine = await db.routines.get(item.routine_id)
        if (!routine) continue
        out.push({ client_id: clientId, plan_id: plan.id, plan_name: plan.name, routine_id: routine.id, routine_name: routine.name, week: item.week, weekday: item.weekday, day, done: false, single: plan.single === true, time: plan.single === true ? (plan.time ?? null) : null })
      }
    }
    return out.sort((a, b) => a.day - b.day || (a.time ?? '99').localeCompare(b.time ?? '99') || a.routine_name.localeCompare(b.routine_name, 'sk'))
  })
}

export async function deletePlan(id: string): Promise<void> {
  await db.transaction('rw', [db.plans, db.plan_items], async () => {
    await itemsOf(id).delete()
    await db.plans.delete(id)
  })
}

/**
 * Give each chosen client their own copy of a plan, together with copies of the routines it uses (each
 * routine once per client). The copy gets the given start date, or none. All or nothing. Returns the new plan ids.
 */
export async function copyPlanToClients(planId: string, clientIds: string[], startDate: string | null = null): Promise<string[]> {
  const source = await getPlan(planId)
  if (!source) throw new PlanError('not_found', 'No such plan')
  const targets = [...new Set(clientIds)].filter((c) => c !== source.client_id)
  if (targets.length === 0) throw new PlanError('no_clients', 'Pick at least one client')
  if (startDate != null && dayOfText(startDate) == null) throw new PlanError('bad_date', 'That is not a date')
  return db.transaction('rw', [...ROUTINE_TABLES(), db.plans], async () => {
    const ids: string[] = []
    for (const clientId of targets) {
      const c = await db.clients.get(clientId)
      if (!c || c.archived) throw new PlanError('no_client', 'No such client')
      const mapped = new Map<string, string>()
      for (const rid of new Set(source.items.map((i) => i.routine_id))) {
        const routine = await getRoutine(rid)
        if (!routine) throw new PlanError('bad_routine', 'A routine of the plan is missing')
        mapped.set(rid, await saveRoutine({ ...routine, id: undefined, client_id: clientId, folder_id: null }))
      }
      ids.push(
        await savePlan({
          ...source,
          id: undefined,
          client_id: clientId,
          start_date: startDate,
          items: source.items.map((i) => ({ ...i, routine_id: mapped.get(i.routine_id)! })),
        }),
      )
    }
    return ids
  })
}

// ---------- what is planned ----------

/** Local midnight to local midnight of a calendar day, as epoch ms. */
function dayBounds(day: number): [number, number] {
  const d = new Date(day * 86_400_000)
  return [new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime(), new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1).getTime()]
}

/** Routines the client finished a workout of, on that calendar day. */
async function routinesFinishedOn(clientId: string, day: number): Promise<Set<string>> {
  const [from, to] = dayBounds(day)
  const done = await db.workouts.where('[client_id+started_at]').between([clientId, from], [clientId, to], true, false).toArray()
  return new Set(done.filter((w) => w.status === 'done' && w.routine_id).map((w) => w.routine_id!))
}

/** Planned sessions of the last `days` days before today that were not trained. Today is never counted: it is not over. */
export async function getMissed(clientId: string, today = dayOfDate(new Date()), days = 7): Promise<PlannedSession[]> {
  const plans = (await db.plans.where('client_id').equals(clientId).toArray()).filter((p) => p.start_date)
  const out: PlannedSession[] = []
  const finished = new Map<number, Set<string>>()
  for (const plan of plans) {
    for (const item of await itemsOf(plan.id).toArray()) {
      const day = dayOfItem(plan, item)
      if (day == null || day >= today || day < today - days) continue
      const routine = await db.routines.get(item.routine_id)
      if (!routine) continue
      if (!finished.has(day)) finished.set(day, await routinesFinishedOn(clientId, day))
      if (!finished.get(day)!.has(routine.id))
        out.push({ plan_id: plan.id, plan_name: plan.name, routine_id: routine.id, routine_name: routine.name, week: item.week, weekday: item.weekday, day, done: false, single: plan.single === true, time: plan.single === true ? (plan.time ?? null) : null })
    }
  }
  return out.sort((a, b) => a.day - b.day)
}


export interface PlannedSession {
  plan_id: string
  plan_name: string
  routine_id: string
  routine_name: string
  week: number
  weekday: number
  day: number
  /** A finished workout of this routine exists on that day. */
  done: boolean
  /** Scheduled by itself for that day, not part of a multi-week plan. */
  single: boolean
  /** "HH:MM" start of a single workout, null when it has no particular time. */
  time: string | null
}

export interface Agenda {
  today: PlannedSession[]
  /** The next day after today with something planned. */
  next: { day: number; sessions: PlannedSession[] } | null
}

/** What a client is meant to train today and on the next planned day, from every scheduled plan. */
export async function getAgenda(clientId: string, today = dayOfDate(new Date())): Promise<Agenda> {
  const plans = (await db.plans.where('client_id').equals(clientId).toArray()).filter((p) => p.start_date)
  const sessions: PlannedSession[] = []
  for (const plan of plans) {
    const items = await itemsOf(plan.id).toArray()
    for (const item of items) {
      const day = dayOfItem(plan, item)
      if (day == null || day < today) continue
      const routine = await db.routines.get(item.routine_id)
      if (!routine) continue
      sessions.push({ plan_id: plan.id, plan_name: plan.name, routine_id: routine.id, routine_name: routine.name, week: item.week, weekday: item.weekday, day, done: false, single: plan.single === true, time: plan.single === true ? (plan.time ?? null) : null })
    }
  }
  const todays = sessions.filter((s) => s.day === today)
  if (todays.length > 0) {
    const finished = await routinesFinishedOn(clientId, today)
    for (const s of todays) s.done = finished.has(s.routine_id)
  }
  const later = sessions.filter((s) => s.day > today)
  const nextDay = later.reduce<number | null>((m, s) => (m == null || s.day < m ? s.day : m), null)
  return {
    today: todays.sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99') || a.plan_name.localeCompare(b.plan_name, 'sk')),
    next: nextDay == null ? null : { day: nextDay, sessions: later.filter((s) => s.day === nextDay) },
  }
}

const foldTitle = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

/**
 * A plan made from what the client really did: the last eight weeks before their latest finished workout.
 * Each routine whose name matches a workout title goes on the weekday where that workout happened most often,
 * in every week of the plan. The plan has no start date yet, the person sets it.
 */
export async function planFromHistory(clientId: string, weeks = 4): Promise<string> {
  const done = (await db.workouts.where('client_id').equals(clientId).toArray()).filter((w) => w.status === 'done')
  if (done.length === 0) throw new PlanError('no_history', 'This client has no finished workouts')
  const latest = Math.max(...done.map((w) => w.started_at))
  const recent = done.filter((w) => w.started_at >= latest - 56 * 86_400_000)
  const routines = await db.routines.where('client_id').equals(clientId).toArray()
  const byName = new Map(routines.map((r) => [foldTitle(r.name), r]))
  const days = new Map<string, number[]>() // routine id -> counts per weekday 1..7
  for (const w of recent) {
    const r = w.routine_id ? routines.find((x) => x.id === w.routine_id) : byName.get(foldTitle(w.title))
    if (!r) continue
    const wd = new Date(w.started_at).getDay() || 7
    const counts = days.get(r.id) ?? Array<number>(8).fill(0)
    counts[wd]!++
    days.set(r.id, counts)
  }
  if (days.size === 0) throw new PlanError('no_routines', 'No routine of this client matches its workouts')
  const picked = [...days].map(([routine_id, c]) => ({ routine_id, weekday: c.indexOf(Math.max(...c)) })).sort((a, b) => a.weekday - b.weekday)
  const items: PlanItemDraft[] = []
  for (let week = 1; week <= weeks; week++) for (const p of picked) items.push({ week, weekday: p.weekday, routine_id: p.routine_id })
  return savePlan({ client_id: clientId, name: t('Typický týždeň z histórie'), weeks, start_date: null, notes: '', items })
}
