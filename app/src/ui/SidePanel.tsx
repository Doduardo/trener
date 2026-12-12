import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { listClients } from '../data/clients'
import { db } from '../data/db'
import { listAllWorkouts } from '../data/workouts'
import { useCurrentClient } from '../hooks'
import { fmtDate } from '../lib/format'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'
import { Logo } from './Logo'
import { useTabs } from './Chrome'
import { useIsCoach } from '../lib/role'
import type { Tab } from './Chrome'

/** Desktop only (a wide window): the main tabs as a left column instead of the bar at the bottom. */
export function SideNav({ current, onChange }: { current: Tab; onChange: (t: Tab) => void }) {
  const tabs = useTabs()
  return (
    <aside
      aria-label={t('Hlavná navigácia')}
      className="no-print fixed inset-y-0 left-0 z-10 hidden w-60 flex-col border-r border-border bg-surface px-3 py-5 lg:flex"
    >
      <div className="mb-6 px-3">
        <Logo size="md" />
      </div>
      <nav>
        <ul className="flex flex-col gap-1">
          {tabs.map(({ id, label, Icon }) => {
            const on = id === current
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-current={on ? 'page' : undefined}
                  onClick={() => onChange(id)}
                  className={[
                    'group relative flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-base outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent',
                    on ? 'bg-surface-2 font-semibold text-accent-text' : 'font-medium text-muted hover:bg-surface-2 hover:text-text',
                  ].join(' ')}
                >
                  <span aria-hidden className={['absolute left-0 h-5 w-0.5 rounded-pill bg-accent transition-opacity', on ? 'opacity-100' : 'opacity-0'].join(' ')} />
                  <Icon className="size-5" strokeWidth={on ? 2 : 1.75} aria-hidden />
                  {t(label)}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </aside>
  )
}

/** Wide desktop only: whose data is open, a few numbers and the latest workout. */
export function SideSummary() {
  const coach = useIsCoach()
  const client = useCurrentClient()
  const numbers = useLiveQuery(
    async () => ({
      workouts: await db.workouts.where('status').equals('done').count(),
      clients: (await listClients()).filter((c) => !c.is_self).length,
      latest: (await listAllWorkouts(1))[0],
    }),
    [],
  )
  return (
    <aside aria-label={t('Súhrn')} className="no-print sticky top-6 hidden w-[300px] shrink-0 self-start xl:block">
      <div className="rounded-lg bg-surface p-4 shadow-card">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{coach ? t('Teraz otvorené') : t('Môj tréning')}</p>
        {coach && <p className="mt-1 text-lg font-semibold">{client ? clientName(client) : '…'}</p>}
        <dl className={['mt-4 grid gap-3 text-center', coach ? 'grid-cols-2' : 'grid-cols-1'].join(' ')}>
          <div className="rounded-md bg-surface-2 py-2">
            <dd className="tnum text-xl font-bold">{numbers?.workouts ?? '–'}</dd>
            <dt className="text-xs text-muted">{t('Tréningy')}</dt>
          </div>
          {coach && (
            <div className="rounded-md bg-surface-2 py-2">
              <dd className="tnum text-xl font-bold">{numbers?.clients ?? '–'}</dd>
              <dt className="text-xs text-muted">{t('Klienti')}</dt>
            </div>
          )}
        </dl>
        <Link to="/profile" className="mt-4 flex min-h-11 items-center justify-center rounded-md bg-surface-2 text-sm font-semibold hover:bg-border">
          {t('Profil')}
        </Link>
      </div>
      {numbers?.latest && (
        <div className="mt-4 rounded-lg bg-surface p-4 shadow-card">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t('Posledná aktivita')}</p>
          <Link to={`/history/${numbers.latest.workout.id}`} className="mt-1 block rounded-md hover:text-accent-text">
            <span className="block font-semibold">{numbers.latest.workout.title || t('Tréning')}</span>
            <span className="block text-sm text-muted">{fmtDate(numbers.latest.workout.started_at)}</span>
          </Link>
        </div>
      )}
    </aside>
  )
}
