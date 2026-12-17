import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { TABLES } from '../data/backup'
import { CoachDb } from '../data/db'
import { SYNC_TABLES } from './queue'

/** The stores the server accepts: the last `check (tbl in (…))` in the migrations, in the order they run. */
function serverTables(): string[] {
  const files = import.meta.glob<string>('../../supabase/*.sql', { query: '?raw', import: 'default', eager: true })
  let last: string | null = null
  for (const name of Object.keys(files).sort()) {
    for (const m of files[name]!.matchAll(/check\s*\(\s*tbl\s+in\s*\(([^)]*)\)/gi)) last = m[1]!
  }
  if (last == null) throw new Error('no check (tbl in …) in supabase/*.sql')
  return [...last.matchAll(/'([^']+)'/g)].map((m) => m[1]!)
}

describe('one list of synced stores', () => {
  it('the server accepts exactly the stores the app sends, or one missing store would stop every push', () => {
    expect([...serverTables()].sort()).toEqual([...SYNC_TABLES].sort())
  })
  it('the backup holds the same stores, and each one exists in the phone database', () => {
    expect(TABLES).toBe(SYNC_TABLES)
    const names = new CoachDb('tables-test').tables.map((t) => t.name)
    for (const t of SYNC_TABLES) expect(names).toContain(t)
  })
})
