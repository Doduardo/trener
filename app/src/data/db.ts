import Dexie from 'dexie'
import { forgetKept } from '../lib/kept'
import type { EntityTable } from 'dexie'
import type {
  BodyMeasurement,
  Client,
  Exercise,
  Payment,
  Plan,
  PlanItem,
  Routine,
  RoutineExercise,
  RoutineFolder,
  RoutineSet,
  Setting,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from './types'
import { installSyncHooks } from '../sync/queue'
import type { QueueEntry } from '../sync/queue'

/** A bookkeeping value of the sync (cursor, account, flags). Never exported, never synced. */
export interface SyncStateRow {
  key: string
  value: unknown
}

export class CoachDb extends Dexie {
  clients!: EntityTable<Client, 'id'>
  exercises!: EntityTable<Exercise, 'id'>
  routine_folders!: EntityTable<RoutineFolder, 'id'>
  routines!: EntityTable<Routine, 'id'>
  routine_exercises!: EntityTable<RoutineExercise, 'id'>
  routine_sets!: EntityTable<RoutineSet, 'id'>
  plans!: EntityTable<Plan, 'id'>
  plan_items!: EntityTable<PlanItem, 'id'>
  workouts!: EntityTable<Workout, 'id'>
  workout_exercises!: EntityTable<WorkoutExercise, 'id'>
  workout_sets!: EntityTable<WorkoutSet, 'id'>
  body_measurements!: EntityTable<BodyMeasurement, 'id'>
  settings!: EntityTable<Setting, 'key'>
  payments!: EntityTable<Payment, 'id'>
  sync_queue!: EntityTable<QueueEntry, 'key'>
  sync_state!: EntityTable<SyncStateRow, 'key'>

  constructor(name = 'coach-log') {
    super(name)
    // Every store exists from version 1, even those used by later milestones,
    // so adding the coach screens later needs no data migration.
    // Never change a store without a numbered version() upgrade: the user's
    // history is the only copy.
    this.version(1).stores({
      clients: 'id, name', // is_self is a boolean: IndexedDB cannot index it, scan instead
      exercises: 'id, name, muscle_primary',
      routine_folders: 'id, client_id, position',
      routines: 'id, client_id, [folder_id+position]',
      routine_exercises: 'id, [routine_id+position], exercise_id',
      routine_sets: 'id, [routine_exercise_id+position]',
      plans: 'id, client_id',
      plan_items: 'id, [plan_id+week+weekday]',
      workouts: 'id, status, started_at, [client_id+started_at]',
      workout_exercises: 'id, [workout_id+position], exercise_id',
      workout_sets:
        'id, [workout_exercise_id+position], workout_id, ' +
        '[client_id+exercise_id+performed_at], [client_id+performed_at]',
      body_measurements: 'id, [client_id+type+measured_on]',
      settings: 'key',
    })
    // v2: client credit. A new store and two new fields, filled in for existing rows.
    this.version(2)
      .stores({ payments: 'id, [client_id+paid_at]' })
      .upgrade(async (tx) => {
        await tx.table('clients').toCollection().modify((c) => {
          if (c.session_price_cents === undefined) c.session_price_cents = null
        })
        await tx.table('workouts').toCollection().modify((w) => {
          if (w.price_cents === undefined) w.price_cents = 0
        })
      })
    // v3: bookkeeping for the server sync. Only new stores, no data changes.
    this.version(3).stores({ sync_queue: 'key, ts', sync_state: 'key' })
    installSyncHooks(this)
  }
}

export let db = new CoachDb()

/** Tests open a throwaway database instead of the real one. */
export function switchDatabase(next: CoachDb) {
  db = next
  forgetKept()
}

export const newId = () => crypto.randomUUID()
export const now = () => Date.now()
