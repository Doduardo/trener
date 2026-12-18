import { lazy, useEffect, useState } from 'react'
import { Splash } from './ui/Splash'
import type { ComponentType, ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { initData } from './data/core'
import { useLang } from './i18n'
import { AuthGate } from './sync/SyncProvider'
import { Layout } from './Layout'
import { ExerciseDetail } from './screens/ExerciseDetail'
import { ExercisePicker } from './screens/ExercisePicker'
import { Finish } from './screens/Finish'
import { Home } from './screens/Home'
import { Profile } from './screens/Profile'
import { RoutineView } from './screens/RoutineView'
import { Training } from './screens/Training'
import { WorkoutScreen } from './screens/Workout'
import { useRole } from './lib/role'
import { t } from './i18n'

// Screens a phone that only logs sets rarely opens load on first use (they are still kept for offline use)
const loaders: (() => Promise<unknown>)[] = []
const named = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) => {
  loaders.push(load)
  return lazy(() => load().then((m) => ({ default: m[name] })))
}
/** Fetch the screens loaded on first use once the app is quiet, so opening one later does not wait for the network. */
function preloadScreens() {
  const run = () => loaders.forEach((l) => void l().catch(() => {}))
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}
const DesignPage = named(() => import('./DesignPage'), 'DesignPage')
const ClientDetail = named(() => import('./screens/ClientDetail'), 'ClientDetail')
const ClientReport = named(() => import('./screens/ClientReport'), 'ClientReport')
const PlanEditor = named(() => import('./screens/PlanEditor'), 'PlanEditor')
const Clients = named(() => import('./screens/Clients'), 'Clients')
const History = named(() => import('./screens/History'), 'History')
const RoutineEditor = named(() => import('./screens/RoutineEditor'), 'RoutineEditor')
const Routines = named(() => import('./screens/Routines'), 'Routines')
const WorkoutDetail = named(() => import('./screens/WorkoutDetail'), 'WorkoutDetail')
const ProfileBackup = named(() => import('./screens/ProfilePages'), 'ProfileBackup')
const ProfileApproval = named(() => import('./screens/ProfilePages'), 'ProfileApproval')
const ProfileImport = named(() => import('./screens/ProfilePages'), 'ProfileImport')
const ProfileSettings = named(() => import('./screens/ProfilePages'), 'ProfileSettings')

type Boot = 'loading' | 'ready' | 'failed'

/** Screens about clients and plans: an account that only logs its own workouts goes home instead. */
function CoachOnly({ children }: { children: ReactNode }) {
  const role = useRole()
  if (role === undefined) return null
  return role === 'self' ? <Navigate to="/" replace /> : <>{children}</>
}

export default function App() {
  // With a server configured, a login comes first; the app itself starts after the first sync decision
  return (
    <AuthGate>
      <Main />
    </AuthGate>
  )
}

const SPLASH_MS = 900 // the drawn F, its fill and the word take this long; a quicker start still lets them finish
const SPLASH_OUT_MS = 220

function Main() {
  const [boot, setBoot] = useState<Boot>('loading')
  const [splash, setSplash] = useState<'on' | 'out' | 'off'>('on')
  const lang = useLang()

  useEffect(() => {
    const t0 = performance.now()
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    initData()
      .then(() => {
        // Ask the browser not to clear our data when space is low. Not guaranteed; backups matter.
        void navigator.storage?.persist?.()
        setBoot('ready')
        preloadScreens()
        // the app draws under the mark, which then fades away over it
        const wait = calm ? 0 : Math.max(0, SPLASH_MS - (performance.now() - t0))
        setTimeout(() => setSplash('out'), wait)
        setTimeout(() => setSplash('off'), wait + (calm ? 0 : SPLASH_OUT_MS))
      })
      .catch(() => {
        setBoot('failed')
        setSplash('off')
      })
  }, [])

  if (boot === 'loading') return <Splash />
  if (boot === 'failed')
    return (
      <main className="mx-auto max-w-[560px] p-6">
        <h1 className="mb-2 text-xl font-bold">{t('Úložisko nefunguje')}</h1>
        <p className="text-muted">{t('Tento prehliadač nedovolil uložiť dáta do telefónu. Skús otvoriť appku v bežnom (nie súkromnom) okne prehliadača a nezakazuj ukladanie údajov stránok.')}</p>
      </main>
    )

  return (
    <>
    {splash !== 'off' && <Splash leaving={splash === 'out'} />}
    <HashRouter key={lang}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="workout" element={<WorkoutScreen />} />
          <Route path="workout/finish" element={<Finish />} />
          <Route path="exercises" element={<ExercisePicker />} />
          <Route path="exercises/:id" element={<ExerciseDetail />} />
          <Route path="training" element={<Training />} />
          <Route path="routines" element={<Navigate to="/training" replace />} />
          <Route path="routines/manage" element={<Routines />} />
          <Route path="routines/new" element={<RoutineEditor />} />
          <Route path="routines/:id" element={<RoutineView />} />
          <Route path="routines/:id/edit" element={<RoutineEditor />} />
          <Route path="history" element={<History />} />
          <Route path="history/:id" element={<WorkoutDetail />} />
          <Route path="clients" element={<CoachOnly><Clients /></CoachOnly>} />
          <Route path="overview" element={<Navigate to="/" replace />} />
          <Route path="clients/:id" element={<CoachOnly><ClientDetail /></CoachOnly>} />
          <Route path="clients/:id/report" element={<CoachOnly><ClientReport /></CoachOnly>} />
          <Route path="clients/:clientId/plans/new" element={<CoachOnly><PlanEditor /></CoachOnly>} />
          <Route path="plans/:id" element={<CoachOnly><PlanEditor /></CoachOnly>} />
          <Route path="profile" element={<Profile />} />
          <Route path="profile/settings" element={<ProfileSettings />} />
          <Route path="profile/backup" element={<ProfileBackup />} />
          <Route path="profile/import" element={<ProfileImport />} />
          <Route path="profile/approval" element={<ProfileApproval />} />
          <Route path="design" element={<DesignPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
    </>
  )
}
