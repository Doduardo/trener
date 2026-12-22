import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCredit, listClients, recentClients, setCurrentClient } from './data/clients'
import { DEFAULT_REST_SECONDS, getCurrentClient, getSetting } from './data/core'
import type { Unit } from './data/core'
import { clientBoard, coachOverview, todayForAll, upcomingForAll } from './data/overview'
import { getAgenda } from './data/plans'
import { listRoutines } from './data/routines'
import { getActiveWorkoutBase, getExerciseHistory, listAllWorkouts, listWorkouts, startFromWorkout, withHistory, startWorkout, WorkoutError, workoutNumbers } from './data/workouts'
import { t } from './i18n'
import { useDay } from './lib/day'
import { useKeptQuery } from './lib/kept'
import { useIsCoach } from './lib/role'
import { weekSummary } from './data/week'

/** undefined while loading, null when no workout is in progress. */
/** The running workout as it is now (no history: see useActiveWorkoutWithHistory). */
export function useActiveWorkout() {
  return useLiveQuery(() => getActiveWorkoutBase(), [], undefined)
}

/**
 * The running workout with last time's values and records, for the workout screen. The history is its own live query,
 * so typing into a set re-reads only this workout, not the client's past.
 */
export function useActiveWorkoutWithHistory() {
  const base = useActiveWorkout()
  const w = base?.workout
  const exercises = base?.exercises.map((e) => e.exercise)
  const key = exercises?.map((e) => e.id + ':' + e.type).join(',') ?? ''
  const history = useLiveQuery(
    () => (w && exercises ? getExerciseHistory(w.client_id, w.started_at, exercises) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for the exercise list
    [w?.client_id, w?.started_at, key],
  )
  return useMemo(() => (base ? withHistory(base, history) : base), [base, history])
}

export function useCurrentClient() {
  return useKeptQuery('current-client', () => getCurrentClient(), [])
}

export function useUnit(): Unit {
  return useKeptQuery<Unit>('unit', async () => ((await getSetting('unit')) === 'lb' ? 'lb' : 'kg'), [], 'kg')
}

/** The credit of one client, kept current as payments and workouts change. undefined while loading. */
export function useCredit(clientId: string | undefined) {
  return useLiveQuery(() => (clientId ? getCredit(clientId) : undefined), [clientId], undefined)
}

export function useRestSeconds(): number {
  return useLiveQuery(async () => Number((await getSetting('default_rest_seconds')) ?? DEFAULT_REST_SECONDS), [], DEFAULT_REST_SECONDS)
}

/** Keep the screen on during a workout. On unless the user turned it off in the settings. */
export function useKeepScreenOn(): boolean {
  return useLiveQuery(async () => (await getSetting('keep_screen_on')) !== '0', [], true)
}

/** The routines and folders of one client. undefined while loading. */
export function useRoutines(clientId: string | undefined) {
  return useKeptQuery('routines:' + clientId, () => (clientId ? listRoutines(clientId) : undefined), [clientId])
}

/** Start a workout from a routine and open it. `error` is a sentence for the screen. */
export function useStartRoutine(clientId: string | undefined) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function start(routineId: string) {
    if (!clientId || busy) return
    setBusy(true)
    setError(null)
    try {
      await startWorkout(clientId, routineId)
      navigate('/workout')
    } catch (e) {
      setBusy(false)
      setError(
        e instanceof WorkoutError && e.code === 'already_active'
          ? t('Už prebieha iný tréning. Dokonči ho alebo ho zahoď.')
          : t('Tréning sa nepodarilo spustiť. Skús to znova.'),
      )
    }
  }
  return { start, busy, error, clearError: () => setError(null) }
}

/** What the client is meant to train today and next, from their scheduled plans. undefined while loading. */
export function useAgenda(clientId: string | undefined) {
  const day = useDay()
  return useKeptQuery('agenda:' + clientId + ':' + day, () => (clientId ? getAgenda(clientId, day) : undefined), [clientId, day])
}

/**
 * Start a workout for any client, not just the current one: the client becomes the current one first, so every
 * screen follows. `error` is a sentence for the screen.
 */
export function useStartFor() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(go: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await go()
      navigate('/workout')
    } catch (e) {
      setBusy(false)
      setError(
        e instanceof WorkoutError && e.code === 'already_active'
          ? t('Už prebieha iný tréning. Dokonči ho alebo ho zahoď.')
          : t('Tréning sa nepodarilo spustiť. Skús to znova.'),
      )
    }
  }
  return {
    busy,
    error,
    clearError: () => setError(null),
    /** A routine of that client. */
    routine: (clientId: string, routineId: string) =>
      run(async () => {
        await setCurrentClient(clientId)
        await startWorkout(clientId, routineId)
      }),
    /** An empty workout for that client. */
    empty: (clientId: string) =>
      run(async () => {
        await setCurrentClient(clientId)
        await startWorkout(clientId)
      }),
    /** The same exercises and sets as a finished workout. */
    repeat: (clientId: string, workoutId: string) =>
      run(async () => {
        await setCurrentClient(clientId)
        await startFromWorkout(workoutId)
      }),
  }
}

/** What every client is meant to train today. undefined while loading. */
export function useToday() {
  const day = useDay()
  const coach = useIsCoach()
  return useKeptQuery('today:' + day + ':' + coach, async () => (await todayForAll()).filter((x) => coach || x.client.is_self), [day, coach])
}

/** Whose data the lists show: everyone for a coach, only yourself for someone who trains alone. undefined while loading. */
export function useVisibleClients() {
  const coach = useIsCoach()
  return useKeptQuery('clients:' + coach, async () => (await listClients()).filter((c) => coach || c.is_self), [coach])
}

export type Whose = 'all' | 'mine' | 'clients'
/** The last finished workouts: of everyone, your own, or the clients'. Who trains alone always gets only their own. undefined while loading. */
export function useLatestWorkouts(n: number, whose: Whose) {
  const coach = useIsCoach()
  const which = coach ? whose : 'mine'
  return useKeptQuery('latest:' + n + ':' + which, async () => {
    if (which === 'all') return listAllWorkouts(n)
    const me = (await listClients()).find((c) => c.is_self)
    if (which === 'clients') return listAllWorkouts(n, me?.id)
    return me ? listWorkouts(me.id, n) : []
  }, [n, which])
}

/** The clients who trained most recently, for quick switching. undefined while loading. */
export function useRecentClients() {
  return useKeptQuery('recent-clients', () => recentClients(5), [])
}

/** What is planned after today for every client, soonest first. undefined while loading. */
export function useUpcoming() {
  const day = useDay()
  const coach = useIsCoach()
  return useKeptQuery('upcoming:' + day + ':' + coach, async () => (await upcomingForAll()).filter((x) => coach || x.client.is_self), [day, coach])
}

/** The gym's name and address as one line, the place of calendar events. Empty when neither is set. */
export function useGymPlace(): string {
  return useLiveQuery(
    async () =>
      [(await getSetting('gym_name')) ?? '', (await getSetting('gym_address')) ?? ''].map((x) => x.trim()).filter(Boolean).join(', '),
    [],
    '',
  )
}

/** Who needs a look, and the week in numbers. undefined while loading. */
export function useCoachOverview() {
  const day = useDay()
  return useKeptQuery('overview:' + day, () => coachOverview(), [day])
}

/** Every client with credit, last training, next session and what needs a look. undefined while loading. */
export function useClientBoard() {
  const day = useDay()
  return useKeptQuery('board:' + day, () => clientBoard(), [day])
}

const EMPTY_NUMBERS = new Map<string, number>()

/** The running number of each finished workout (see workoutNumbers). Empty while loading. */
export function useWorkoutNumbers(): Map<string, number> {
  return useKeptQuery('workout-numbers', () => workoutNumbers(), [], EMPTY_NUMBERS)
}

/** This week of the account's own training (workouts against the goal, streak, muscles of 7 days). undefined while loading. */
export function useMyWeek() {
  const day = useDay()
  return useKeptQuery('my-week:' + day, async () => {
    const client = (await listClients()).find((c) => c.is_self)
    return client ? { client, week: await weekSummary(client.id) } : null
  }, [day])
}

/** This week of one client. undefined while loading. */
export function useWeekOf(clientId: string) {
  const day = useDay()
  return useKeptQuery('week:' + clientId + ':' + day, () => weekSummary(clientId), [clientId, day])
}
