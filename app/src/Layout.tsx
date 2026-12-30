import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { narrow, playGhost, takeGhost } from './lib/pageMotion'
import type { PageMove } from './lib/pageMotion'
import { takeFlight } from './lib/flight'
import { Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { adjustRest, isForgotten, skipRest } from './data/workouts'
import { useActiveWorkout, useCurrentClient, useKeepScreenOn } from './hooks'
import { playBeep, useWakeLock, vibrate } from './lib/device'
import { cancelRestPush, cancelStaleRestPush, scheduleRestPush } from './lib/restPush'
import { TabBar, WorkoutDock } from './ui/Chrome'
import type { WorkoutDockInfo } from './ui/Chrome'
import type { ActiveWorkoutBase } from './data/workouts'
import { resetApproval, startApprovalPolling } from './sync/approval'
import { SideNav } from './ui/SidePanel'
import type { Tab } from './ui/Chrome'
import { RestTimerBar, useTick } from './ui/Workout'
import { exName } from './i18n/exercises'
import { clientName } from './i18n/clientName'

const paths: Record<Tab, string> = { home: '/', workout: '/training', history: '/history', clients: '/clients', profile: '/profile' }

/** The clock is seen reaching 0:00 for this long, then the rest bar slides away. */
const REST_ZERO_MS = 250

const TAB_ROOTS = new Set(['/', '/training', '/history', '/clients', '/profile'])
/** How far each screen was scrolled when it was left. */
const places = new Map<string, number>()
const TAB_ORDER: Tab[] = ['home', 'workout', 'history', 'clients', 'profile']

/** The class the new screen comes in with, for each way of moving (lib/pageMotion plays the old one out). */
const ENTER: Record<PageMove, string> = { 'tab-right': 'page-tab-r', 'tab-left': 'page-tab-l', cover: 'page-cover', uncover: 'page-uncover', push: 'page-push', back: 'page-back' }

// the workout itself belongs with Tréning for moving between screens
const moveTab = (path: string): Tab => (path.startsWith('/workout') ? 'workout' : tabOf(path))

function moveOf(from: string, to: string, pop: boolean): PageMove {
  const a = TAB_ORDER.indexOf(moveTab(from))
  const b = TAB_ORDER.indexOf(moveTab(to))
  if (a !== b) return b > a ? 'tab-right' : 'tab-left'
  // in the same tab: back up (the back button, or the tab's own button from deeper in it), or deeper
  const out = pop || TAB_ROOTS.has(to) || (to === '/profile/settings' && from.startsWith('/profile/'))
  if (narrow()) return out ? 'uncover' : 'cover'
  return out ? 'back' : 'push'
}

function tabOf(pathname: string): Tab {
  if (pathname.startsWith('/history')) return 'history'
  if (pathname.startsWith('/clients') || pathname.startsWith('/plans')) return 'clients'
  if (pathname.startsWith('/training') || pathname.startsWith('/routines') || pathname.startsWith('/exercises')) return 'workout'
  if (pathname.startsWith('/profile')) return 'profile'
  return 'home'
}

/** Scrolls a new screen to where it starts. It stands before the screen, so a screen that keeps its own place has the last word. */
function StartAt({ place }: { place: React.RefObject<number | null> }) {
  useLayoutEffect(() => {
    if (place.current != null) window.scrollTo(0, place.current)
    place.current = null
  }, [place])
  return null
}

export function Layout() {
  const { pathname } = useLocation()
  const navType = useNavigationType()
  // how the screens change (lib/pageMotion): decided once per screen, so a later redraw does not restart it
  const screen = useRef<HTMLDivElement>(null)
  const ghost = useRef<ReturnType<typeof takeGhost>>(null)
  const seen = useRef<{ path: string; kind: string; at?: { left: number; top: number } }>({ path: pathname, kind: 'page-fade' })
  const startAt = useRef<number | null>(null)
  if (seen.current.path !== pathname) {
    // a workout flying to or from its detail is the animation itself (lib/flight): no slide on top of it
    const flew = takeFlight()
    const move = flew ? null : moveOf(seen.current.path, pathname, navType === 'POP')
    // the old screen is still on the page here, before React swaps it: copy it to play out
    ghost.current = takeGhost(screen.current, move)
    places.set(seen.current.path, window.scrollY)
    const out = navType === 'POP' || TAB_ROOTS.has(pathname) || (pathname === '/profile/settings' && seen.current.path.startsWith('/profile/'))
    startAt.current = out ? (places.get(pathname) ?? 0) : 0
    seen.current = { path: pathname, kind: move ? ENTER[move] : '', at: ghost.current ?? undefined }
  }
  const kind = seen.current.kind
  useLayoutEffect(() => {
    if (ghost.current) playGhost(ghost.current)
    ghost.current = null
    // the cover's page colour is only for the slide: once in, the screen is an ordinary one again
    const el = screen.current
    if (!el?.classList.contains('page-cover')) return
    const done = (e: AnimationEvent) => {
      if (e.target === el && !e.pseudoElement) el.classList.remove('page-cover')
    }
    el.addEventListener('animationend', done)
    return () => el.removeEventListener('animationend', done)
  }, [pathname])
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
  // The workout screen and its own sub-screens show the workout themselves; every other screen gets the strip above the tab bar
  const onWorkoutScreen = pathname === '/workout' || pathname === '/workout/finish' || pathname === '/exercises'
  const docked = inWorkout && !onWorkoutScreen
  const endsAt = active?.workout.rest_ends_at ?? null

  useTick(1000, docked)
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

  // A rest that is over is cleared, so the bar goes away by itself. Only while the app is on the screen: clearing it
  // also takes back the notification, which must still come when the app is in the background.
  const restOf = active?.workout.id
  useEffect(() => {
    if (!restOf || endsAt == null) return
    const clear = () => {
      if (document.visibilityState === 'visible' && Date.now() >= endsAt) void skipRest(restOf)
    }
    const id = setTimeout(clear, Math.max(0, endsAt + REST_ZERO_MS - Date.now()))
    document.addEventListener('visibilitychange', clear)
    return () => {
      clearTimeout(id)
      document.removeEventListener('visibilitychange', clear)
    }
  }, [restOf, endsAt])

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

  // the rest bar with its buttons is on the workout screen (and the picker over it); elsewhere the strip counts the rest down
  const restShown = inWorkout && endsAt != null && (pathname === '/workout' || pathname === '/exercises')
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
      className="app-shell min-h-dvh lg:pl-[var(--side-w)]"
      // --rest-h: how much room the rest bar or the workout strip takes above the tab bar, so buttons fixed there can sit above it
      style={{ paddingTop: 'calc(var(--safe-top) + 0.5rem)', ['--rest-h' as string]: restShown || docked ? '76px' : '0px' }}
    >
     {/* A solid strip over the status-bar area: content never scrolls under the clock, so iOS has nothing to blur there. */}
     <div aria-hidden className="no-print pointer-events-none fixed inset-x-0 top-0 z-20 bg-bg" style={{ height: 'var(--safe-top)' }} />
     {/* every screen starts at the same left edge; how wide it gets is its own matter (ui/Page, and `main` in tokens.css) */}
      <div className={['mx-auto w-full max-w-[560px] px-4 md:max-w-[720px] lg:max-w-[1600px] lg:px-8 2xl:px-10', inWorkout ? 'pb-52 lg:pb-40' : 'pb-32 lg:pb-12'].join(' ')}>
      <div
        key={pathname}
        ref={screen}
        className={kind}
        // where the screen sits on the page, so the cover's page colour reaches the screen's edges
        style={seen.current.at ? ({ '--gx': -seen.current.at.left + 'px', '--gy': -seen.current.at.top + 'px' } as React.CSSProperties) : undefined}
      >
        <StartAt place={startAt} />
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </div>
      </div>

      {(restShown || leaving != null) && active && (
        <div
          className={['pin-bottom no-print fixed inset-x-0 z-10 mx-auto max-w-[560px] px-4 md:max-w-[720px] lg:mx-0 lg:max-w-[824px] lg:px-8 2xl:px-10', restShown ? 'rest-in' : 'rest-out'].join(' ')}
          style={{ left: 'var(--side-w)', bottom: 'calc(var(--tabbar-h) + var(--safe-bottom) + 8px)' }}
        >
          <RestTimerBar endsAt={restShown ? endsAt : leaving} onAdd={(s) => void adjustRest(active.workout.id, s)} onSkip={() => { if (restShown) void skipRest(active.workout.id) }} />
        </div>
      )}
      {docked && active && (
        <div className="pin-bottom no-print rest-in fixed inset-x-0 z-10 mx-auto max-w-[432px] px-4 lg:mx-0 lg:max-w-[624px] lg:px-8 2xl:px-10" style={{ left: 'var(--side-w)', bottom: 'calc(var(--tabbar-h) + var(--safe-bottom) + 8px)' }}>
          <WorkoutDock
            info={{ ...dockInfo(active), forgotten: isForgotten(active) }}
            client={client && !client.is_self ? clientName(client) : ''}
            startedAt={active.workout.started_at}
            restEndsAt={endsAt}
            onOpen={() => navigate('/workout')}
          />
        </div>
      )}
      <TabBar current={tabOf(pathname)} onChange={(t) => navigate(paths[t])} />
      <SideNav current={tabOf(pathname)} onChange={(t) => navigate(paths[t])} />
    </div>
  )
}

/** The exercise being done now (the first with a set not ticked), which set, and how far the workout is. */
export function dockInfo(active: ActiveWorkoutBase): WorkoutDockInfo {
  const all = active.exercises.flatMap((e) => e.sets)
  const done = all.filter((s) => s.completed).length
  const now = active.exercises.find((e) => e.sets.some((s) => !s.completed))
  if (!now) {
    const last = active.exercises.at(-1)
    return { exercise: last ? exName(last.exercise.name) : null, set: (last?.sets.length ?? 0) + 1, sets: last?.sets.length ?? 0, done, total: all.length }
  }
  return { exercise: exName(now.exercise.name), set: now.sets.findIndex((s) => !s.completed) + 1, sets: now.sets.length, done, total: all.length }
}
