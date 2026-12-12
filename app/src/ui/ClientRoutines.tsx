import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { listClients } from '../data/clients'
import { listRoutines } from '../data/routines'
import type { RoutineSummary } from '../data/routines'
import { plural } from '../lib/format'
import { t } from '../i18n'
import { exName } from '../i18n/exercises'

function preview(s: RoutineSummary): string {
  const shown = s.exerciseNames.slice(0, 3).map(exName).join(', ')
  const more = s.exerciseCount - Math.min(3, s.exerciseNames.length)
  return more > 0 ? t('{shown} a {more} ďalšie', { shown, more }) : shown
}

/**
 * The routines of every client in one list, or of the one chosen. With everyone, each shows whose it is. Tapping one opens
 * it to look through and start; nothing starts from the list itself.
 */
export function ClientRoutines({ clientId }: { clientId: string | null }) {
  const items = useLiveQuery(async () => {
    const clients = (await listClients()).filter((c) => clientId == null || c.id === clientId)
    // clients as the client list has them (you first); inside a client, as they are kept
    const groups = await Promise.all(clients.map(async (c) => ({ client: c, routines: (await listRoutines(c.id)).routines })))
    return groups.flatMap((g) => g.routines.map((r) => ({ client: g.client, r })))
  }, [clientId])

  if (items === undefined) return null
  if (items.length === 0)
    return (
      <p className="rounded-lg bg-surface px-4 py-4 text-muted">
        {clientId == null ? t('Zatiaľ žiadna rutina. Vytvor ju tlačidlom Nová rutina, alebo importuj tréningy v Profile.') : t('Tento klient zatiaľ nemá žiadnu rutinu.')}
      </p>
    )

  return (
    <ul className="flex flex-col divide-y divide-border rounded-lg bg-surface px-4" aria-label={t('Všetky rutiny')}>
      {items.map(({ client, r }) => (
        <li key={r.routine.id}>
          <Link to={'/routines/' + r.routine.id} className="flex min-h-16 items-center gap-3 py-3">
            <span className="min-w-0 flex-1">
              {clientId == null && <span className="meta block truncate !text-accent-text">{client.is_self ? client.name + t(' (tvoj tréning)') : client.name}</span>}
              <span className="block break-words text-[26px] font-bold uppercase leading-7">{r.routine.name}</span>
              <span className="block text-sm text-muted">
                {r.exerciseCount} {plural(r.exerciseCount, 'cvik', 'cviky', 'cvikov')}
                {r.exerciseCount > 0 && ' · ' + preview(r)}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  )
}
