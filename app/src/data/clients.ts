import Dexie from 'dexie'
import { setSetting } from './core'
import { db, newId, now } from './db'
import type { Client, Payment } from './types'

/** Thrown for problems the screen should explain in words. `code` is stable. */
export class ClientError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

// ---------- money ----------

/**
 * Parse what was typed ("25", "22,5", "1 200,50 €") into cents. null when it is not
 * a positive amount with at most two decimals. Money is always whole cents, never floats.
 */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/[\s\u00a0€]/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null
  const cents = Math.round(Number.parseFloat(clean) * 100)
  return cents > 0 ? cents : null
}

// ---------- clients ----------

export async function listClients(includeArchived = false): Promise<Client[]> {
  const all = await db.clients.toArray()
  return all
    .filter((c) => includeArchived || !c.archived)
    .sort((a, b) => Number(b.is_self) - Number(a.is_self) || a.name.localeCompare(b.name, 'sk'))
}

export interface ClientInput {
  name: string
  notes?: string
  session_price_cents?: number | null
  email?: string
}

/** Empty is allowed (no email). Otherwise something that looks like an address, lower case. */
export function cleanEmail(email: string): string {
  const e = email.trim().toLowerCase()
  if (e && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(e)) throw new ClientError('bad_email', 'That is not an email address')
  return e
}

function cleanName(name: string): string {
  const n = name.trim()
  if (!n) throw new ClientError('name_required', 'A client needs a name')
  return n
}

export async function createClient(input: ClientInput): Promise<string> {
  const name = cleanName(input.name)
  const t = now()
  const id = newId()
  await db.clients.add({
    id,
    name,
    notes: (input.notes ?? '').trim(),
    email: cleanEmail(input.email ?? ''),
    is_self: false,
    session_price_cents: input.session_price_cents ?? null,
    archived: false,
    created_at: t,
    updated_at: t,
  })
  return id
}

export async function updateClient(id: string, patch: Partial<ClientInput>): Promise<void> {
  const next: Partial<Client> = { updated_at: now() }
  if (patch.name !== undefined) next.name = cleanName(patch.name)
  if (patch.notes !== undefined) next.notes = patch.notes.trim()
  if (patch.email !== undefined) next.email = cleanEmail(patch.email)
  if (patch.session_price_cents !== undefined) next.session_price_cents = patch.session_price_cents
  await db.clients.update(id, next)
}

/** The coach's note on the printed report, saved as it is typed. */
export async function saveReportNote(id: string, note: Partial<Pick<Client, 'report_title' | 'report_note'>>): Promise<void> {
  await db.clients.update(id, { ...note, updated_at: now() })
}

export async function archiveClient(id: string, archived: boolean): Promise<void> {
  const c = await db.clients.get(id)
  if (!c) return
  if (c.is_self) throw new ClientError('cannot_archive_self', 'Your own profile cannot be archived')
  await db.clients.update(id, { archived, updated_at: now() })
  if (archived && (await db.settings.get('current_client_id'))?.value === id) await db.settings.delete('current_client_id')
}

/** Every screen follows the current client, so switching during a workout would mix up the data. */
export async function setCurrentClient(id: string): Promise<void> {
  if (await db.workouts.where('status').equals('active').first())
    throw new ClientError('workout_active', 'Finish or discard the workout in progress first')
  const c = await db.clients.get(id)
  if (!c || c.archived) throw new ClientError('not_found', 'No such client')
  await setSetting('current_client_id', id)
}

/** What a session of this client costs. Your own training is never charged. */
export function chargeFor(client: Client): number {
  return client.is_self ? 0 : (client.session_price_cents ?? 0)
}

// ---------- payments and credit ----------

/** Start of the local day a moment falls on. A payment counts from the morning of its day. */
const startOfDay = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)

/** Finished workouts of a client from a day on that were never charged (price 0, as imported ones are), oldest first. */
async function unchargedSince(clientId: string, sinceMs: number) {
  const done = await db.workouts.where('[client_id+started_at]').between([clientId, startOfDay(sinceMs)], [clientId, Infinity], true, true).toArray()
  return done.filter((w) => w.status === 'done' && (w.price_cents ?? 0) === 0).sort((a, b) => a.started_at - b.started_at)
}

export interface Backcharge {
  /** How many past workouts this payment would pay for. */
  count: number
  priceCents: number
}

/**
 * A payment dated in the past can pay for the workouts done since then that were never charged: one price each,
 * oldest first, as many as the amount covers. This says how many that would be.
 */
export async function previewBackcharge(clientId: string, amountCents: number, paidAt: number): Promise<Backcharge> {
  const client = await db.clients.get(clientId)
  const priceCents = client ? chargeFor(client) : 0
  if (!client || priceCents <= 0 || amountCents <= 0) return { count: 0, priceCents }
  const list = await unchargedSince(clientId, paidAt)
  return { count: Math.min(list.length, Math.floor(amountCents / priceCents)), priceCents }
}

export async function addPayment(
  clientId: string,
  input: { amount_cents: number; note?: string; paid_at?: number; charge_past?: boolean },
): Promise<string> {
  if (!Number.isInteger(input.amount_cents) || input.amount_cents === 0)
    throw new ClientError('bad_amount', 'The amount must be a whole number of cents and not zero')
  return db.transaction('rw', [db.clients, db.payments, db.workouts], async () => {
    const client = await db.clients.get(clientId)
    if (!client) throw new ClientError('not_found', 'No such client')
    const t = now()
    const id = newId()
    const paidAt = input.paid_at ?? t
    await db.payments.add({
      id,
      client_id: clientId,
      amount_cents: input.amount_cents,
      paid_at: paidAt,
      note: (input.note ?? '').trim(),
      created_at: t,
    })
    if (input.charge_past) {
      const { count, priceCents } = await previewBackcharge(clientId, input.amount_cents, paidAt)
      const list = (await unchargedSince(clientId, paidAt)).slice(0, count)
      for (const w of list) await db.workouts.update(w.id, { price_cents: priceCents, updated_at: t })
    }
    return id
  })
}

export async function deletePayment(id: string): Promise<void> {
  await db.payments.delete(id)
}

export interface Credit {
  paidCents: number
  chargedCents: number
  /** Positive: the client has credit. Negative: the client owes money. */
  balanceCents: number
  priceCents: number
  chargedSessions: number
  /** Whole sessions the credit still covers. null when the client has no price set. */
  remainingSessions: number | null
}

export async function getCredit(clientId: string): Promise<Credit> {
  const client = await db.clients.get(clientId)
  const payments = await db.payments.where('[client_id+paid_at]').between([clientId, 0], [clientId, Infinity]).toArray()
  const workouts = await db.workouts
    .where('[client_id+started_at]')
    .between([clientId, 0], [clientId, Infinity])
    .filter((w) => w.status === 'done')
    .toArray()
  const paidCents = payments.reduce((s, p) => s + p.amount_cents, 0)
  const charged = workouts.filter((w) => (w.price_cents ?? 0) > 0)
  const chargedCents = charged.reduce((s, w) => s + w.price_cents, 0)
  const balanceCents = paidCents - chargedCents
  const priceCents = client ? chargeFor(client) : 0
  return {
    paidCents,
    chargedCents,
    balanceCents,
    priceCents,
    chargedSessions: charged.length,
    remainingSessions: priceCents > 0 ? Math.max(0, Math.floor(balanceCents / priceCents)) : null,
  }
}

export type LedgerEntry =
  | { kind: 'payment'; id: string; at: number; amountCents: number; note: string }
  | { kind: 'workout'; id: string; at: number; amountCents: number; title: string }

/** Payments and charged workouts of one client, newest first. Charges are negative. */
export async function listLedger(clientId: string): Promise<LedgerEntry[]> {
  const payments = await db.payments.where('[client_id+paid_at]').between([clientId, 0], [clientId, Infinity]).toArray()
  const workouts = await db.workouts
    .where('[client_id+started_at]')
    .between([clientId, 0], [clientId, Infinity])
    .filter((w) => w.status === 'done' && (w.price_cents ?? 0) > 0)
    .toArray()
  const entries: LedgerEntry[] = [
    ...payments.map((p: Payment): LedgerEntry => ({ kind: 'payment', id: p.id, at: p.paid_at, amountCents: p.amount_cents, note: p.note })),
    ...workouts.map((w): LedgerEntry => ({ kind: 'workout', id: w.id, at: w.started_at, amountCents: -w.price_cents, title: w.title })),
  ]
  return entries.sort((a, b) => b.at - a.at)
}

// ---------- archive, activity, erase ----------

export async function listArchivedClients(): Promise<Client[]> {
  return (await db.clients.toArray()).filter((c) => c.archived && !c.is_self).sort((a, b) => a.name.localeCompare(b.name, 'sk'))
}

export interface Activity {
  /** Start of the last finished workout, null when there is none. */
  lastAt: number | null
  /** Finished workouts in the last 7 days. */
  last7: number
}

/** When a client last trained and how often lately, for the client list. */
export async function getActivity(clientId: string, at = now()): Promise<Activity> {
  const done = (await db.workouts.where('[client_id+started_at]').between([clientId, 0], [clientId, at], true, true).toArray()).filter((w) => w.status === 'done')
  const lastAt = done.reduce<number | null>((m, w) => (m == null || w.started_at > m ? w.started_at : m), null)
  return { lastAt, last7: done.filter((w) => w.started_at > at - 7 * 86_400_000).length }
}

/** The clients who trained most recently, newest first, without archived ones. For quick switching. */
export async function recentClients(limit = 5): Promise<Client[]> {
  const ids: string[] = []
  await db.workouts
    .orderBy('started_at')
    .reverse()
    .until(() => ids.length >= limit)
    .each((w) => {
      if (w.status === 'done' && !ids.includes(w.client_id)) ids.push(w.client_id)
    })
  const clients = await db.clients.bulkGet(ids)
  return clients.flatMap((c) => (c && !c.archived ? [c] : []))
}

export interface ClientStats {
  workouts: number
  /** Start of the last finished workout, null when there is none. */
  lastAt: number | null
}

/** How many workouts a client has done in all, and when the last one was. For the top of the client page. */
export async function getClientStats(clientId: string): Promise<ClientStats> {
  const done = (await db.workouts.where('[client_id+started_at]').between([clientId, 0], [clientId, Infinity]).toArray()).filter((w) => w.status === 'done')
  return { workouts: done.length, lastAt: done.reduce<number | null>((m, w) => (m == null || w.started_at > m ? w.started_at : m), null) }
}

export interface ErasedCounts {
  workouts: number
  sets: number
  routines: number
  payments: number
}

/**
 * Delete a client and everything that belongs to them, for good: workouts and sets, routines and
 * folders, plans, measurements, payments. In one transaction, so it is all or nothing. Your own profile
 * cannot be erased, and neither can a client whose workout is in progress.
 */
export async function eraseClient(id: string): Promise<ErasedCounts> {
  return db.transaction('rw', db.tables, async () => {
    const c = await db.clients.get(id)
    if (!c) throw new ClientError('not_found', 'No such client')
    if (c.is_self) throw new ClientError('cannot_erase_self', 'Your own profile cannot be erased')
    if ((await db.workouts.where('status').equals('active').toArray()).some((w) => w.client_id === id))
      throw new ClientError('workout_active', 'Finish or discard the workout in progress first')

    const workouts = await db.workouts.where('[client_id+started_at]').between([id, Dexie.minKey], [id, Dexie.maxKey]).toArray()
    const workoutIds = workouts.map((w) => w.id)
    const sets = await db.workout_sets.where('workout_id').anyOf(workoutIds).primaryKeys()
    await db.workout_sets.bulkDelete(sets)
    // Sets are also indexed by client, in case any were left without a workout
    await db.workout_sets.where('[client_id+performed_at]').between([id, Dexie.minKey], [id, Dexie.maxKey]).delete()
    await db.workout_exercises.where('workout_id').anyOf(workoutIds).delete()
    await db.workouts.bulkDelete(workoutIds)

    const routines = await db.routines.where('client_id').equals(id).toArray()
    const reIds = (await db.routine_exercises.where('routine_id').anyOf(routines.map((r) => r.id)).toArray()).map((r) => r.id)
    await db.routine_sets.where('routine_exercise_id').anyOf(reIds).delete()
    await db.routine_exercises.bulkDelete(reIds)
    await db.routines.bulkDelete(routines.map((r) => r.id))
    await db.routine_folders.where('client_id').equals(id).delete()

    const plans = await db.plans.where('client_id').equals(id).primaryKeys()
    // Plans and measurements have three-part indexes and are small, so they are scanned instead of ranged
    const planSet = new Set(plans)
    await db.plan_items.filter((i) => planSet.has(i.plan_id)).delete()
    await db.plans.bulkDelete(plans)
    await db.body_measurements.filter((m) => m.client_id === id).delete()

    const payments = await db.payments.where('[client_id+paid_at]').between([id, Dexie.minKey], [id, Dexie.maxKey]).toArray()
    await db.payments.bulkDelete(payments.map((p) => p.id))

    await db.clients.delete(id)
    if ((await db.settings.get('current_client_id'))?.value === id) await db.settings.delete('current_client_id')
    return { workouts: workouts.length, sets: sets.length, routines: routines.length, payments: payments.length }
  })
}

/** How much would go with a client if they were erased, for the confirmation. */
export async function getFootprint(clientId: string): Promise<ErasedCounts> {
  const workouts = await db.workouts.where('[client_id+started_at]').between([clientId, Dexie.minKey], [clientId, Dexie.maxKey]).count()
  return {
    workouts,
    sets: await db.workout_sets.where('[client_id+performed_at]').between([clientId, Dexie.minKey], [clientId, Dexie.maxKey]).count(),
    routines: await db.routines.where('client_id').equals(clientId).count(),
    payments: await db.payments.where('[client_id+paid_at]').between([clientId, Dexie.minKey], [clientId, Dexie.maxKey]).count(),
  }
}

export const foldName = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Names from a pasted list, one per line, without empty lines and repeats. */
export function parseNameList(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of text.split(/\r?\n/)) {
    const name = line.replace(/^[\s\-*•\d.)]+/, '').replace(/\s+/g, ' ').trim()
    const key = foldName(name)
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(name)
  }
  return out
}

/** Add many clients at once. A name that matches an existing client (also an archived one) is left alone. */
export async function createClients(names: string[]): Promise<{ created: string[]; existing: string[] }> {
  return db.transaction('rw', db.clients, async () => {
    const have = new Set((await db.clients.toArray()).map((c) => foldName(c.name)))
    const created: string[] = []
    const existing: string[] = []
    for (const name of parseNameList(names.join('\n'))) {
      if (have.has(foldName(name))) existing.push(name)
      else {
        await createClient({ name })
        have.add(foldName(name))
        created.push(name)
      }
    }
    return { created, existing }
  })
}
