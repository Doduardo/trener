import { useLiveQuery } from 'dexie-react-hooks'

// The last result of each screen query, kept while the app runs. A tab opened again shows what it showed before at
// once, and the live query brings it up to date a moment later, instead of an empty screen that fills in.
const kept = new Map<string, unknown>()

/** Forget every kept result: the data underneath changed as a whole (another account, a restored backup). */
export function forgetKept() {
  kept.clear()
}

/**
 * useLiveQuery that remembers its last result under `key` (which must name everything the result depends on).
 * Until the first fresh result it returns the remembered one, else the fallback.
 */
export function useKeptQuery<T>(key: string, query: () => T | Promise<T>, deps: unknown[]): T | undefined
export function useKeptQuery<T>(key: string, query: () => T | Promise<T>, deps: unknown[], fallback: T): T
export function useKeptQuery<T>(key: string, query: () => T | Promise<T>, deps: unknown[], fallback?: T): T | undefined {
  const fresh = useLiveQuery(query, deps)
  if (fresh !== undefined) {
    kept.set(key, fresh)
    return fresh
  }
  return kept.has(key) ? (kept.get(key) as T) : fallback
}
