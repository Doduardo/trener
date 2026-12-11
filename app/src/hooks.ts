import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCredit } from './data/clients'
import { DEFAULT_REST_SECONDS, getCurrentClient, getSetting } from './data/core'
import type { Unit } from './data/core'
import { getAgenda } from './data/plans'
import { listRoutines } from './data/routines'
import { getActiveWorkout, startWorkout, WorkoutError } from './data/workouts'

/** undefined while loading, null when no workout is in progress. */
export function useActiveWorkout() {
  return useLiveQuery(() => getActiveWorkout(), [], undefined)
}

export function useCurrentClient() {
  return useLiveQuery(() => getCurrentClient(), [], undefined)
}

export function useUnit(): Unit {
  return useLiveQuery(async () => ((await getSetting('unit')) === 'lb' ? 'lb' : 'kg'), [], 'kg') as Unit
}

/** The credit of one client, kept current as payments and workouts change. undefined while loading. */
export function useCredit(clientId: string | undefined) {
  return useLiveQuery(() => (clientId ? getCredit(clientId) : undefined), [clientId], undefined)
}

export function useRestSeconds(): number {
  return useLiveQuery(async () => Number((await getSetting('default_rest_seconds')) ?? DEFAULT_REST_SECONDS), [], DEFAULT_REST_SECONDS)
}

/** The routines and folders of one client. undefined while loading. */
export function useRoutines(clientId: string | undefined) {
  return useLiveQuery(() => (clientId ? listRoutines(clientId) : undefined), [clientId], undefined)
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
          ? 'Už prebieha iný tréning. Dokonči ho alebo ho zahoď.'
          : 'Tréning sa nepodarilo spustiť. Skús to znova.',
      )
    }
  }
  return { start, busy, error, clearError: () => setError(null) }
}

/** What the client is meant to train today and next, from their scheduled plans. undefined while loading. */
export function useAgenda(clientId: string | undefined) {
  return useLiveQuery(() => (clientId ? getAgenda(clientId) : undefined), [clientId], undefined)
}
