import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { flightFound, flightStyle, flyClick, isFresh } from '../lib/flight'
import { fieldsOf } from '../data/exercises'
import type { HistoryItem } from '../data/workouts'
import { fmtDate, fmtDuration, fmtMonth, fmtNo, fmtSet, fmtTime, fmtVolume, plural } from '../lib/format'
import { useWorkoutNumbers } from '../hooks'
import { useDesktop } from '../lib/media'
import { t } from '../i18n'
import { bestSet, HistoryTable } from './HistoryTable'
import { exName } from '../i18n/exercises'

function Card({ item, unit, clientName }: { item: HistoryItem; unit: 'kg' | 'lb'; clientName?: string }) {
  const { workout, exercises } = item
  const shown = exercises.slice(0, 4)
  const navigate = useNavigate()
  const to = '/history/' + workout.id
  const [fresh] = useState(() => isFresh(workout.id))
  return (
    <div className={fresh ? 'row-new' : undefined}>
    <Link to={to} onClick={(e) => flyClick(e, () => navigate(to), () => flightFound(workout.id, 'h1'))} className={['block border-y border-border py-3', fresh ? 'row-new-lit' : ''].join(' ')}>
      {clientName && <p className="mb-0.5 text-base font-semibold">{clientName}</p>}
      <h3 className="item-title break-words" data-flight={workout.id} style={flightStyle(workout.id, 'title')}>{workout.title || t('Tréning')}</h3>
      <p className="nums text-[15px] text-muted" style={flightStyle(workout.id, 'when')}>
        {fmtDate(workout.started_at)} · {fmtTime(workout.started_at)} ·{' '}
        {fmtDuration((workout.ended_at ?? workout.started_at) - workout.started_at)}
      </p>
      <p className="nums mt-1 text-[15px]">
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
  const no = useWorkoutNumbers().get(workout.id)
  const navigate = useNavigate()
  const to = '/history/' + workout.id
  const [fresh] = useState(() => isFresh(workout.id))
  return (
    <div className={['border-b border-border last:border-b-0', fresh ? 'row-new' : ''].join(' ')}>
      <div className={['flex items-stretch', fresh ? 'row-new-lit -mx-4 rounded-md px-4' : ''].join(' ')}>
        <Link to={to} onClick={(e) => flyClick(e, () => navigate(to), () => flightFound(workout.id, 'h1'))} className="block min-w-0 flex-1 py-3">
          <p className="nums flex items-baseline gap-2 truncate">
            {no != null && <span className="meta tnum">{fmtNo(no)}</span>}
            {clientName && <span className="truncate text-base font-semibold">{clientName}</span>}
          </p>
          <h3 className="item-title truncate" data-flight={workout.id} style={flightStyle(workout.id, 'title')}>{workout.title || t('Tréning')}</h3>
          <p className="nums truncate text-[15px] text-muted" style={flightStyle(workout.id, 'when')}>
            {fmtDate(workout.started_at)} · {fmtTime(workout.started_at)} · {fmtDuration((workout.ended_at ?? workout.started_at) - workout.started_at)}
          </p>
          <p className="nums truncate text-[15px]">
            {exercises.length} {plural(exercises.length, 'cvik', 'cviky', 'cvikov')} · {item.setCount} {plural(item.setCount, 'séria', 'série', 'sérií')}
            {item.volumeKg > 0 && ' · ' + fmtVolume(item.volumeKg, unit)}
          </p>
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
 * which the overall history needs and a single client's does not.
 */
export function WorkoutList({
  items,
  unit,
  clientNames,
  headingLevel = 2,
}: {
  items: HistoryItem[]
  unit: 'kg' | 'lb'
  clientNames?: Map<string, string>
  headingLevel?: 2 | 3
}) {
  const groups: { month: string; items: HistoryItem[] }[] = []
  for (const it of items) {
    const month = fmtMonth(it.workout.started_at)
    const last = groups[groups.length - 1]
    if (last?.month === month) last.items.push(it)
    else groups.push({ month, items: [it] })
  }
  const desktop = useDesktop()
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  if (desktop) return <HistoryTable groups={groups} unit={unit} clientNames={clientNames} />
  return (
    <>
      {groups.map((g) => (
        <section key={g.month} className="mb-6" aria-labelledby={'m-' + g.month}>
          <Heading id={'m-' + g.month} className="meta slash mb-2">
            {g.month}
          </Heading>
          <div className="flex flex-col border-y border-border">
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
