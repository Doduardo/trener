import { initData, setSetting } from './core'
import { db, now } from './db'
import type { Client, Exercise, Workout, WorkoutExercise, WorkoutSet } from './types'
import { t } from '../i18n'

/** Thrown for problems the screen should explain in words. `code` is stable. */
export class BackupError extends Error {
  code: 'not_json' | 'not_backup' | 'needs_passphrase' | 'wrong_passphrase' | 'too_new' | 'corrupt' | 'no_crypto'
  constructor(code: BackupError['code'], message: string) {
    super(message)
    this.code = code
  }
}

export const BACKUP_FORMAT = 'treningovy-dennik-backup'
const ENCRYPTED_FORMAT = 'treningovy-dennik-backup-encrypted'
const FILE_VERSION = 1
/** Version of the database layout the rows come from. A file from a newer layout is refused. */
const SCHEMA_VERSION = 2
const PBKDF2_ITERATIONS = 600_000

/** Every store that holds the user's data. Order matters only for readability. */
export const TABLES = [
  'clients',
  'exercises',
  'routine_folders',
  'routines',
  'routine_exercises',
  'routine_sets',
  'plans',
  'plan_items',
  'workouts',
  'workout_exercises',
  'workout_sets',
  'body_measurements',
  'payments',
  'settings',
] as const
export type TableName = (typeof TABLES)[number]
type Row = Record<string, unknown>

export interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: number
  schema: number
  exported_at: number
  tables: Record<TableName, Row[]>
}

/** Settings that describe this phone, not the data, and so are never exported or restored. */
const LOCAL_SETTINGS = new Set(['last_backup_at', 'schema_version'])

// ---------- export ----------

export async function buildBackup(): Promise<BackupFile> {
  const tables = {} as Record<TableName, Row[]>
  await db.transaction('r', db.tables, async () => {
    for (const t of TABLES) tables[t] = (await db.table(t).toArray()) as Row[]
  })
  tables.settings = tables.settings.filter((s) => !LOCAL_SETTINGS.has(String(s.key)))
  return { format: BACKUP_FORMAT, version: FILE_VERSION, schema: SCHEMA_VERSION, exported_at: now(), tables }
}

function b64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
function unb64(text: string): Uint8Array {
  const s = atob(text)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) throw new BackupError('no_crypto', t('Šifrovanie tento prehliadač nepodporuje.'))
  const base = await subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

/** The backup as text for a file. With a passphrase it is encrypted (AES-GCM, key from PBKDF2); without, plain JSON. */
export async function serializeBackup(backup: BackupFile, passphrase?: string): Promise<string> {
  const json = JSON.stringify(backup)
  if (!passphrase) return json
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS)
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json)))
  return JSON.stringify({
    format: ENCRYPTED_FORMAT,
    version: FILE_VERSION,
    exported_at: backup.exported_at,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: b64(salt),
    iv: b64(iv),
    data: b64(data),
  })
}

/** Remember when the last backup was made, for the reminder. */
export async function markBackedUp(): Promise<void> {
  await setSetting('last_backup_at', String(now()))
}

export function backupFileName(ms = now(), encrypted = false): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return 'treningovy-dennik-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + (encrypted ? '.enc.json' : '.json')
}

// ---------- reading a file ----------

/** True when the text is an encrypted backup, so the screen knows to ask for the passphrase. */
export function isEncrypted(text: string): boolean {
  try {
    return JSON.parse(text)?.format === ENCRYPTED_FORMAT
  } catch {
    return false
  }
}

const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Parse and check a backup file. Never touches the database. */
export async function parseBackup(text: string, passphrase?: string): Promise<BackupFile> {
  let obj: unknown
  try {
    obj = JSON.parse(text)
  } catch {
    throw new BackupError('not_json', t('Súbor nie je záloha z tejto appky.'))
  }
  if (isRow(obj) && obj.format === ENCRYPTED_FORMAT) {
    if (!passphrase) throw new BackupError('needs_passphrase', t('Záloha je šifrovaná, zadaj heslo.'))
    if (typeof obj.salt !== 'string' || typeof obj.iv !== 'string' || typeof obj.data !== 'string' || typeof obj.iterations !== 'number' || obj.iterations < 1 || obj.iterations > 5_000_000)
      throw new BackupError('corrupt', t('Súbor zálohy je poškodený.'))
    try {
      const key = await deriveKey(passphrase, unb64(obj.salt), obj.iterations)
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(obj.iv) as BufferSource }, key, unb64(obj.data) as BufferSource)
      obj = JSON.parse(new TextDecoder().decode(plain))
    } catch (e) {
      if (e instanceof BackupError) throw e
      throw new BackupError('wrong_passphrase', t('Heslo nesedí, alebo je súbor poškodený.'))
    }
  }
  if (!isRow(obj) || obj.format !== BACKUP_FORMAT) throw new BackupError('not_backup', t('Súbor nie je záloha z tejto appky.'))
  if (typeof obj.version !== 'number' || typeof obj.schema !== 'number' || obj.version > FILE_VERSION || obj.schema > SCHEMA_VERSION)
    throw new BackupError('too_new', t('Záloha je z novšej verzie appky. Najprv appku aktualizuj.'))
  if (!isRow(obj.tables)) throw new BackupError('corrupt', t('Súbor zálohy je poškodený.'))

  const tables = {} as Record<TableName, Row[]>
  for (const tbl of TABLES) {
    const rows = obj.tables[tbl] ?? []
    // Backups from before client credit have no payments table: that is fine, it is empty
    if (!Array.isArray(rows) || !rows.every(isRow)) throw new BackupError('corrupt', t('Súbor zálohy je poškodený.'))
    const key = tbl === 'settings' ? 'key' : 'id'
    if (!rows.every((r) => typeof r[key] === 'string' && r[key] !== '')) throw new BackupError('corrupt', t('Súbor zálohy je poškodený.'))
    tables[tbl] = rows
  }
  if (!tables.clients.some((c) => c.is_self === true)) throw new BackupError('corrupt', t('V zálohe chýba tvoj vlastný profil.'))
  // Older layouts lack the fields added later: fill them in, as the database upgrade does
  for (const c of tables.clients) if (c.session_price_cents === undefined) c.session_price_cents = null
  for (const w of tables.workouts) if (w.price_cents === undefined) w.price_cents = 0
  return { format: BACKUP_FORMAT, version: obj.version, schema: obj.schema, exported_at: typeof obj.exported_at === 'number' ? obj.exported_at : 0, tables }
}

// ---------- restoring ----------

export type ImportMode = 'merge' | 'replace'

const COUNTED: { table: TableName; label: string }[] = [
  { table: 'clients', label: 'Klienti' },
  { table: 'workouts', label: 'Tréningy' },
  { table: 'workout_sets', label: 'Série' },
  { table: 'routines', label: 'Rutiny' },
  { table: 'exercises', label: 'Cviky' },
  { table: 'payments', label: 'Platby' },
]

export interface ImportPreview {
  mode: ImportMode
  exportedAt: number
  /** Per kind: rows in the file, rows that would be added, rows on the phone now. */
  lines: { label: string; incoming: number; added: number; local: number }[]
  /** Merge only: workouts that were in progress when the backup was made. They are not brought over. */
  skippedActive: number
}

const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

/**
 * What a merge would add, as rows ready to insert. People and exercises that already
 * exist on the phone are matched, not duplicated: the backup's own "me" becomes this
 * phone's "me", and an exercise with the same name keeps the phone's version.
 */
async function planMerge(backup: BackupFile): Promise<{ add: Record<TableName, Row[]>; skippedActive: number }> {
  const t = backup.tables
  const localSelf = (await db.clients.toArray()).find((c) => c.is_self)
  const clientMap = new Map<string, string>()
  const localClientIds = new Set((await db.clients.toArray()).map((c) => c.id))
  for (const c of t.clients) if (c.is_self === true && localSelf && c.id !== localSelf.id) clientMap.set(String(c.id), localSelf.id)

  const localExercises = await db.exercises.toArray()
  const byName = new Map<string, string>()
  for (const e of localExercises) byName.set(norm(e.name), e.id)
  const localExerciseIds = new Set(localExercises.map((e) => e.id))
  const exerciseMap = new Map<string, string>()
  for (const e of t.exercises) {
    const id = String(e.id)
    if (localExerciseIds.has(id)) continue
    const same = byName.get(norm(String(e.name ?? '')))
    if (same) exerciseMap.set(id, same)
  }

  const mapClient = (r: Row): Row => (typeof r.client_id === 'string' && clientMap.has(r.client_id) ? { ...r, client_id: clientMap.get(r.client_id) } : r)
  const mapExercise = (r: Row): Row => (typeof r.exercise_id === 'string' && exerciseMap.has(r.exercise_id) ? { ...r, exercise_id: exerciseMap.get(r.exercise_id) } : r)

  const skipWorkouts = new Set(t.workouts.filter((w) => w.status === 'active').map((w) => String(w.id)))
  const skipExercises = new Set(t.workout_exercises.filter((w) => skipWorkouts.has(String(w.workout_id))).map((w) => String(w.id)))

  const add = {} as Record<TableName, Row[]>
  for (const table of TABLES) {
    if (table === 'settings') {
      add.settings = []
      continue
    }
    const have = new Set((await db.table(table).toCollection().primaryKeys()) as string[])
    let rows = t[table].filter((r) => !have.has(String(r.id)))
    if (table === 'clients') rows = rows.filter((r) => !clientMap.has(String(r.id)) && !localClientIds.has(String(r.id)))
    if (table === 'exercises') rows = rows.filter((r) => !exerciseMap.has(String(r.id)))
    if (table === 'workouts') rows = rows.filter((r) => !skipWorkouts.has(String(r.id)))
    if (table === 'workout_exercises') rows = rows.filter((r) => !skipWorkouts.has(String(r.workout_id)))
    if (table === 'workout_sets') rows = rows.filter((r) => !skipWorkouts.has(String(r.workout_id)) && !skipExercises.has(String(r.workout_exercise_id)))
    add[table] = rows.map((r) => mapExercise(mapClient(r)))
  }
  return { add, skippedActive: skipWorkouts.size }
}

export async function previewImport(backup: BackupFile, mode: ImportMode): Promise<ImportPreview> {
  const plan = mode === 'merge' ? await planMerge(backup) : null
  const lines = []
  for (const { table, label: labelSk } of COUNTED) {
    const label = t(labelSk)
    lines.push({
      label,
      incoming: backup.tables[table].length,
      added: plan ? plan.add[table].length : backup.tables[table].length,
      local: await db.table(table).count(),
    })
  }
  return { mode, exportedAt: backup.exported_at, lines, skippedActive: plan?.skippedActive ?? 0 }
}

/** Bring a backup into the phone. Replace wipes everything first; merge only adds what is missing. One transaction: all or nothing. */
export async function importBackup(backup: BackupFile, mode: ImportMode): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    if (mode === 'replace') {
      for (const t of TABLES) {
        await db.table(t).clear()
        await db.table(t).bulkAdd(backup.tables[t])
      }
      return
    }
    const { add } = await planMerge(backup)
    for (const t of TABLES) if (add[t].length > 0) await db.table(t).bulkAdd(add[t])
  })
  // Starter exercises added by newer versions, the current client and default settings
  await initData()
  // A restored phone holds exactly what the file held, so there is nothing newer to back up
  if (mode === 'replace') await markBackedUp()
}

// ---------- CSV ----------

const csvText = (v: string) => {
  // A leading = + - @ would run as a formula when the file is opened in a spreadsheet
  const safe = /^[=+\-@\t\r]/.test(v) ? "'" + v : v
  return /[;"\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe
}
const csvNum = (v: number | null | undefined) => (v == null ? '' : String(v).replace('.', ','))
const two = (n: number) => String(n).padStart(2, '0')

const SET_TYPE_SK: Record<string, string> = { normal: 'pracovná', warm_up: 'zahrievacia', drop: 'drop', failure: 'do zlyhania' }

/**
 * Every completed set as one row, for a spreadsheet: semicolon separated with decimal commas
 * (what Slovak spreadsheets expect), UTF-8 with a byte order mark so diacritics survive.
 * Weights are always kilograms. One client, or all clients when `clientId` is null.
 */
export async function buildCsv(clientId: string | null): Promise<string> {
  const clients = new Map((await db.clients.toArray()).map((c: Client) => [c.id, c]))
  const exercises = new Map((await db.exercises.toArray()).map((e: Exercise) => [e.id, e]))
  const workouts = (await db.workouts.where('status').equals('done').toArray()).filter((w: Workout) => clientId == null || w.client_id === clientId).sort((a, b) => a.started_at - b.started_at)
  const head = ['Klient', 'Dátum', 'Začiatok', 'Tréning', 'Cvik', 'Séria', 'Typ série', 'Váha (kg)', 'Opakovania', 'Čas (s)', 'RPE', 'Poznámka k cviku'].map((h) => t(h))
  const lines = [head.join(';')]
  for (const w of workouts) {
    const wes = (await db.workout_exercises.where('workout_id').equals(w.id).toArray()).sort((a: WorkoutExercise, b: WorkoutExercise) => a.position - b.position)
    const sets = (await db.workout_sets.where('workout_id').equals(w.id).toArray()).filter((s: WorkoutSet) => s.completed)
    const d = new Date(w.started_at)
    for (const we of wes) {
      const mine = sets.filter((s) => s.workout_exercise_id === we.id).sort((a, b) => a.position - b.position)
      mine.forEach((s, i) => {
        lines.push(
          [
            csvText(clients.get(w.client_id)?.name ?? ''),
            d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()),
            two(d.getHours()) + ':' + two(d.getMinutes()),
            csvText(w.title),
            csvText(exercises.get(we.exercise_id)?.name ?? ''),
            String(i + 1),
            t(SET_TYPE_SK[s.set_type] ?? s.set_type),
            csvNum(s.weight_kg),
            csvNum(s.reps),
            csvNum(s.duration_s),
            csvNum(s.rpe),
            csvText(we.notes),
          ].join(';'),
        )
      })
    }
  }
  return '\ufeff' + lines.join('\r\n') + '\r\n'
}

// ---------- reminder ----------

export interface BackupStatus {
  lastBackupAt: number | null
  /** Finished workouts saved or changed since then (all of them when there was no backup). */
  changedSince: number
}

export async function getBackupStatus(): Promise<BackupStatus> {
  const raw = (await db.settings.get('last_backup_at'))?.value
  const last = raw ? Number(raw) : null
  const lastBackupAt = last != null && Number.isFinite(last) ? last : null
  const changedSince = await db.workouts
    .where('status')
    .equals('done')
    .filter((w) => lastBackupAt == null || w.updated_at > lastBackupAt)
    .count()
  return { lastBackupAt, changedSince }
}
