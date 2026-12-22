import { ChevronDown } from 'lucide-react'
import { Fragment, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Unit } from '../data/core'
import { fieldsOf } from '../data/exercises'
import type { HistoryItem } from '../data/workouts'
import { useWorkoutNumbers } from '../hooks'
import { useRoomForAllColumns } from '../lib/media'
import { t } from '../i18n'
import { exName } from '../i18n/exercises'
import { flightFound, flightStyle, flyClick } from '../lib/flight'
import { useDay } from '../lib/day'
import { fmtDate, fmtDuration, fmtNo, fmtSessions, fmtSet, fmtTime, fmtVolume } from '../lib/format'
import { pastLabel } from '../lib/when'

/** The set of an exercise worth showing on one line: the heaviest, then the longest. */
export const bestSet = <S extends { weight_kg: number | null; reps: number | null; duration_s: number | null }>(sets: S[]): S | undefined =>
  [...sets].sort((a, b) => (b.weight_kg ?? 0) - (a.weight_kg ?? 0) || (b.reps ?? 0) - (a.reps ?? 0) || (b.duration_s ?? 0) - (a.duration_s ?? 0))[0]

function TableRow({ item, unit, clientName, roomy, columns }: { item: HistoryItem; unit: Unit; clientName?: string; roomy: boolean; columns: number }) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const today = useDay()
  const { workout, exercises } = item
  const no = useWorkoutNumbers().get(workout.id)
  const to = '/history/' + workout.id
  const title = workout.title || t('Tréning')
  return (
    <Fragment>
      {/* the whole row opens the workout for a mouse; the title is the link for everyone else */}
      <tr className="row-link cursor-pointer" onClick={(e) => { if (!(e.target as Element).closest('a, button')) navigate(to) }}>
        <td className="num text-muted">{no != null ? fmtNo(no) : ''}</td>
        <td className="nums" style={flightStyle(workout.id, 'when')}>
          <span className="whitespace-nowrap">{pastLabel(workout.started_at, today)}</span> <span className="text-muted">{fmtTime(workout.started_at)}</span>
        </td>
        <td className="w-full">
          <h3 className="workout-name min-w-40" data-flight={workout.id} style={flightStyle(workout.id, 'title')}>
            <Link to={to} onClick={(e) => flyClick(e, () => navigate(to), () => flightFound(workout.id, 'h1'))} className="inline-flex min-h-10 items-center">{title}</Link>
          </h3>
          {!roomy && clientName && <p className="-mt-1 pb-1 font-medium [overflow-wrap:anywhere]">{clientName}</p>}
        </td>
        {columns === 9 && <td className="max-w-40 truncate font-medium" title={clientName}>{clientName}</td>}
        {roomy && <td className="num">{exercises.length}</td>}
        <td className="num">{item.setCount}</td>
        <td className="num">{item.volumeKg > 0 ? fmtVolume(item.volumeKg, unit) : '–'}</td>
        <td className="num">{fmtDuration((workout.ended_at ?? workout.started_at) - workout.started_at)}</td>
        <td className="!p-0">
          <button type="button" aria-expanded={open} aria-label={t('Cviky: ') + title + ', ' + fmtDate(workout.started_at)} onClick={() => setOpen(!open)} className="flex size-11 items-center justify-center text-muted hover:text-text">
            <ChevronDown className={['size-5 transition-transform', open ? 'rotate-180' : ''].join(' ')} aria-hidden />
          </button>
        </td>
      </tr>
      {open && (
        <tr>
          <td />
          <td colSpan={columns - 1} className="!pb-4">
            <ul className="grid gap-x-10 gap-y-1 xl:grid-cols-2">
              {exercises.map(({ exercise, sets }) => {
                const best = bestSet(sets)
                return (
                  <li key={exercise.id} className="flex justify-between gap-3">
                    <span className="min-w-0 break-words">{sets.length}× {exName(exercise.name)}</span>
                    <span className="nums shrink-0 text-muted">{best ? fmtSet(best, unit, fieldsOf(exercise.type)) : ''}</span>
                  </li>
                )
              })}
            </ul>
            {workout.notes && <p className="mt-2 max-w-[70ch] whitespace-pre-wrap break-words text-muted">{workout.notes}</p>}
          </td>
        </tr>
      )}
    </Fragment>
  )
}

/** A month of the history. `count` is all its workouts, also those not loaded yet; undefined until that is known. */
export interface MonthGroup {
  key: string
  month: string
  count: number | undefined
  items: HistoryItem[]
}

/** Finished workouts as one compact table with a heading row per month, for a wide window. */
export function HistoryTable({ groups, unit, clientNames }: { groups: MonthGroup[]; unit: Unit; clientNames?: Map<string, string> }) {
  // on a narrower desktop the number of exercises gives its room to the title; the opened row lists them anyway
  const roomy = useRoomForAllColumns()
  // without the room, the client stands under the workout's name and the exercises are not counted
  const columns = 7 + (roomy ? (clientNames ? 2 : 1) : 0)
  return (
    <table className="data-table mb-6">
      <thead>
        <tr>
          <th scope="col" className="num">{t('Č.')}</th>
          <th scope="col">{t('Dátum')}</th>
          <th scope="col">{t('Tréning')}</th>
          {roomy && clientNames && <th scope="col">{t('Klient')}</th>}
          {roomy && <th scope="col" className="num">{t('Cviky')}</th>}
          <th scope="col" className="num">{t('Série')}</th>
          <th scope="col" className="num">{t('Objem')}</th>
          <th scope="col" className="num">{t('Trvanie')}</th>
          <th scope="col"><span className="sr-only">{t('Podrobnosti')}</span></th>
        </tr>
      </thead>
      {groups.map((g) => (
        <tbody key={g.key}>
          <tr>
            <th scope="rowgroup" colSpan={columns} className="sticky top-0 glass-top z-[5] !pb-2 !pt-4">
              <div className="flex items-baseline gap-3">
                <h2 className="meta slash">{g.month}</h2>
                {g.count != null && <span className="nums">{fmtSessions(g.count)}</span>}
              </div>
            </th>
          </tr>
          {g.items.map((it) => (
            <TableRow key={it.workout.id} item={it} unit={unit} roomy={roomy} clientName={clientNames?.get(it.workout.client_id)} columns={columns} />
          ))}
        </tbody>
      ))}
    </table>
  )
}
