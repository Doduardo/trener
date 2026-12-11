import { useLiveQuery } from 'dexie-react-hooks'
import { History as HistoryIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listClients } from '../data/clients'
import { db } from '../data/db'
import { listAllWorkouts, listWorkouts } from '../data/workouts'
import { useUnit } from '../hooks'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/Chrome'
import { WorkoutList } from '../ui/WorkoutList'

const PAGE = 50
const KEY = 'history-filter'
const ALL = 'all'

function savedFilter(): string {
  try {
    return localStorage.getItem(KEY) ?? ALL
  } catch {
    return ALL
  }
}

/** S09: finished workouts, newest first, grouped by month. All clients at once, or one chosen above the list. */
export function History() {
  const unit = useUnit()
  const [limit, setLimit] = useState(PAGE)
  const [chosen, setChosen] = useState(savedFilter)
  const clients = useLiveQuery(() => listClients(), [])
  const names = useLiveQuery(async () => new Map((await db.clients.toArray()).map((c) => [c.id, c.name])), [])
  // A client that is gone or archived since the choice was saved falls back to everyone
  const filter = clients && chosen !== ALL && !clients.some((c) => c.id === chosen) ? ALL : chosen
  const items = useLiveQuery(async () => (clients ? (filter === ALL ? listAllWorkouts(limit) : listWorkouts(filter, limit)) : undefined), [clients, filter, limit])
  const several = (clients?.length ?? 0) > 1

  function choose(id: string) {
    setChosen(id)
    setLimit(PAGE)
    try {
      localStorage.setItem(KEY, id)
    } catch {
      // private mode: the choice just lasts until the page closes
    }
  }

  return (
    <main className="pt-4">
      <h1 className="mb-3 text-[34px] font-bold leading-10">História</h1>

      {several && clients && (
        <div role="group" aria-label="Čí tréningy zobraziť" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {[{ id: ALL, name: 'Všetci' }, ...clients.map((c) => ({ id: c.id, name: c.name }))].map((o) => {
            const on = o.id === filter
            return (
              <button
                key={o.id}
                type="button"
                aria-pressed={on}
                onClick={() => choose(o.id)}
                className={['min-h-10 shrink-0 rounded-pill px-4 text-sm font-semibold', on ? 'bg-accent text-on-accent' : 'bg-surface-2 text-text'].join(' ')}
              >
                {o.name}
              </button>
            )
          })}
        </div>
      )}

      {items === undefined ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Načítavam históriu">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg bg-surface-2" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon className="size-10" />}
          text={
            filter === ALL
              ? 'Zatiaľ tu nie je žiadny tréning. Prvý sa zobrazí po uložení.'
              : (names?.get(filter) ?? 'Tento klient') + ' zatiaľ nemá žiadny tréning.'
          }
          action={
            <Link to="/training" className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-semibold text-on-accent">
              Začať tréning
            </Link>
          }
        />
      ) : (
        <>
          <WorkoutList items={items} unit={unit} clientNames={filter === ALL && several ? names : undefined} />
          {items.length === limit && (
            <Button variant="secondary" className="w-full" onClick={() => setLimit(limit + PAGE)}>
              Zobraziť staršie
            </Button>
          )}
        </>
      )}
    </main>
  )
}
