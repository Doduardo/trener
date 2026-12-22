import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { flightFound, flightStyle, flyClick, isFresh } from '../lib/flight'
import { fieldsOf } from '../data/exercises'
import type { HistoryItem } from '../data/workouts'
import { monthKey } from '../data/workouts'
import { fmtDate, fmtMonth, fmtSessions, fmtSet } from '../lib/format'
import { WorkoutLines } from './WorkoutLines'
import { useDesktop } from '../lib/media'
import { t } from '../i18n'
import { bestSet, HistoryTable } from './HistoryTable'
import type { MonthGroup } from './HistoryTable'
import { exName } from '../i18n/exercises'

function Card({ item, unit }: { item: HistoryItem; unit: 'kg' | 'lb' }) {
  const { workout, exercises } = item
  const shown = exercises.slice(0, 4)
  const navigate = useNavigate()
  const to = '/history/' + workout.id
  const [fresh] = useState(() => isFresh(workout.id))
  return (
    <div className={['border-t border-border first:border-t-0', fresh ? 'row-new' : ''].join(' ')}>
    <Link to={to} onClick={(e) => flyClick(e, () => navigate(to), () => flightFound(workout.id, 'h1'))} className={['block py-3', fresh ? 'row-new-lit' : ''].join(' ')}>
      <h3 className="workout-name" data-flight={workout.id} style={flightStyle(workout.id, 'title')}>{workout.title || t('Tréning')}</h3>
      <WorkoutLines item={item} unit={unit} />
      <ul className="mt-2 flex flex-col gap-0.5 text-sm">
        {shown.map(({ exercise, sets }) => {
          const f = fieldsOf(exercise.type)
          const best = [...sets].sort(
            (a, b) => (b.weight_kg ?? 0) - (a.weight_kg ?? 0) || (b.reps ?? 0) - (a.reps ?? 0) || (b.duration_s ?? 0) - (a.duration_s ?? 0),
          )[0]
          return (
            <li key={exercise.id} className="flex justify-between gap-3">
              <span className="min-w-0 break-words">
                {sets.length}× {exName(exercise.name)}
              </span>
              <span className="nums shrink-0 text-muted">{best ? fmtSet(best, unit, f) : ''}</span>
            </li>
          )
        })}
      </ul>
      {exercises.length > shown.length && <p className="mt-1 text-sm text-muted">{t('+ ďalšie ({p0})', { p0: exercises.length - shown.length })}</p>}
      {workout.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted">{workout.notes}</p>}
    </Link>
    </div>
  )
}

/** One workout on one compact line, with its exercises one tap away. */
function Row({ item, unit, clientName }: { item: HistoryItem; unit: 'kg' | 'lb'; clientName?: string }) {
  const [open, setOpen] = useState(false)
  const { workout, exercises } = item
  const navigate = useNavigate()
  const to = '/history/' + workout.id
  const [fresh] = useState(() => isFresh(workout.id))
  return (
    <div className={['border-b border-border last:border-b-0', fresh ? 'row-new' : ''].join(' ')}>
      <div className={['flex items-stretch', fresh ? 'row-new-lit -mx-4 rounded-md px-4' : ''].join(' ')}>
        <Link to={to} onClick={(e) => flyClick(e, () => navigate(to), () => flightFound(workout.id, 'h1'))} className="block min-w-0 flex-1 py-3">
          <h3 className="workout-name line-clamp-2" data-flight={workout.id} style={flightStyle(workout.id, 'title')}>{workout.title || t('Tréning')}</h3>
          <WorkoutLines item={item} unit={unit} clientName={clientName} />
        </Link>
        <button
          type="button"
          aria-expanded={open}
          aria-label={t('Cviky: ') + (workout.title || t('Tréning')) + ', ' + fmtDate(workout.started_at)}
          onClick={() => setOpen(!open)}
          className="flex w-12 shrink-0 items-center justify-center text-muted"
        >
          <ChevronDown className={['size-5 transition-transform', open ? 'rotate-180' : ''].join(' ')} aria-hidden />
        </button>
      </div>
      {open && (
        <ul className="flex flex-col gap-0.5 pb-3 text-sm">
          {exercises.map(({ exercise, sets }) => {
            const f = fieldsOf(exercise.type)
            const best = bestSet(sets)
            return (
              <li key={exercise.id} className="flex justify-between gap-3">
                <span className="min-w-0 break-words">
                  {sets.length}× {exName(exercise.name)}
                </span>
                <span className="nums shrink-0 text-muted">{best ? fmtSet(best, unit, f) : ''}</span>
              </li>
            )
          })}
          {workout.notes && <li className="mt-1 whitespace-pre-wrap break-words text-muted">{workout.notes}</li>}
        </ul>
      )}
    </div>
  )
}

/**
 * Finished workouts, newest first, grouped by month. With `clientNames` every card says whose workout it is,
 * which the overall history needs and a single client's does not. The month stays at the top while its workouts scroll by.
 * `counts` are the whole months when `items` is only a part of them (null while they load); without it the items are counted.
 */
export function WorkoutList({
  items,
  unit,
  clientNames,
  counts,
  headingLevel = 2,
}: {
  items: HistoryItem[]
  unit: 'kg' | 'lb'
  clientNames?: Map<string, string>
  counts?: Map<string, number> | null
  headingLevel?: 2 | 3
}) {
  const groups: MonthGroup[] = []
  for (const it of items) {
    const key = monthKey(it.workout.started_at)
    const last = groups[groups.length - 1]
    if (last?.key === key) last.items.push(it)
    else groups.push({ key, month: fmtMonth(it.workout.started_at), count: undefined, items: [it] })
  }
  for (const g of groups) g.count = counts === undefined ? g.items.length : counts?.get(g.key)
  const desktop = useDesktop()
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  if (desktop) return <HistoryTable groups={groups} unit={unit} clientNames={clientNames} />
  return (
    <>
      {groups.map((g) => (
        <section key={g.key} className="mb-6" aria-labelledby={'m-' + g.key}>
          <div className="group-head glass-top flex">
            <Heading id={'m-' + g.key} className="meta slash">
              {g.month}
            </Heading>
            {g.count != null && <span className="meta nums shrink-0">{fmtSessions(g.count)}</span>}
          </div>
          <div className="flex flex-col">
            {g.items.map((it) => (
              <Row key={it.workout.id} item={it} unit={unit} clientName={clientNames?.get(it.workout.client_id)} />
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

export { Card as WorkoutCard }
