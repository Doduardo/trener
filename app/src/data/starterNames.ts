import { starterId } from './core'
import { STARTER_EXERCISES } from './seed'
import type { Exercise } from './types'

const BY_ID = new Map(STARTER_EXERCISES.map(([name]) => [starterId(name), name]))

/**
 * The name a starter exercise was made with, even after it was renamed, so its pictures and how-to still match.
 * For any other exercise it is simply the name it has now.
 */
export function baseName(e: Pick<Exercise, 'id' | 'name' | 'is_custom'>): string {
  return (!e.is_custom && BY_ID.get(e.id)) || e.name
}
