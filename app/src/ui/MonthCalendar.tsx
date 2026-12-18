import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { weekdayOfDay } from '../data/plans'
import { plural, weekdayShort } from '../lib/format'
import { lazyDate, t } from '../i18n'

const monthFmt = lazyDate({ month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayFmt = lazyDate({ day: 'numeric', month: 'numeric', timeZone: 'UTC' })

/** First calendar day number (days since 1970-01-01) of a month; month is 0 to 11. */
export const firstDayOf = (year: number, month: number) => Math.floor(Date.UTC(year, month, 1) / 86_400_000)

/** Months whose training days have already filled in during this run of the app: shown again, they are just there. */
const filled = new Set<number>()

/**
 * One month as a grid of days, Monday first. A day with workouts shows a dot and how many. With \`onSelect\` those days
 * can be tapped, and the month can be changed with the arrows.
 */
export function MonthCalendar({
  year,
  month,
  counts,
  today,
  selected,
  onSelect,
  onMonth,
}: {
  year: number
  month: number
  /** Workouts per calendar day number. */
  counts: Map<number, number>
  today: number
  selected?: number | null
  onSelect?: (day: number | null) => void
  onMonth?: (delta: number) => void
}) {
  const first = firstDayOf(year, month)
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const lead = weekdayOfDay(first) - 1
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length }, (_, i) => first + i)]
  const pick = selected != null ? cells.indexOf(selected) : -1
  // Another month slides in from the side it comes from; a month seen for the first time fills its training days in
  // week by week.
  const index = year * 12 + month
  const [view, setView] = useState({ index, slide: '' })
  const slide = view.index === index ? view.slide : index > view.index ? 'cal-next' : 'cal-prev'
  if (view.index !== index) setView({ index, slide })
  const [fresh, setFresh] = useState<number | null>(() => (filled.has(index) ? null : (filled.add(index), index)))
  if (!filled.has(index)) {
    filled.add(index)
    setFresh(index)
  }
  const filling = fresh === index
  return (
    <section aria-label={t('Kalendár tréningov')} className="rounded-lg bg-surface p-3 shadow-card">
      <div className="mb-2 flex items-center justify-between">
        {onMonth ? (
          <button type="button" aria-label={t('Predošlý mesiac')} onClick={() => onMonth(-1)} className="flex size-11 items-center justify-center rounded-md text-muted">
            <ChevronLeft className="size-5" aria-hidden />
          </button>
        ) : (
          <span className="size-11" />
        )}
        <h2 className="text-base font-semibold capitalize">{monthFmt.format(first * 86_400_000)}</h2>
        {onMonth ? (
          <button type="button" aria-label={t('Nasledujúci mesiac')} onClick={() => onMonth(1)} className="flex size-11 items-center justify-center rounded-md text-muted">
            <ChevronRight className="size-5" aria-hidden />
          </button>
        ) : (
          <span className="size-11" />
        )}
      </div>
      <div className="overflow-hidden">
      <div key={index} className={slide}>
      <div className="grid grid-cols-7 gap-1 text-center">
        {weekdayShort().map((d) => (
          <span key={d} className="pb-1 text-xs text-muted" aria-hidden>
            {d}
          </span>
        ))}
      </div>
      <div className="relative grid grid-cols-7 gap-1 text-center">
        {pick >= 0 && selected != null && (
          // the chosen day: one mark that glides from the day chosen before, carrying the number with it
          <span
            aria-hidden
            className="cal-pick pointer-events-none absolute left-0 top-0 z-10 flex h-11 flex-col items-center justify-center rounded-md bg-accent text-sm text-on-accent"
            style={{ width: 'calc((100% - 1.5rem) / 7)', transform: `translate(calc(${pick % 7} * (100% + 0.25rem)), ${Math.floor(pick / 7) * 3}rem)` }}
          >
            <span className={selected === today ? 'font-bold' : undefined}>{new Date(selected * 86_400_000).getUTCDate()}</span>
            <span className="mt-0.5 size-1.5 rounded-full bg-on-accent" />
          </span>
        )}
        {cells.map((day, i) => {
          if (day == null) return <span key={'x' + i} />
          const n = counts.get(day) ?? 0
          const label = dayFmt.format(day * 86_400_000)
          const base = ['relative flex h-11 flex-col items-center justify-center rounded-md text-sm', day === today ? 'font-bold ring-1 ring-accent' : '', n > 0 ? 'bg-accent-soft text-accent-text' : 'text-text', n > 0 && filling ? 'cal-day' : ''].join(' ')
          const delay = n > 0 && filling ? { animationDelay: 80 + Math.floor(i / 7) * 90 + 'ms' } : undefined
          const content = (
            <>
              <span aria-hidden>{new Date(day * 86_400_000).getUTCDate()}</span>
              {n > 0 && <span aria-hidden className="mt-0.5 size-1.5 rounded-full bg-accent" />}
            </>
          )
          const name = label + (n > 0 ? ': ' + n + ' ' + plural(n, 'tréning', 'tréningy', 'tréningov') : '')
          return n > 0 && onSelect ? (
            <button key={day} type="button" aria-label={name} aria-pressed={selected === day} onClick={() => onSelect(selected === day ? null : day)} className={base} style={delay}>
              {content}
            </button>
          ) : (
            <span key={day} role="img" aria-label={name} className={base} style={delay}>
              {content}
            </span>
          )
        })}
      </div>
      </div>
      </div>
    </section>
  )
}
