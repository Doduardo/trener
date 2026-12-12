import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { initData } from './data/core'
import { useLang } from './i18n'
import { AuthGate } from './sync/SyncProvider'
import { DesignPage } from './DesignPage'
import { Layout } from './Layout'
import { ClientDetail } from './screens/ClientDetail'
import { ClientReport } from './screens/ClientReport'
import { PlanEditor } from './screens/PlanEditor'
import { Clients } from './screens/Clients'
import { ExerciseDetail } from './screens/ExerciseDetail'
import { ExercisePicker } from './screens/ExercisePicker'
import { Finish } from './screens/Finish'
import { History } from './screens/History'
import { Home } from './screens/Home'
import { Profile } from './screens/Profile'
import { ProfileBackup, ProfileApproval, ProfileImport, ProfileSettings } from './screens/ProfilePages'
import { RoutineEditor } from './screens/RoutineEditor'
import { RoutineView } from './screens/RoutineView'
import { Routines } from './screens/Routines'
import { Training } from './screens/Training'
import { WorkoutDetail } from './screens/WorkoutDetail'
import { WorkoutScreen } from './screens/Workout'
import { useRole } from './lib/role'
import { t } from './i18n'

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

function Main() {
  const [boot, setBoot] = useState<Boot>('loading')
  const lang = useLang()

  useEffect(() => {
    initData()
      .then(() => {
        // Ask the browser not to clear our data when space is low. Not guaranteed; backups matter.
        void navigator.storage?.persist?.()
        setBoot('ready')
      })
      .catch(() => setBoot('failed'))
  }, [])

  if (boot === 'loading') return <p className="p-6 text-muted">{t('Načítavam…')}</p>
  if (boot === 'failed')
    return (
      <main className="mx-auto max-w-[560px] p-6">
        <h1 className="mb-2 text-xl font-bold">{t('Úložisko nefunguje')}</h1>
        <p className="text-muted">{t('Tento prehliadač nedovolil uložiť dáta do telefónu. Skús otvoriť appku v bežnom (nie súkromnom) okne prehliadača a nezakazuj ukladanie údajov stránok.')}</p>
      </main>
    )

  return (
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
  )
}
