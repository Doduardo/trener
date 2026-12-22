import { useKeptQuery } from '../lib/kept'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { listClients } from '../data/clients'
import { listRoutines } from '../data/routines'
import type { RoutineSummary } from '../data/routines'
import { plural } from '../lib/format'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'
import { exName } from '../i18n/exercises'
import { useIsCoach } from '../lib/role'
import { workoutTheme } from '../lib/sculpture'
import { Button } from './Button'
import { EmptyState } from './Chrome'
import { Niche } from './Niche'
import { SculptureCrop } from './Sculpture'

function preview(s: RoutineSummary): string {
  const shown = s.exerciseNames.slice(0, 3).map(exName).join(', ')
  const more = s.exerciseCount - Math.min(3, s.exerciseNames.length)
  return more > 0 ? t('{shown} a {more} ďalšie', { shown, more }) : shown
}

/**
 * The routines of every client in one list, or of the one chosen. With everyone, each shows whose it is. Tapping one opens
 * it to look through and start; nothing starts from the list itself.
 */
export function ClientRoutines({ clientId, onNew }: { clientId: string | null; onNew: () => void }) {
  const coach = useIsCoach() // someone who trains alone has only their own
  const items = useKeptQuery('client-routines:' + clientId + ':' + coach, async () => {
    const clients = (await listClients()).filter((c) => (coach || c.is_self) && (clientId == null || c.id === clientId))
    // clients as the client list has them (you first); inside a client, as they are kept
    const groups = await Promise.all(clients.map(async (c) => ({ client: c, routines: (await listRoutines(c.id)).routines })))
    return groups.flatMap((g) => g.routines.map((r) => ({ client: g.client, r })))
  }, [clientId, coach])

  if (items === undefined) return null
  if (items.length === 0)
    return (
      <EmptyState
        icon={<Niche figure="atlas" />}
        text={clientId == null ? t('Zatiaľ nemáš žiadnu rutinu. Rutina je hotový plán cvikov a sérií, ktorý spustíš jedným ťuknutím.') : t('Tento klient zatiaľ nemá žiadnu rutinu.')}
        action={<Button variant="secondary" onClick={onNew}>{t('Vytvoriť rutinu')}</Button>}
      />
    )

  return (
    <ul className="ledger card-grid grid grid-cols-1 md:grid-cols-2 md:gap-4 2xl:grid-cols-3" aria-label={t('Všetky rutiny')}>
      {items.map(({ client, r }) => (
        <li key={r.routine.id}>
          {/* a row of the list on a phone; from a tablet up a card with the sculpture of its kind */}
          <Link to={'/routines/' + r.routine.id} className="row-link flex min-h-16 items-center gap-3 py-3 md:h-full md:flex-col md:items-stretch md:gap-0 md:overflow-hidden md:rounded-lg md:border md:border-border md:py-0 md:hover:border-border-input">
            <SculptureCrop theme={workoutTheme(r.routine.name, r.muscles)} className="hidden h-32 md:block" />
            <span className="min-w-0 flex-1 md:p-4">
              <span className="workout-name block">{r.routine.name}</span>
              <span className="line-clamp-3 break-words text-sm text-muted">
                {coach && clientId == null && <><span className="font-semibold text-text">{clientName(client)}</span> · </>}
                {r.exerciseCount} {plural(r.exerciseCount, 'cvik', 'cviky', 'cvikov')}
                {r.exerciseCount > 0 && ' · ' + preview(r)}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted md:hidden" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  )
}
