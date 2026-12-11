import { useEffect } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { adjustRest, skipRest } from './data/workouts'
import { useActiveWorkout, useCurrentClient } from './hooks'
import { playBeep, useWakeLock, vibrate } from './lib/device'
import { cancelRestPush, scheduleRestPush } from './lib/restPush'
import { ActiveWorkoutBanner, TabBar } from './ui/Chrome'
import type { Tab } from './ui/Chrome'
import { formatClock, RestTimerBar, useTick } from './ui/Workout'
import { t } from './i18n'
import { clientName } from './i18n/clientName'

const paths: Record<Tab, string> = { home: '/', workout: '/training', history: '/history', clients: '/clients', profile: '/profile' }

function tabOf(pathname: string): Tab {
  if (pathname.startsWith('/history')) return 'history'
  if (pathname.startsWith('/clients') || pathname.startsWith('/plans')) return 'clients'
  if (pathname.startsWith('/training') || pathname.startsWith('/routines') || pathname.startsWith('/exercises')) return 'workout'
  if (pathname.startsWith('/profile')) return 'profile'
  return 'home'
}

export function Layout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const active = useActiveWorkout()
  const client = useCurrentClient()
  const inWorkout = active != null
  // Screens that already show the workout (or its own resume card): no docked banner there
  const onWorkoutScreen = pathname === '/' || pathname === '/workout' || pathname === '/workout/finish' || pathname === '/exercises'
  const endsAt = active?.workout.rest_ends_at ?? null

  useTick(1000, inWorkout && !onWorkoutScreen)
  useWakeLock(inWorkout)

  // Sound and vibration when the rest ends, while the app is open. The visible
  // timer reads the clock itself, so it is right even if this never fires.
  useEffect(() => {
    if (endsAt == null) return
    const ms = endsAt - Date.now()
    if (ms <= 0) return
    const id = setTimeout(() => {
      playBeep()
      vibrate()
    }, ms)
    return () => clearTimeout(id)
  }, [endsAt])

  // A notification for when the phone is locked: the server sends it unless the app is open when the rest ends
  const workoutId = active?.workout.id
  useEffect(() => {
    if (!workoutId) return
    if (endsAt == null || endsAt <= Date.now()) {
      void cancelRestPush(workoutId)
      return
    }
    void scheduleRestPush(workoutId, endsAt)
    const id = setTimeout(() => {
      if (document.visibilityState === 'visible') void cancelRestPush(workoutId)
    }, endsAt - Date.now())
    return () => clearTimeout(id)
  }, [workoutId, endsAt])

  return (
    <div className="app-shell mx-auto min-h-dvh max-w-[560px] px-4" style={{ paddingTop: 'var(--safe-top)', paddingBottom: inWorkout ? '13rem' : '8rem' }}>
      {inWorkout && !onWorkoutScreen && active && (
        <Link to="/workout" className="no-print sticky top-0 z-10 -mx-4 mb-2 block bg-bg px-4 pb-2 pt-2" aria-label={t('Späť do prebiehajúceho tréningu')}>
          <ActiveWorkoutBanner client={client ? clientName(client) : ''} elapsed={formatClock((Date.now() - active.workout.started_at) / 1000)} />
        </Link>
      )}
      <Outlet />

      {inWorkout && endsAt != null && pathname !== '/workout/finish' && active && (
        <div
          className="no-print fixed inset-x-0 z-10 mx-auto max-w-[560px] px-4"
          style={{ bottom: 'calc(var(--tabbar-h) + var(--safe-bottom) + 8px)' }}
        >
          <RestTimerBar endsAt={endsAt} onAdd={(s) => void adjustRest(active.workout.id, s)} onSkip={() => void skipRest(active.workout.id)} />
        </div>
      )}
      <TabBar current={tabOf(pathname)} onChange={(t) => navigate(paths[t])} />
    </div>
  )
}
