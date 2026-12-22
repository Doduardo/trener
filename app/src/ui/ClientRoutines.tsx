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
 * The routines of every client, or of the one chosen. With everyone they are grouped by client: on a phone under the
 * client's name, which stays at the top; as cards each says whose it is, so clients with one routine leave no gaps. Tapping one opens
 * it to look through and start; nothing starts from the list itself.
 */
export function ClientRoutines({ clientId, onNew }: { clientId: string | null; onNew: () => void }) {
  const coach = useIsCoach() // someone who trains alone has only their own
  const items = useKeptQuery('client-routines:' + clientId + ':' + coach, async () => {
    const clients = (await listClients()).filter((c) => (coach || c.is_self) && (clientId == null || c.id === clientId))
    // clients as the client list has them (you first); inside a client, as they are kept
    const groups = await Promise.all(clients.map(async (c) => ({ client: c, routines: (await listRoutines(c.id)).routines })))
    return groups.filter((g) => g.routines.length > 0)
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

  const named = coach && clientId == null
  return (
    <ul className="flex flex-col gap-4 md:grid md:grid-cols-2 2xl:grid-cols-3" aria-label={t('Všetky rutiny')}>
      {items.map(({ client, routines }) => (
        <li key={client.id} className="md:contents">
          {named && (
            <div className="group-head glass-top flex md:hidden">
              <h3 className="min-w-0 truncate text-base font-semibold">{clientName(client)}</h3>
              <span className="meta nums shrink-0">{routines.length} {plural(routines.length, 'rutina', 'rutiny', 'rutín')}</span>
            </div>
          )}
          <ul className="ledger card-grid md:contents">
            {routines.map((r) => (
              <li key={r.routine.id}>
                {/* a row of the list on a phone; from a tablet up a card with the sculpture of its kind */}
                <Link to={'/routines/' + r.routine.id} className="row-link flex min-h-16 items-center gap-3 py-3 md:h-full md:flex-col md:items-stretch md:gap-0 md:overflow-hidden md:rounded-lg md:border md:border-border md:py-0 md:hover:border-border-input">
                  <SculptureCrop theme={workoutTheme(r.routine.name, r.muscles)} className="hidden h-32 md:block" />
                  <span className="min-w-0 flex-1 md:p-4">
                    <span className="workout-name block">{r.routine.name}</span>
                    <span className="line-clamp-3 break-words text-sm text-muted">
                      {named && <span className="hidden md:inline"><span className="font-semibold text-text">{clientName(client)}</span> · </span>}
                      {r.exerciseCount} {plural(r.exerciseCount, 'cvik', 'cviky', 'cvikov')}
                      {r.exerciseCount > 0 && ' · ' + preview(r)}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted md:hidden" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
