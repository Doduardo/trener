import { getActivity, getCredit, listClients } from './clients'
import type { Activity, Credit } from './clients'
import { db, now } from './db'
import { dayOfDate, getAgenda, getMissed, listSessions } from './plans'
import type { PlannedSession, UpcomingSession } from './plans'
import type { Client } from './types'

const DAY = 86_400_000
/** A client who has trained before but not for this long needs a nudge. */
export const QUIET_DAYS = 14

export type Reason =
  | { kind: 'owes'; cents: number }
  | { kind: 'no_credit' }
  | { kind: 'low'; sessions: number }
  | { kind: 'quiet'; days: number }
  | { kind: 'missed'; count: number }

export interface Attention {
  client: Client
  reasons: Reason[]
}

export interface TodayItem {
  client: Client
  session: PlannedSession
}

export interface Overview {
  today: TodayItem[]
  attention: Attention[]
  activeClients: number
  sessions7: number
  sessions30: number
  /** Payments minus write-offs of the last 30 days. */
  paid30Cents: number
  /** What clients owe in total. */
  owedCents: number
}

/** What is planned for today for every client, your own profile too: the list a coach starts the day from. Open ones first. */
export function todayForAll(nowMs = now()): Promise<TodayItem[]> {
  return db.transaction('r', [db.clients, db.plans, db.plan_items, db.routines, db.workouts], async () => {
    const today = dayOfDate(new Date(nowMs))
    const items: TodayItem[] = []
    for (const client of await listClients()) {
      for (const session of (await getAgenda(client.id, today)).today) items.push({ client, session })
    }
    return items
  }).then((items) => items.sort((a, b) => Number(a.session.done) - Number(b.session.done) || (a.session.time ?? '99').localeCompare(b.session.time ?? '99') || a.client.name.localeCompare(b.client.name, 'sk')))
}

export interface UpcomingItem {
  client: Client
  session: UpcomingSession
}

/** What is planned after today for every client, soonest first: the next `days` days. */
export function upcomingForAll(nowMs = now(), days = 30): Promise<UpcomingItem[]> {
  return db.transaction('r', [db.clients, db.plans, db.plan_items, db.routines], async () => {
    const today = dayOfDate(new Date(nowMs))
    const items: UpcomingItem[] = []
    for (const client of await listClients()) {
      for (const session of await listSessions(client.id, today + 1, today + days)) items.push({ client, session })
    }
    return items
  }).then((items) => items.sort((a, b) => a.session.day - b.session.day || (a.session.time ?? '99').localeCompare(b.session.time ?? '99') || a.client.name.localeCompare(b.client.name, 'sk')))
}

const weight = (r: Reason) => ({ owes: 5, no_credit: 4, missed: 3, quiet: 2, low: 1 })[r.kind]

/** What a coach looks at first: who trains today, who needs attention, and the week in numbers. Your own profile is left out. */
export function coachOverview(nowMs = now()): Promise<Overview> {
  // One read transaction, so a screen that watches this sees every change to any of the tables it reads
  return db.transaction('r', db.tables, async () => await readOverview(nowMs))
}

async function readOverview(nowMs: number): Promise<Overview> {
  const today = dayOfDate(new Date(nowMs))
  const clients = (await listClients()).filter((c) => !c.is_self)
  const todayItems: TodayItem[] = []
  const attention: Attention[] = []
  let sessions7 = 0
  let sessions30 = 0
  let paid30Cents = 0
  let owedCents = 0

  for (const client of clients) {
    const agenda = await getAgenda(client.id, today)
    for (const session of agenda.today) todayItems.push({ client, session })

    const done = (await db.workouts.where('[client_id+started_at]').between([client.id, 0], [client.id, nowMs], true, true).toArray()).filter((w) => w.status === 'done')
    sessions7 += done.filter((w) => w.started_at > nowMs - 7 * DAY).length
    sessions30 += done.filter((w) => w.started_at > nowMs - 30 * DAY).length
    const payments = await db.payments.where('[client_id+paid_at]').between([client.id, nowMs - 30 * DAY], [client.id, nowMs], true, true).toArray()
    paid30Cents += payments.reduce((s, p) => s + p.amount_cents, 0)

    const credit = await getCredit(client.id)
    const reasons: Reason[] = []
    if (credit.balanceCents < 0) {
      owedCents += -credit.balanceCents
      reasons.push({ kind: 'owes', cents: -credit.balanceCents })
    } else if (credit.priceCents > 0 && credit.remainingSessions === 0) reasons.push({ kind: 'no_credit' })
    else if (credit.remainingSessions === 1) reasons.push({ kind: 'low', sessions: 1 })

    const missed = await getMissed(client.id, today)
    if (missed.length > 0) reasons.push({ kind: 'missed', count: missed.length })

    const last = done.reduce<number | null>((m, w) => (m == null || w.started_at > m ? w.started_at : m), null)
    const quietDays = last == null ? 0 : Math.floor((nowMs - last) / DAY)
    if (quietDays > QUIET_DAYS) reasons.push({ kind: 'quiet', days: quietDays })

    if (reasons.length > 0) attention.push({ client, reasons: reasons.sort((a, b) => weight(b) - weight(a)) })
  }

  attention.sort(
    (a, b) =>
      Math.max(...b.reasons.map(weight)) - Math.max(...a.reasons.map(weight)) ||
      b.reasons.length - a.reasons.length ||
      a.client.name.localeCompare(b.client.name, 'sk'),
  )
  todayItems.sort((a, b) => Number(a.session.done) - Number(b.session.done) || (a.session.time ?? '99').localeCompare(b.session.time ?? '99') || a.client.name.localeCompare(b.client.name, 'sk'))
  return { today: todayItems, attention, activeClients: clients.length, sessions7, sessions30, paid30Cents, owedCents }
}

export interface NextSession {
  day: number
  time: string | null
  routine_name: string
  /** Planned for today and not trained yet. */
  open: boolean
}

export interface BoardRow {
  client: Client
  credit: Credit
  activity: Activity
  next: NextSession | null
  reasons: Reason[]
}

/** Every client with what a coach wants to see in a list: credit, last training, the next planned session, and why they may need a look. */
export function clientBoard(nowMs = now()): Promise<BoardRow[]> {
  return db.transaction('r', db.tables, async () => {
    const today = dayOfDate(new Date(nowMs))
    const reasons = new Map((await readOverview(nowMs)).attention.map((a) => [a.client.id, a.reasons]))
    const rows: BoardRow[] = []
    for (const client of await listClients()) {
      const agenda = await getAgenda(client.id, today)
      const open = agenda.today.find((s) => !s.done)
      const later = agenda.next?.sessions[0]
      const pick = open ?? later
      rows.push({
        client,
        credit: await getCredit(client.id),
        activity: await getActivity(client.id, nowMs),
        next: pick ? { day: pick.day, time: pick.time, routine_name: pick.routine_name, open: open != null } : null,
        reasons: reasons.get(client.id) ?? [],
      })
    }
    return rows
  })
}

/** Needs a look first, then whoever trains soonest, then by name. */
export function byAttention(a: BoardRow, b: BoardRow): number {
  const w = (r: BoardRow) => (r.reasons.length ? Math.max(...r.reasons.map(weight)) : 0)
  return w(b) - w(a) || (a.next?.day ?? 1e9) - (b.next?.day ?? 1e9) || a.client.name.localeCompare(b.client.name, 'sk')
}
