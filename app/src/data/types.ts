// Row types. They mirror replica/schema.sql. Booleans are real booleans in
// IndexedDB (they are 0/1 in the SQL reference). Times are UTC epoch ms.
// Weights are always kg.

export type ExerciseType =
  | 'weight_reps'
  | 'bodyweight_reps'
  | 'weighted_bodyweight'
  | 'assisted_bodyweight'
  | 'duration'
  | 'weight_duration'
  | 'distance_duration'

export type SetType = 'normal' | 'warm_up' | 'drop' | 'failure'

export interface Client {
  id: string
  name: string
  notes: string
  is_self: boolean
  /** For calendar invitations. Missing or empty: none. */
  email?: string
  /** The coach's words on the printed report. Missing or empty: not printed. */
  report_title?: string
  report_note?: string
  /** Price of one session in euro cents. null = this client is not charged per session. */
  session_price_cents: number | null
  archived: boolean
  created_at: number
  updated_at: number
}

/**
 * Money paid by a client (positive) or written off (negative), in euro cents.
 * The balance is computed: payments minus the price charged on each finished workout.
 */
export interface Payment {
  id: string
  client_id: string
  amount_cents: number
  paid_at: number
  note: string
  created_at: number
}

export interface Exercise {
  id: string
  name: string
  muscle_primary: string
  muscles_secondary: string[]
  equipment: string
  type: ExerciseType
  is_custom: boolean
  /** 'mine': published to the shared list by this account; 'theirs': copied from another account's shared exercise */
  share?: 'mine' | 'theirs'
  archived: boolean
  created_at: number
  updated_at: number
}

export interface RoutineFolder {
  id: string
  client_id: string | null
  name: string
  position: number
  created_at: number
  updated_at: number
}

export interface Routine {
  id: string
  client_id: string | null
  folder_id: string | null
  name: string
  notes: string
  position: number
  created_at: number
  updated_at: number
}

export interface RoutineExercise {
  id: string
  routine_id: string
  exercise_id: string
  position: number
  superset_group: number | null
  rest_seconds: number | null
  notes: string
}

export interface RoutineSet {
  id: string
  routine_exercise_id: string
  position: number
  set_type: SetType
  target_weight_kg: number | null
  target_reps_min: number | null
  target_reps_max: number | null
  target_duration_s: number | null
}

export interface Plan {
  id: string
  client_id: string | null
  name: string
  weeks: number
  start_date: string | null
  notes: string
  /** One workout on one day, scheduled by itself, not a programme of weeks. Missing on older rows. */
  single?: boolean
  /** Start time of a single workout, "HH:MM" local. Missing: no particular time that day. */
  time?: string
  created_at: number
  updated_at: number
}

export interface PlanItem {
  id: string
  plan_id: string
  routine_id: string
  week: number
  weekday: number
}

export interface Workout {
  id: string
  client_id: string
  routine_id: string | null
  title: string
  notes: string
  status: 'active' | 'done'
  /** Price charged to the client for this session, fixed when it was saved. 0 = free. */
  price_cents: number
  started_at: number
  ended_at: number | null
  rest_ends_at: number | null
  created_at: number
  updated_at: number
}

export interface WorkoutExercise {
  id: string
  workout_id: string
  exercise_id: string
  position: number
  superset_group: number | null
  rest_seconds: number | null
  notes: string
}

export interface WorkoutSet {
  id: string
  workout_exercise_id: string
  workout_id: string
  client_id: string
  exercise_id: string
  position: number
  set_type: SetType
  weight_kg: number | null
  reps: number | null
  duration_s: number | null
  distance_m: number | null
  rpe: number | null
  completed: boolean
  completed_at: number | null
  performed_at: number
  /** Goals copied from the routine this set came from. Rows from before routines have none. */
  target_weight_kg?: number | null
  target_reps_min?: number | null
  target_reps_max?: number | null
  target_duration_s?: number | null
  /** While a timed set runs on the stopwatch: when it was started. */
  timer_started_at?: number | null
}

export interface BodyMeasurement {
  id: string
  client_id: string
  measured_on: string
  type: string
  value: number
  created_at: number
}

export interface Setting {
  key: string
  value: string
}
