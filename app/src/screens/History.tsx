import { useDay } from '../lib/day'
import { useKeptQuery } from '../lib/kept'
import { CalendarDays, List, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { foldName } from '../data/clients'
import { db } from '../data/db'
import { dayOfDate } from '../data/plans'
import type { HistoryItem } from '../data/workouts'
import { countByMonth, listAllWorkouts, listWorkouts } from '../data/workouts'
import { useUnit, useVisibleClients } from '../hooks'
import { Button } from '../ui/Button'
import { ClientFilter } from '../ui/ClientFilter'
import { EmptyState } from '../ui/Chrome'
import { firstDayOf, MonthCalendar } from '../ui/MonthCalendar'
import { WorkoutList } from '../ui/WorkoutList'
import { PullToSync } from '../ui/PullToSync'
import { useRoomForAside } from '../lib/media'
import { AsideBlock, Facts, Page } from '../ui/Page'
import { fmtDuration, fmtVolume } from '../lib/format'
import { t } from '../i18n'
import { exName } from '../i18n/exercises'
import { clientName } from '../i18n/clientName'
import { Niche } from '../ui/Niche'

const PAGE = 50
/** Searching and the calendar look at far more than one page. */
const WIDE = 1000

type View = 'list' | 'calendar'

const dayOf = (it: HistoryItem) => dayOfDate(new Date(it.workout.started_at))
const haystack = (it: HistoryItem, client?: string) => foldName([it.workout.title, client ?? '', ...it.exercises.map((e) => exName(e.exercise.name))].join(' '))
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
  const [view, setView] = useState<View>('list')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<number | null>(null)
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return { year: d.getFullYear(), month: d.getMonth() }
  })
  const today = useDay()
  const needle = foldName(query)
  const room = useRoomForAside() // the calendar then stands beside the list all the time
  const wide = room || view === 'calendar' || needle !== ''
  const clients = useVisibleClients()
  const names = useKeptQuery('client-names', async () => new Map((await db.clients.toArray()).map((c) => [c.id, clientName(c)])), [])
  // A client that is gone or archived since the choice was saved falls back to everyone
  // (someone who trains alone has only themselves, so there is no everyone)
  const filter = clients?.length === 1 ? clients[0]!.id : clients && chosen !== ALL && !clients.some((c) => c.id === chosen) ? ALL : chosen
  const reach = wide ? WIDE : limit
  const loaded = useKeptQuery('history:' + filter + ':' + reach, async () => (clients ? (filter === ALL ? listAllWorkouts(reach) : listWorkouts(filter, reach)) : undefined), [clients, filter, reach])
  const monthCounts = useKeptQuery('month-counts:' + filter, () => countByMonth(filter === ALL ? undefined : filter), [filter])
  const several = (clients?.length ?? 0) > 1
  const counts = new Map<number, number>()
  for (const it of loaded ?? []) counts.set(dayOf(it), (counts.get(dayOf(it)) ?? 0) + 1)
  const monthStart = firstDayOf(month.year, month.month)
  const monthEnd = firstDayOf(month.year, month.month + 1)
  const items = loaded
    ?.filter((it) => needle === '' || haystack(it, names?.get(it.workout.client_id)).includes(needle))
    .filter((it) => view !== 'calendar' || (picked != null ? dayOf(it) === picked : dayOf(it) >= monthStart && dayOf(it) < monthEnd))

  const shownItems = view === 'list' && needle === '' ? items?.slice(0, limit) : items
  const inMonth = loaded?.filter((it) => dayOf(it) >= monthStart && dayOf(it) < monthEnd) ?? []
  const calendar = (
    <MonthCalendar
      year={month.year}
      month={month.month}
      counts={new Map([...counts].filter(([d]) => needle === '' || (loaded ?? []).some((it) => dayOf(it) === d && haystack(it, names?.get(it.workout.client_id)).includes(needle))))}
      today={today}
      selected={picked}
      onSelect={(d) => {
        setPicked(d)
        setView('calendar')
      }}
      onMonth={moveMonth}
    />
  )

  function moveMonth(delta: number) {
    const d = new Date(month.year, month.month + delta, 1)
    setMonth({ year: d.getFullYear(), month: d.getMonth() })
    setPicked(null)
    if (room) setView('calendar')
  }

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
    <Page
      className="pt-4"
      aside={
        <>
          <div>
            {calendar}
            {view === 'calendar' && (
              <Button variant="ghost" className="mt-1 w-full !text-sm" onClick={() => { setView('list'); setPicked(null) }}>{t('Zobraziť celú históriu')}</Button>
            )}
          </div>
          <AsideBlock title={t('Mesiac v číslach')}>
            <Facts
              items={[
                { label: t('Tréningy'), value: inMonth.length },
                { label: t('Série'), value: inMonth.reduce((n, it) => n + it.setCount, 0) },
                { label: t('Objem'), value: fmtVolume(inMonth.reduce((n, it) => n + it.volumeKg, 0), unit) },
                { label: t('Čas'), value: fmtDuration(inMonth.reduce((n, it) => n + ((it.workout.ended_at ?? it.workout.started_at) - it.workout.started_at), 0)) },
              ]}
            />
          </AsideBlock>
        </>
      }
    >
      <PullToSync>
      <header className="mb-3 flex items-center justify-between gap-2">
        <h1 className="rule-top screen-title">{t('História')}</h1>
        {!room && <div role="group" aria-label={t('Zobrazenie')} className="inline-flex rounded-md bg-surface-2 p-1">
          {([['list', t('Zoznam'), List], ['calendar', t('Kalendár'), CalendarDays]] as const).map(([v, label, Icon]) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              aria-label={label}
              onClick={() => setView(v)}
              className={['flex size-11 items-center justify-center rounded-md', view === v ? 'bg-surface text-accent-text shadow-card' : 'text-muted'].join(' ')}
            >
              <Icon className="size-5" aria-hidden />
            </button>
          ))}
        </div>}
      </header>

      <div className="lg:mb-2 lg:grid lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-3">
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          aria-label={t('Hľadať v histórii')}
          placeholder={t('Rutina alebo cvik')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
          className="h-11 w-full rounded-sm border border-border-input bg-surface pl-10 pr-4 text-base"
        />
      </div>

      {several && <ClientFilter clients={clients} value={filter} onChange={choose} label={t('Čí tréningy zobraziť')} />}
      </div>

      {view === 'calendar' && !room && (
        <div className="mb-4">
          {calendar}
        </div>
      )}

      {items === undefined ? (
        <div className="flex flex-col gap-3" role="status" aria-busy="true" aria-label={t('Načítavam históriu')}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg bg-surface-2" />
          ))}
        </div>
      ) : items.length === 0 && (needle !== '' || view === 'calendar') ? (
        <p className="py-2 text-muted">
          {needle !== '' ? t('Nič sa nezhoduje s „{query}".', { query }) : picked != null ? t('V tento deň nebol žiadny tréning.') : t('V tomto mesiaci nebol žiadny tréning.')}
        </p>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Niche figure="discobolus" />}
          text={
            filter === ALL || clients?.find((c) => c.id === filter)?.is_self
              ? t('Zatiaľ tu nie je žiadny tréning. Prvý sa zobrazí po uložení.')
              : (names?.get(filter) ?? t('Tento klient')) + t(' zatiaľ nemá žiadny tréning.')
          }
          action={
            <Link to="/training" className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-semibold text-on-accent">{t('Začať tréning')}</Link>
          }
        />
      ) : (
        <>
          <WorkoutList items={shownItems ?? items} unit={unit} clientNames={filter === ALL && several ? names : undefined} counts={view === 'list' && needle === '' ? (monthCounts ?? null) : undefined} />
          {view === 'list' && needle === '' && items.length >= limit && (
            <Button variant="secondary" className="w-full" onClick={() => setLimit(limit + PAGE)}>{t('Zobraziť staršie')}</Button>
          )}
        </>
      )}
      </PullToSync>
    </Page>
  )
}
