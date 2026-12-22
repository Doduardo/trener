import type { HistoryItem } from '../data/workouts'
import { flightStyle } from '../lib/flight'
import { useDay } from '../lib/day'
import { fmtDuration, fmtTime, fmtVolume, plural } from '../lib/format'
import { pastLabel } from '../lib/when'

/** The two lines under a workout's name in a list: whose and when, then how much. A long client name gives way to the date. */
export function WorkoutLines({ item, unit, clientName }: { item: HistoryItem; unit: 'kg' | 'lb'; clientName?: string }) {
  const { workout: w, exercises } = item
  const today = useDay()
  return (
    <>
      <p className="nums flex text-[15px] text-muted">
        {clientName && <span className="min-w-0 truncate font-semibold text-text">{clientName}</span>}
        <span className="shrink-0 whitespace-pre" style={flightStyle(w.id, 'when')}>
          {clientName && ' · '}{pastLabel(w.started_at, today)} · {fmtTime(w.started_at)}
        </span>
      </p>
      <p className="nums text-[15px] text-muted">
        {exercises.length} {plural(exercises.length, 'cvik', 'cviky', 'cvikov')} · {item.setCount} {plural(item.setCount, 'séria', 'série', 'sérií')}
        {item.volumeKg > 0 && ' · ' + fmtVolume(item.volumeKg, unit)}{' '}
        <span className="whitespace-nowrap">· {fmtDuration((w.ended_at ?? w.started_at) - w.started_at)}</span>
      </p>
    </>
  )
}
