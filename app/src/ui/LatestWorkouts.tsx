import { RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { listClients } from '../data/clients'
import { useActiveWorkout, useLatestWorkouts, useStartFor, useUnit } from '../hooks'
import type { Whose } from '../hooks'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'
import { useKeptQuery } from '../lib/kept'
import { useIsCoach } from '../lib/role'
import { Button } from './Button'
import { WorkoutLines } from './WorkoutLines'

/** The three latest workouts, the newest with a button to repeat it. Nothing while there are none. */
export function LatestWorkouts({ whose }: { whose: Whose }) {
  const coach = useIsCoach()
  const active = useActiveWorkout()
  const unit = useUnit()
  const starter = useStartFor()
  const latest = useLatestWorkouts(3, whose)
  const names = useKeptQuery('client-names-all', async () => new Map((await listClients(true)).map((c) => [c.id, clientName(c)])), [])
  if (!latest || latest.length === 0) return null
  return (
    <section aria-labelledby="latest-title">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="latest-title" className="meta slash">{t('Posledné tréningy')}</h2>
        <Link to="/history" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-accent-text">{t('Celá história')}</Link>
      </div>
      {starter.error && (
        <p role="alert" className="mb-3 rounded-md bg-danger-soft p-3 text-sm text-danger-text" onClick={starter.clearError}>
          {starter.error}
        </p>
      )}
      <ul className="ledger">
        {latest.map((it, i) => {
          const w = it.workout
          const name = coach && whose !== 'mine' ? names?.get(w.client_id) : undefined
          return (
            <li key={w.id} className="flex items-center gap-2">
              <Link to={'/history/' + w.id} className="row-link min-w-0 flex-1 py-3">
                <p className="workout-name line-clamp-2">{w.title || t('Tréning')}</p>
                <WorkoutLines item={it} unit={unit} clientName={name} />
              </Link>
              {i === 0 && it.exercises.length > 0 && !active && (
                <Button variant="secondary" size="icon" aria-label={t('Zopakovať tento tréning')} title={t('Zopakovať tento tréning')} disabled={starter.busy} onClick={() => void starter.repeat(w.client_id, w.id)}>
                  <RotateCcw className="size-5" aria-hidden />
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
