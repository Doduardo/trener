import { db, newId, now } from './db'
import type { Exercise, Routine, RoutineFolder, SetType } from './types'
import { t } from '../i18n'

/** Thrown for problems the screen should explain in words. `code` is stable. */
export class RoutineError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export interface RoutineSetDraft {
  set_type: SetType
  target_weight_kg: number | null
  target_reps_min: number | null
  target_reps_max: number | null
  target_duration_s: number | null
}

export interface RoutineExerciseDraft {
  exercise_id: string
  rest_seconds: number | null
  notes: string
  sets: RoutineSetDraft[]
}

/** A whole routine as one document. The editor works on this and saves it in one go. */
export interface RoutineDraft {
  id?: string
  client_id: string
  folder_id: string | null
  name: string
  notes: string
  exercises: RoutineExerciseDraft[]
}

export interface RoutineSummary {
  routine: Routine
  exerciseNames: string[]
  exerciseCount: number
  /** The main muscle of each exercise, in order. */
  muscles: string[]
}

export interface RoutineList {
  folders: RoutineFolder[]
  routines: RoutineSummary[]
}

// ---------- reading ----------

export async function listRoutines(clientId: string): Promise<RoutineList> {
  const folders = (await db.routine_folders.where('client_id').equals(clientId).toArray()).sort(
    (a, b) => a.position - b.position || a.name.localeCompare(b.name, 'sk'),
  )
  const routines = (await db.routines.where('client_id').equals(clientId).toArray()).sort(
    (a, b) => a.position - b.position || a.name.localeCompare(b.name, 'sk'),
  )
  const summaries: RoutineSummary[] = []
  for (const routine of routines) {
    const rows = (await db.routine_exercises.where('routine_id').equals(routine.id).toArray()).sort((a, b) => a.position - b.position)
    const exercises = await db.exercises.bulkGet(rows.map((r) => r.exercise_id))
    summaries.push({
      routine,
      exerciseCount: rows.length,
      exerciseNames: exercises.flatMap((e) => (e ? [e.name] : [])),
      muscles: exercises.flatMap((e) => (e ? [e.muscle_primary] : [])),
    })
  }
  return { folders, routines: summaries }
}

export async function getRoutine(id: string): Promise<RoutineDraft | null> {
  const routine = await db.routines.get(id)
  if (!routine || routine.client_id == null) return null
  const rows = (await db.routine_exercises.where('routine_id').equals(id).toArray()).sort((a, b) => a.position - b.position)
  const exercises: RoutineExerciseDraft[] = []
  for (const row of rows) {
    const sets = (await db.routine_sets.where('routine_exercise_id').equals(row.id).toArray()).sort((a, b) => a.position - b.position)
    exercises.push({
      exercise_id: row.exercise_id,
      rest_seconds: row.rest_seconds,
      notes: row.notes,
      sets: sets.map((s) => ({
        set_type: s.set_type,
        target_weight_kg: s.target_weight_kg,
        target_reps_min: s.target_reps_min,
        target_reps_max: s.target_reps_max,
        target_duration_s: s.target_duration_s,
      })),
    })
  }
  return { id, client_id: routine.client_id, folder_id: routine.folder_id, name: routine.name, notes: routine.notes, exercises }
}

/** The exercise rows for a list of ids, in the same order. Missing ones are left out. */
export async function loadExercises(ids: string[]): Promise<Exercise[]> {
  return (await db.exercises.bulkGet(ids)).flatMap((e) => (e ? [e] : []))
}

// ---------- writing ----------

function validate(draft: RoutineDraft): string {
  const name = draft.name.trim()
  if (!name) throw new RoutineError('name_required', 'A routine needs a name')
  if (draft.exercises.length === 0) throw new RoutineError('no_exercises', 'A routine needs at least one exercise')
  for (const ex of draft.exercises) {
    if (ex.rest_seconds != null && ex.rest_seconds <= 0) throw new RoutineError('bad_rest', 'Rest must be positive')
    for (const s of ex.sets) {
      if (s.target_reps_min != null && s.target_reps_max != null && s.target_reps_max < s.target_reps_min)
        throw new RoutineError('bad_range', 'The upper rep limit is below the lower one')
    }
  }
  return name
}

async function writeChildren(routineId: string, draft: RoutineDraft): Promise<void> {
  for (let i = 0; i < draft.exercises.length; i++) {
    const ex = draft.exercises[i]
    const reId = newId()
    await db.routine_exercises.add({
      id: reId,
      routine_id: routineId,
      exercise_id: ex.exercise_id,
      position: i,
      superset_group: null,
      rest_seconds: ex.rest_seconds,
      notes: ex.notes.trim(),
    })
    // An exercise with no sets would make an empty card in the workout, so it gets one blank set.
    const sets = ex.sets.length > 0 ? ex.sets : [{ set_type: 'normal' as const, target_weight_kg: null, target_reps_min: null, target_reps_max: null, target_duration_s: null }]
    await db.routine_sets.bulkAdd(sets.map((s, j) => ({ id: newId(), routine_exercise_id: reId, position: j, ...s })))
  }
}

async function removeChildren(routineId: string): Promise<void> {
  const rows = await db.routine_exercises.where('routine_id').equals(routineId).toArray()
  await db.routine_sets.where('routine_exercise_id').anyOf(rows.map((r) => r.id)).delete()
  await db.routine_exercises.where('routine_id').equals(routineId).delete()
}

export const ROUTINE_TABLES = () => [db.routines, db.routine_exercises, db.routine_sets, db.routine_folders, db.workouts, db.clients, db.plan_items]

/** Create or replace a routine (its exercises and sets are rewritten). Returns its id. */
export async function saveRoutine(draft: RoutineDraft): Promise<string> {
  const name = validate(draft)
  return db.transaction('rw', ROUTINE_TABLES(), async () => {
    if (!(await db.clients.get(draft.client_id))) throw new RoutineError('no_client', 'No such client')
    if (draft.folder_id) {
      const f = await db.routine_folders.get(draft.folder_id)
      if (!f || f.client_id !== draft.client_id) throw new RoutineError('bad_folder', 'No such folder')
    }
    const t = now()
    if (draft.id) {
      const existing = await db.routines.get(draft.id)
      if (!existing || existing.client_id !== draft.client_id) throw new RoutineError('not_found', 'No such routine')
      await removeChildren(draft.id)
      const moved = existing.folder_id !== draft.folder_id
      const position = moved ? await nextRoutinePosition(draft.client_id, draft.folder_id) : existing.position
      await db.routines.update(draft.id, { name, notes: draft.notes.trim(), folder_id: draft.folder_id, position, updated_at: t })
      await writeChildren(draft.id, draft)
      return draft.id
    }
    const id = newId()
    await db.routines.add({
      id,
      client_id: draft.client_id,
      folder_id: draft.folder_id,
      name,
      notes: draft.notes.trim(),
      position: await nextRoutinePosition(draft.client_id, draft.folder_id),
      created_at: t,
      updated_at: t,
    })
    await writeChildren(id, draft)
    return id
  })
}

async function nextRoutinePosition(clientId: string, folderId: string | null): Promise<number> {
  const siblings = await db.routines.where('client_id').equals(clientId).filter((r) => r.folder_id === folderId).toArray()
  return siblings.reduce((m, r) => Math.max(m, r.position + 1), 0)
}

/** Deleting a routine keeps the workouts that were done from it. */
export async function deleteRoutine(id: string): Promise<void> {
  await db.transaction('rw', ROUTINE_TABLES(), async () => {
    await removeChildren(id)
    await db.routines.delete(id)
    // A plan cannot point at a routine that is gone
    await db.plan_items.filter((i) => i.routine_id === id).delete()
    await db.workouts.where('status').anyOf('active', 'done').filter((w) => w.routine_id === id).modify({ routine_id: null })
  })
}

export async function duplicateRoutine(id: string): Promise<string> {
  const draft = await getRoutine(id)
  if (!draft) throw new RoutineError('not_found', 'No such routine')
  return saveRoutine({ ...draft, id: undefined, name: draft.name.trim() + t(' (kópia)') })
}

// ---------- folders ----------

function folderName(name: string): string {
  const n = name.trim()
  if (!n) throw new RoutineError('name_required', 'A folder needs a name')
  return n
}

export async function createFolder(clientId: string, name: string): Promise<string> {
  const n = folderName(name)
  const siblings = await db.routine_folders.where('client_id').equals(clientId).toArray()
  const t = now()
  const id = newId()
  await db.routine_folders.add({
    id,
    client_id: clientId,
    name: n,
    position: siblings.reduce((m, f) => Math.max(m, f.position + 1), 0),
    created_at: t,
    updated_at: t,
  })
  return id
}

export async function renameFolder(id: string, name: string): Promise<void> {
  await db.routine_folders.update(id, { name: folderName(name), updated_at: now() })
}

/** Routines inside a deleted folder are kept and move out of any folder. */
export async function deleteFolder(id: string): Promise<void> {
  await db.transaction('rw', db.routine_folders, db.routines, async () => {
    await db.routines.where('[folder_id+position]').between([id, -Infinity], [id, Infinity]).modify({ folder_id: null })
    await db.routine_folders.delete(id)
  })
}

// ---------- from a workout ----------

/** Turn a finished workout into a routine of the same client: the completed sets become targets. */
export async function routineFromWorkout(workoutId: string, name?: string): Promise<string> {
  const workout = await db.workouts.get(workoutId)
  if (!workout || workout.status !== 'done') throw new RoutineError('not_found', 'No finished workout with this id')
  const wes = (await db.workout_exercises.where('workout_id').equals(workoutId).toArray()).sort((a, b) => a.position - b.position)
  const sets = await db.workout_sets.where('workout_id').equals(workoutId).toArray()
  const exercises: RoutineExerciseDraft[] = wes.flatMap((we) => {
    const mine = sets.filter((s) => s.workout_exercise_id === we.id && s.completed).sort((a, b) => a.position - b.position)
    if (mine.length === 0) return []
    return [
      {
        exercise_id: we.exercise_id,
        rest_seconds: we.rest_seconds,
        notes: we.notes,
        sets: mine.map((s) => ({
          set_type: s.set_type,
          target_weight_kg: s.weight_kg,
          target_reps_min: s.reps,
          target_reps_max: s.reps,
          target_duration_s: s.duration_s,
        })),
      },
    ]
  })
  return saveRoutine({
    client_id: workout.client_id,
    folder_id: null,
    name: (name ?? workout.title).trim() || t('Nová rutina'),
    notes: '',
    exercises,
  })
}

export interface RoutineChange {
  /** the routine as it would be with the change */
  draft: RoutineDraft
  added: Exercise[]
  removed: Exercise[]
}

/**
 * How the exercises of the running workout differ from the routine it was started from: added ones (with a ticked set,
 * the others are not saved with the workout either) and removed ones. One that was only skipped is still in the workout,
 * so it is not removed. Null when nothing differs, and when the routine was edited since the workout started: then the
 * difference may be that edit, not something done in the workout.
 */
export async function routineChange(workoutId: string): Promise<RoutineChange | null> {
  const workout = await db.workouts.get(workoutId)
  if (!workout?.routine_id) return null
  const routine = await db.routines.get(workout.routine_id)
  const draft = await getRoutine(workout.routine_id)
  if (!routine || !draft || routine.client_id !== workout.client_id || routine.updated_at > workout.started_at) return null

  const wes = (await db.workout_exercises.where('workout_id').equals(workoutId).toArray()).sort((a, b) => a.position - b.position)
  const sets = (await db.workout_sets.where('workout_id').equals(workoutId).toArray()).filter((s) => s.completed).sort((a, b) => a.position - b.position)
  const kept = new Set<number>()
  // added exercises by the routine's exercise they come after in the workout; -1 is the start
  const after = new Map<number, RoutineExerciseDraft[]>()
  let last = -1
  for (const we of wes) {
    const i = draft.exercises.findIndex((e, n) => e.exercise_id === we.exercise_id && !kept.has(n))
    if (i >= 0) {
      kept.add(i)
      last = i
      continue
    }
    const mine = sets.filter((s) => s.workout_exercise_id === we.id)
    if (mine.length === 0) continue
    after.set(last, [
      ...(after.get(last) ?? []),
      {
        exercise_id: we.exercise_id,
        rest_seconds: we.rest_seconds || null, // 0, no rest timer, is only for a workout
        notes: we.notes,
        sets: mine.map((s) => ({ set_type: s.set_type, target_weight_kg: s.weight_kg, target_reps_min: s.reps, target_reps_max: s.reps, target_duration_s: s.duration_s })),
      },
    ])
  }
  const added = await loadExercises([...after.values()].flat().map((e) => e.exercise_id))
  // an exercise that no longer exists never got into the workout, so nobody removed it there
  const removed = await loadExercises(draft.exercises.filter((_, i) => !kept.has(i)).map((e) => e.exercise_id))
  if (added.length === 0 && removed.length === 0) return null
  const gone = new Set(removed.map((e) => e.id))
  const exercises = [
    ...(after.get(-1) ?? []),
    ...draft.exercises.flatMap((e, i) => [...(kept.has(i) || !gone.has(e.exercise_id) ? [e] : []), ...(after.get(i) ?? [])]),
  ]
  return { draft: { ...draft, exercises }, added, removed }
}

// ---------- copying to other clients ----------

/**
 * A real copy of a routine under each chosen client: its exercises, set types, goals, rest times and notes.
 * It lands outside any folder, since folders belong to one client. Later changes to either copy never touch
 * the other. All or nothing. Returns the new routine ids in the order of `clientIds`.
 */
export async function copyRoutineToClients(routineId: string, clientIds: string[]): Promise<string[]> {
  const source = await getRoutine(routineId)
  if (!source) throw new RoutineError('not_found', 'No such routine')
  const targets = [...new Set(clientIds)].filter((id) => id !== source.client_id)
  if (targets.length === 0) throw new RoutineError('no_clients', 'Pick at least one client')
  return db.transaction('rw', ROUTINE_TABLES(), async () => {
    const ids: string[] = []
    for (const clientId of targets) {
      const c = await db.clients.get(clientId)
      if (!c || c.archived) throw new RoutineError('no_client', 'No such client')
      ids.push(await saveRoutine({ ...source, id: undefined, client_id: clientId, folder_id: null }))
    }
    return ids
  })
}
