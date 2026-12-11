import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { listClients } from '../data/clients'
import { listRoutines } from '../data/routines'
import type { RoutineSummary } from '../data/routines'
import { plural } from '../lib/format'

function preview(s: RoutineSummary): string {
  const shown = s.exerciseNames.slice(0, 3).join(', ')
  const more = s.exerciseCount - Math.min(3, s.exerciseNames.length)
  return more > 0 ? shown + ' a ' + more + ' ďalšie' : shown
}

/**
 * Every routine of every client in one list, the open client's first. Each shows whose it is. Tapping one opens
 * it to look through and start; nothing starts from the list itself.
 */
export function ClientRoutines({ currentId }: { currentId: string | undefined }) {
  const items = useLiveQuery(async () => {
    const clients = await listClients()
    const groups = await Promise.all(clients.map(async (c) => ({ client: c, routines: (await listRoutines(c.id)).routines })))
    // the open client first, then the others as the client list has them; inside a client, as they are kept
    groups.sort((a, b) => Number(b.client.id === currentId) - Number(a.client.id === currentId))
    return groups.flatMap((g) => g.routines.map((r) => ({ client: g.client, r })))
  }, [currentId])

  if (items === undefined) return null
  if (items.length === 0)
    return (
      <p className="rounded-lg bg-surface p-4 text-muted shadow-card">
        Zatiaľ žiadna rutina. Vytvor ju v časti <Link to="/routines" className="font-semibold text-accent">Rutiny</Link> alebo importuj tréningy v Profile.
      </p>
    )

  return (
    <ul className="flex flex-col gap-2" aria-label="Všetky rutiny">
      {items.map(({ client, r }) => (
        <li key={r.routine.id}>
          <Link to={'/routines/' + r.routine.id} className="flex min-h-16 items-center gap-3 rounded-lg bg-surface p-3 shadow-card">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-accent">{client.is_self ? client.name + ' (tvoj tréning)' : client.name}</span>
              <span className="block break-words text-lg font-bold">{r.routine.name}</span>
              <span className="block text-base text-muted">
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
