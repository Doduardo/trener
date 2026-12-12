import { db, newId, now } from './db'
import { STARTER_EXERCISES } from './seed'
import type { Client, Exercise } from './types'
import { collate, decimalMark } from '../i18n'
import { exName } from '../i18n/exercises'

// ---------- settings ----------

export async function getSetting(key: string): Promise<string | undefined> {
  return (await db.settings.get(key))?.value
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db.settings.put({ key, value })
}

export const DEFAULT_REST_SECONDS = 90

export type Unit = 'kg' | 'lb'
const LB_PER_KG = 2.2046226218

/** A weight in the display unit, rounded to 2 decimals. Round only for display, never when storing. */
export function toUnit(kg: number, unit: Unit): number {
  return Math.round((unit === 'kg' ? kg : kg * LB_PER_KG) * 100) / 100
}

/** Text for a weight: decimal comma, as written in Slovak. Input accepts comma or dot. */
export function toDisplay(kg: number | null, unit: Unit): string {
  return kg == null ? '' : String(toUnit(kg, unit)).replace('.', decimalMark())
}

/** Parse what the user typed (comma or dot) in their unit into kg. */
export function fromDisplay(text: string, unit: Unit): number | null {
  const n = Number.parseFloat(text.replace(',', '.'))
  if (!Number.isFinite(n) || n < 0) return null
  return unit === 'kg' ? n : n / LB_PER_KG
}

// ---------- startup ----------

/** A stable id for a starter exercise, made from its name. */
export const starterId = (name: string) => 'starter-' + name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50)

/** Create the "me" client, default settings and the starter exercises. Safe to run twice. */
export async function initData(): Promise<{ selfId: string }> {
  return db.transaction('rw', db.clients, db.exercises, db.settings, async () => {
    // IndexedDB cannot index booleans, so "me" is found by scanning the (small) client list
    let self = (await db.clients.toArray()).find((c) => c.is_self)
    if (!self) {
      const t = now()
      self = { id: newId(), name: 'Ja', notes: '', is_self: true, session_price_cents: null, archived: false, created_at: t, updated_at: t }
      await db.clients.add(self)
    }
    // Add any starter exercise that is missing, so a newer starter list also reaches existing data.
    // A starter exercise can be renamed or hidden, so it counts as present by its name or by its id.
    const rows = await db.exercises.toArray()
    const have = new Set([...rows.map((e) => e.name), ...rows.map((e) => e.id)])
    const missing = STARTER_EXERCISES.filter(([name]) => !have.has(name) && !have.has(starterId(name)))
    if (missing.length > 0) {
      const t = now()
      await db.exercises.bulkAdd(
        missing.map(([name, muscle, equipment, type]): Exercise => ({
          // Derived from the name, so two phones that both add a new starter exercise create the same row, not two
          id: starterId(name),
          name,
          muscle_primary: muscle,
          muscles_secondary: [],
          equipment,
          type: type ?? 'weight_reps',
          is_custom: false,
          archived: false,
          created_at: t,
          updated_at: t,
        })),
      )
    }
    if ((await db.settings.get('unit')) == null) await db.settings.put({ key: 'unit', value: 'kg' })
    if ((await db.settings.get('default_rest_seconds')) == null)
      await db.settings.put({ key: 'default_rest_seconds', value: String(DEFAULT_REST_SECONDS) })
    await db.settings.put({ key: 'schema_version', value: '2' })
    return { selfId: self.id }
  })
}

export async function getSelfClient(): Promise<Client> {
  const self = (await db.clients.toArray()).find((c) => c.is_self)
  if (!self) throw new Error('initData() has not run')
  return self
}

/** The client every screen is showing. Falls back to "me". */
export async function getCurrentClient(): Promise<Client> {
  // an account that only logs its own workouts always trains as "me"
  if ((await getSetting('account_role')) === 'self') return getSelfClient()
  const id = await getSetting('current_client_id')
  const c = id ? await db.clients.get(id) : undefined
  return c && !c.archived ? c : getSelfClient()
}

// ---------- exercises ----------

export const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export async function listExercises(filter: { query?: string; muscle?: string | null } = {}): Promise<Exercise[]> {
  const all = await db.exercises.toArray()
  const q = fold(filter.query?.trim() ?? '')
  return all
    .filter((e) => !e.archived)
    .filter((e) => !filter.muscle || e.muscle_primary === filter.muscle)
    .filter((e) => !q || fold(e.name).includes(q) || fold(exName(e.name)).includes(q))
    .sort((a, b) => collate(exName(a.name), exName(b.name)))
}
