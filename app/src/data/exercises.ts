import { fold } from './core'
import { db, newId, now } from './db'
import { EQUIPMENT, MUSCLES } from './seed'
import type { Exercise, ExerciseType } from './types'

/** Thrown for problems the screen should explain in words. `code` is stable. */
export class ExerciseError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

/** Which values a set of this exercise records. One place decides, so screens and checks agree. */
export interface Fields {
  weight: boolean
  reps: boolean
  duration: boolean
}

export function fieldsOf(type: ExerciseType): Fields {
  switch (type) {
    case 'bodyweight_reps':
      return { weight: false, reps: true, duration: false }
    case 'duration':
    case 'distance_duration':
      return { weight: false, reps: false, duration: true }
    case 'weight_duration':
      return { weight: true, reps: false, duration: true }
    default:
      return { weight: true, reps: true, duration: false }
  }
}

/** The types a custom exercise can have. The rest exist in the data for later. */
export const CUSTOM_TYPES: { value: ExerciseType; label: string; hint: string }[] = [
  { value: 'weight_reps', label: 'Váha a opakovania', hint: 'Činky, stroje, kladky' },
  { value: 'bodyweight_reps', label: 'Len opakovania', hint: 'Kliky, zhyby, vlastná váha' },
  { value: 'weighted_bodyweight', label: 'Vlastná váha so záťažou', hint: 'Zhyby, dipy alebo hyperextenzie s kotúčom' },
  { value: 'duration', label: 'Čas', hint: 'Plank, kardio, držanie pozície' },
  { value: 'weight_duration', label: 'Váha a čas', hint: 'Sane, farmárska chôdza. Stačí zapísať váhu, čas je nepovinný' },
]

export interface ExerciseInput {
  name: string
  muscle_primary: string
  equipment: string
  type: ExerciseType
  /** Publish it to the list every account can use. Only when creating. */
  share?: boolean
}

async function checked(input: ExerciseInput, ignoreId?: string): Promise<ExerciseInput> {
  const name = input.name.trim().replace(/\s+/g, ' ')
  if (!name) throw new ExerciseError('name_required', 'An exercise needs a name')
  if (!(MUSCLES as readonly string[]).includes(input.muscle_primary)) throw new ExerciseError('bad_muscle', 'Unknown muscle group')
  if (!(EQUIPMENT as readonly string[]).includes(input.equipment)) throw new ExerciseError('bad_equipment', 'Unknown equipment')
  if (!CUSTOM_TYPES.some((t) => t.value === input.type)) throw new ExerciseError('bad_type', 'Unsupported exercise type')
  const same = (await db.exercises.toArray()).find((e) => !e.archived && e.id !== ignoreId && fold(e.name) === fold(name))
  if (same) throw new ExerciseError('duplicate', 'An exercise with this name already exists')
  return { ...input, name }
}

export async function createExercise(input: ExerciseInput): Promise<string> {
  const v = await checked(input)
  const t = now()
  const id = newId()
  const row: Exercise = {
    id,
    name: v.name,
    muscle_primary: v.muscle_primary,
    muscles_secondary: [],
    equipment: v.equipment,
    type: v.type,
    is_custom: true,
    ...(input.share ? { share: 'mine' as const } : {}),
    archived: false,
    created_at: t,
    updated_at: t,
  }
  await db.exercises.add(row)
  return id
}

/** The type is fixed once created: changing it would make old sets mean something else. Any exercise can be edited, the starter ones too. */
export async function updateExercise(id: string, input: Omit<ExerciseInput, 'type'>): Promise<void> {
  const e = await db.exercises.get(id)
  if (!e) throw new ExerciseError('not_found', 'No such exercise')
  const v = await checked({ ...input, type: e.type }, id)
  await db.exercises.update(id, { name: v.name, muscle_primary: v.muscle_primary, equipment: v.equipment, updated_at: now() })
}

/**
 * An exercise that records only repetitions also gets a weight field (a belt, a plate, a vest); one that records only
 * time gets a weight next to it (a sled). Old sets stay as they were, they just have no weight. It works on any
 * exercise, the starter ones too, and does not go back.
 */
export async function allowExtraWeight(id: string): Promise<void> {
  const e = await db.exercises.get(id)
  if (!e) return
  const next = e.type === 'bodyweight_reps' ? 'weighted_bodyweight' : e.type === 'duration' ? 'weight_duration' : null
  if (next) await db.exercises.update(id, { type: next, updated_at: now() })
}

/** Hides an exercise from the library. Workouts that used it keep showing it, and it can be brought back. */
export async function archiveExercise(id: string): Promise<void> {
  const e = await db.exercises.get(id)
  if (!e) throw new ExerciseError('not_found', 'No such exercise')
  await db.exercises.update(id, { archived: true, updated_at: now() })
}

/** Hidden exercises, by name, so they can be brought back. */
export async function listArchivedExercises(): Promise<Exercise[]> {
  return (await db.exercises.toArray()).filter((e) => e.archived).sort((a, b) => a.name.localeCompare(b.name, 'sk'))
}

/** Brings a hidden exercise back, unless another one has taken its name meanwhile. */
export async function restoreExercise(id: string): Promise<void> {
  const e = await db.exercises.get(id)
  if (!e) throw new ExerciseError('not_found', 'No such exercise')
  const same = (await db.exercises.toArray()).find((x) => !x.archived && x.id !== id && fold(x.name) === fold(e.name))
  if (same) throw new ExerciseError('duplicate', 'An exercise with this name already exists')
  await db.exercises.update(id, { archived: false, updated_at: now() })
}
