import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { adjustRest, skipRest } from './data/workouts'
import { useActiveWorkout, useCurrentClient, useKeepScreenOn } from './hooks'
import { playBeep, useWakeLock, vibrate } from './lib/device'
import { cancelRestPush, cancelStaleRestPush, scheduleRestPush } from './lib/restPush'
import { ActiveWorkoutBanner, TabBar } from './ui/Chrome'
import { resetApproval, startApprovalPolling } from './sync/approval'
import { SideNav, SideSummary } from './ui/SidePanel'
import type { Tab } from './ui/Chrome'
import { formatClock, RestTimerBar, useTick } from './ui/Workout'
import { t } from './i18n'
import { clientName } from './i18n/clientName'

const paths: Record<Tab, string> = { home: '/', workout: '/training', history: '/history', clients: '/clients', profile: '/profile' }

const TAB_ROOTS = new Set(['/', '/training', '/history', '/clients', '/profile'])

function tabOf(pathname: string): Tab {
  if (pathname.startsWith('/history')) return 'history'
  if (pathname.startsWith('/clients') || pathname.startsWith('/plans')) return 'clients'
  if (pathname.startsWith('/training') || pathname.startsWith('/routines') || pathname.startsWith('/exercises')) return 'workout'
  if (pathname.startsWith('/profile')) return 'profile'
  return 'home'
}

export function Layout() {
  const { pathname } = useLocation()
  const navType = useNavigationType()
  // how the new screen comes in: a tab switch fades, going deeper slides from the right, going back from the left
  // decided once per screen, so a later redraw does not restart the animation
  const seen = useRef({ path: pathname, kind: 'page-fade' })
  if (seen.current.path !== pathname) {
    seen.current = { path: pathname, kind: TAB_ROOTS.has(pathname) && navType !== 'POP' ? 'page-fade' : navType === 'POP' ? 'page-back' : 'page-push' }
  }
  const kind = seen.current.kind
  const navigate = useNavigate()
  // the admin hears about accounts waiting for approval (a dot on Profil, a line in the profile)
  useEffect(() => {
    resetApproval()
    return startApprovalPolling()
  }, [])
  const active = useActiveWorkout()
  const client = useCurrentClient()
  const inWorkout = active != null
  const keepScreenOn = useKeepScreenOn()
  // Screens that already show the workout (or its own resume card): no docked banner there
  const onWorkoutScreen = pathname === '/' || pathname === '/workout' || pathname === '/workout/finish' || pathname === '/exercises'
  const endsAt = active?.workout.rest_ends_at ?? null

  useTick(1000, inWorkout && !onWorkoutScreen)
  useWakeLock(inWorkout && keepScreenOn)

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
  const noWorkout = active === null
  useEffect(() => {
    if (!workoutId) {
      // the workout was discarded or finished (or there never was one on this start): drop the alarm that is still on the server
      if (noWorkout) void cancelStaleRestPush()
      return
    }
    if (endsAt == null || endsAt <= Date.now()) {
      void cancelRestPush(workoutId)
      return
    }
    void scheduleRestPush(workoutId, endsAt)
    const id = setTimeout(() => {
      if (document.visibilityState === 'visible') void cancelRestPush(workoutId)
    }, endsAt - Date.now())
    return () => clearTimeout(id)
  }, [workoutId, endsAt, noWorkout])

  const restShown = inWorkout && endsAt != null && pathname !== '/workout/finish'
  // The bar slides away (140 ms) instead of vanishing: for that moment it is drawn from the last end time.
  const restEnd = restShown ? endsAt : null
  const lastEnd = useRef<number | null>(null)
  const [leaving, setLeaving] = useState<number | null>(null)
  useEffect(() => {
    if (restEnd != null) {
      lastEnd.current = restEnd
      setLeaving(null)
      return
    }
    const was = lastEnd.current
    lastEnd.current = null
    if (was == null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setLeaving(was)
    const id = setTimeout(() => setLeaving(null), 140)
    return () => clearTimeout(id)
  }, [restEnd])
  return (
    <div
      className="app-shell min-h-dvh lg:pl-60"
      // --rest-h: how much room the rest banner takes above the tab bar, so buttons fixed there can sit above it
      style={{ paddingTop: 'calc(var(--safe-top) + 0.5rem)', ['--rest-h' as string]: restShown ? '64px' : '0px' }}
    >
     {/* A solid strip over the status-bar area: content never scrolls under the clock, so iOS has nothing to blur there. */}
     <div aria-hidden className="no-print pointer-events-none fixed inset-x-0 top-0 z-20 bg-bg" style={{ height: 'var(--safe-top)' }} />
     <div className="mx-auto flex max-w-[560px] justify-center gap-8 lg:max-w-none lg:px-8 xl:px-10">
      <div className={['w-full max-w-[560px] px-4 lg:max-w-[680px] lg:px-0', inWorkout ? 'pb-52 lg:pb-40' : 'pb-32 lg:pb-12'].join(' ')}>
      {inWorkout && !onWorkoutScreen && active && (
        <Link to="/workout" className="no-print sticky z-10 -mx-4 mb-2 block bg-bg px-4 pb-2 pt-2" style={{ top: 'var(--safe-top)' }} aria-label={t('Späť do prebiehajúceho tréningu')}>
          <ActiveWorkoutBanner client={client ? clientName(client) : ''} elapsed={formatClock((Date.now() - active.workout.started_at) / 1000)} />
        </Link>
      )}
      <div key={pathname} className={kind}>
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </div>
      </div>
      <SideSummary />
     </div>

      {(restShown || leaving != null) && active && (
        <div
          className={['no-print fixed inset-x-0 z-10 mx-auto max-w-[560px] px-4 lg:max-w-[680px]', restShown ? 'rest-in' : 'rest-out'].join(' ')}
          style={{ left: 'var(--side-w)', bottom: 'calc(var(--tabbar-h) + var(--safe-bottom) + 8px)' }}
        >
          <RestTimerBar endsAt={restShown ? endsAt : leaving} onAdd={(s) => void adjustRest(active.workout.id, s)} onSkip={() => { if (restShown) void skipRest(active.workout.id) }} />
        </div>
      )}
      <TabBar current={tabOf(pathname)} onChange={(t) => navigate(paths[t])} />
      <SideNav current={tabOf(pathname)} onChange={(t) => navigate(paths[t])} />
    </div>
  )
}
