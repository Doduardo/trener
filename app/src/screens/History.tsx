import { useLiveQuery } from 'dexie-react-hooks'
import { History as HistoryIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { fieldsOf } from '../data/exercises'
import type { HistoryItem } from '../data/workouts'
import { listWorkouts } from '../data/workouts'
import { useCurrentClient, useUnit } from '../hooks'
import { fmtDate, fmtDuration, fmtMonth, fmtSet, fmtTime, fmtVolume, plural } from '../lib/format'
import { Button } from '../ui/Button'
import { ClientSwitcher, EmptyState } from '../ui/Chrome'

const PAGE = 50

function Card({ item, unit }: { item: HistoryItem; unit: 'kg' | 'lb' }) {
  const { workout, exercises } = item
  const shown = exercises.slice(0, 4)
  return (
    <Link to={'/history/' + workout.id} className="block rounded-lg bg-surface p-4 shadow-card">
      <h3 className="break-words text-base font-semibold">{workout.title || 'Tréning'}</h3>
      <p className="tnum text-sm text-muted">
        {fmtDate(workout.started_at)} · {fmtTime(workout.started_at)} ·{' '}
        {fmtDuration((workout.ended_at ?? workout.started_at) - workout.started_at)}
      </p>
      <p className="tnum mt-1 text-sm">
        {exercises.length} {plural(exercises.length, 'cvik', 'cviky', 'cvikov')} · {item.setCount}{' '}
        {plural(item.setCount, 'séria', 'série', 'sérií')}
        {item.volumeKg > 0 && ' · ' + fmtVolume(item.volumeKg, unit)}
      </p>
      <ul className="mt-2 flex flex-col gap-0.5 text-sm">
        {shown.map(({ exercise, sets }) => {
          const f = fieldsOf(exercise.type)
          const best = [...sets].sort(
            (a, b) => (b.weight_kg ?? 0) - (a.weight_kg ?? 0) || (b.reps ?? 0) - (a.reps ?? 0) || (b.duration_s ?? 0) - (a.duration_s ?? 0),
          )[0]
          return (
            <li key={exercise.id} className="flex justify-between gap-3">
              <span className="min-w-0 break-words">
                {sets.length}× {exercise.name}
              </span>
              <span className="tnum shrink-0 text-muted">{best ? fmtSet(best, unit, f) : ''}</span>
            </li>
          )
        })}
      </ul>
      {exercises.length > shown.length && (
        <p className="mt-1 text-sm text-muted">+ ďalšie ({exercises.length - shown.length})</p>
      )}
      {workout.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted">{workout.notes}</p>}
    </Link>
  )
}

/** S09: finished workouts of the current client, newest first, grouped by month. */
export function History() {
  const client = useCurrentClient()
  const unit = useUnit()
  const [limit, setLimit] = useState(PAGE)
  const items = useLiveQuery(async () => (client ? listWorkouts(client.id, limit) : undefined), [client?.id, limit])

  const groups: { month: string; items: HistoryItem[] }[] = []
  for (const it of items ?? []) {
    const month = fmtMonth(it.workout.started_at)
    const last = groups[groups.length - 1]
    if (last?.month === month) last.items.push(it)
    else groups.push({ month, items: [it] })
  }

  return (
    <main className="pt-4">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">História</h1>
        <ClientSwitcher name={client?.name ?? ''} single onOpen={() => {}} />
      </header>

      {items === undefined ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Načítavam históriu">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg bg-surface-2" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon className="size-10" />}
          text="Zatiaľ tu nie je žiadny tréning. Prvý sa zobrazí po uložení."
          action={
            <Link to="/" className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-semibold text-on-accent">
              Začať tréning
            </Link>
          }
        />
      ) : (
        <>
          {groups.map((g) => (
            <section key={g.month} className="mb-6" aria-labelledby={'m-' + g.month}>
              <h2 id={'m-' + g.month} className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
                {g.month}
              </h2>
              <div className="flex flex-col gap-3">
                {g.items.map((it) => (
                  <Card key={it.workout.id} item={it} unit={unit} />
                ))}
              </div>
            </section>
          ))}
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
