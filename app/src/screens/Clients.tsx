import { useDay } from '../lib/day'
import { useKeptQuery } from '../lib/kept'
import { CalendarPlus, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createClient, foldName, listArchivedClients } from '../data/clients'
import { byAttention } from '../data/overview'
import type { BoardRow } from '../data/overview'
import { dayOfDate } from '../data/plans'
import { useClientBoard } from '../hooks'
import { fmtAgo, fmtDate, fmtTime, plural, weekdayLong } from '../lib/format'
import { dayLabel, reasonText, reasonTone } from '../lib/when'
import { Button } from '../ui/Button'
import { BottomSheet, EmptyState, Toast } from '../ui/Chrome'
import { ClientForm } from '../ui/ClientForm'
import { CreditBadge } from '../ui/Credit'
import { TabPanel, Tabs } from '../ui/Tabs'
import { ScheduleSheet } from '../ui/ScheduleSheet'
import { PullToSync } from '../ui/PullToSync'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'
import { SketchPose } from '../ui/ExerciseSketch'

type Sort = 'attention' | 'name' | 'recent'
const SORTS: { value: Sort; label: string }[] = [
  { value: 'recent', label: 'Naposledy trénoval' },
  { value: 'attention', label: 'Pozornosť' },
  { value: 'name', label: 'Abecedne' },
]
const SORT_KEY = 'clients-sort'

function savedSort(): Sort {
  try {
    const v = localStorage.getItem(SORT_KEY)
    return SORTS.some((s) => s.value === v) ? (v as Sort) : 'recent'
  } catch {
    return 'recent'
  }
}

const sorters: Record<Sort, (a: BoardRow, b: BoardRow) => number> = {
  attention: byAttention,
  name: (a, b) => a.client.name.localeCompare(b.client.name, 'sk'),
  recent: (a, b) => (b.activity.lastAt ?? 0) - (a.activity.lastAt ?? 0) || a.client.name.localeCompare(b.client.name, 'sk'),
}

/** When they last trained, in words: today with the time, yesterday, the weekday this week, else the date. */
function lastLabel(ms: number, today: number): string {
  const day = dayOfDate(new Date(ms))
  if (day === today) return t('Dnes') + ' ' + fmtTime(ms)
  if (day === today - 1) return t('Včera')
  if (today - day < 7) return weekdayLong()[(new Date(ms).getDay() + 6) % 7]
  return fmtDate(ms).replace(/^\S+\s/, '')
}

/** S15: every client at a glance: what they have left, what is next, and who needs a look. */
export function Clients() {
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>(savedSort)
  const [scheduleFor, setScheduleFor] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [tab, setTab] = useState<'active' | 'archived'>('active')
  const today = useDay()
  const rows = useClientBoard()
  const archived = useKeptQuery('clients-archived', () => listArchivedClients(), [])

  // the tabs appear once someone is archived; without anyone archived there is only the active list
  const hasArchived = (archived?.length ?? 0) > 0
  const view = tab === 'archived' && hasArchived ? 'archived' : 'active'
  const panel = (n: ReactNode) => (hasArchived ? <TabPanel id={view}>{n}</TabPanel> : n)
  const mine = rows?.find((r) => r.client.is_self)
  const others = rows?.filter((r) => !r.client.is_self) ?? []
  const needle = foldName(query)
  const shown = others.filter((r) => needle === '' || foldName(r.client.name).includes(needle)).sort(sorters[sort])

  function chooseSort(s: Sort) {
    setSort(s)
    try {
      localStorage.setItem(SORT_KEY, s)
    } catch {
      // private mode: lasts until the page closes
    }
  }

  function say(text: string) {
    setToast(text)
    setTimeout(() => setToast(null), 3000)
  }

  return (
    <main className="pt-4">
      <PullToSync>
      <header className="mb-4 flex items-center justify-between gap-2">
        <h1 className="rule-top text-[48px] font-bold leading-[48px]">{t('Klienti')}</h1>
        <Button size="icon" aria-label={t('Pridať')} title={t('Pridať')} onClick={() => setAdding(true)}>
          <Plus className="size-5" aria-hidden />
        </Button>
      </header>

      {hasArchived && (
        <div>
          <Tabs
            label={t('Klienti')}
            value={view}
            onChange={setTab}
            options={[
              { value: 'active', label: t('Aktívni ({length})', { length: others.length + (mine ? 1 : 0) }) },
              { value: 'archived', label: t('Archivovaní ({length})', { length: archived?.length ?? 0 }) },
            ]}
          />
        </div>
      )}

      {view === 'active' && panel(
        <>
      {others.length >= 6 && (
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            aria-label={t('Hľadať klienta')}
            placeholder={t('Hľadať klienta')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            className="h-11 w-full rounded-sm border border-border-input bg-surface pl-10 pr-4 text-base"
          />
        </div>
      )}

      {others.length >= 3 && (
        <label className="mb-3 flex items-center gap-3">
          <span className="meta shrink-0">{t('Zoradiť')}</span>
          <select
            value={sort}
            onChange={(e) => chooseSort(e.target.value as Sort)}
            className="h-11 min-w-0 flex-1 rounded-sm border border-border-input bg-surface px-3 text-base font-semibold text-text"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {t(s.label)}
              </option>
            ))}
          </select>
        </label>
      )}

      {rows === undefined && <p className="text-muted">{t('Načítavam…')}</p>}

      {rows && others.length === 0 && (
        <EmptyState
          icon={<SketchPose pose="hang" />}
          text={t('Zatiaľ nemáš žiadneho klienta. Pridaj prvého, nastav mu cenu tréningu a zapisuj mu platby.')}
          action={<Button onClick={() => setAdding(true)}>{t('Pridať klienta')}</Button>}
        />
      )}

      {rows && others.length > 0 && shown.length === 0 && <p className="rounded-lg bg-surface px-4 py-4 text-muted">{t('Nikto sa nezhoduje s „{query}".', { query })}</p>}
      {shown.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-lg bg-surface px-4">
          {shown.map(({ client, credit, activity, next, reasons }) => (
            <li key={client.id} className="flex items-stretch">
              <Link to={'/clients/' + client.id} className="flex min-h-16 min-w-0 flex-1 flex-col justify-center gap-0.5 py-3">
                <span className="flex items-baseline gap-2">
                  <span className={['min-w-0 break-words text-lg font-semibold leading-6', reasons.length > 0 ? 'text-danger-text' : ''].join(' ')}>{client.name}</span>
                  <CreditBadge credit={credit} chip />
                </span>
                <span className={['nums min-w-0 truncate text-sm', next ? 'font-medium text-accent-text' : 'text-muted'].join(' ')}>
                  {next
                    ? dayLabel(next.day, today) + (next.time ? ' ' + next.time : '') + ' · ' + next.routine_name
                    : activity.lastAt == null
                      ? t('Zatiaľ bez tréningu')
                      : lastLabel(activity.lastAt, today) + ' · ' + activity.last7 + ' ' + plural(activity.last7, 'tréning', 'tréningy', 'tréningov') + t(' za 7 dní')}
                </span>
                {reasons.length > 0 && (
                  <span className="flex flex-wrap gap-1.5 pt-1">
                    {reasons.map((r) => (
                      <span key={r.kind} className={['rounded-sm px-2.5 py-0.5 text-xs font-medium', reasonTone(r)].join(' ')}>
                        {reasonText(r)}
                      </span>
                    ))}
                  </span>
                )}
              </Link>
              <button
                type="button"
                aria-label={t('Naplánovať: ') + client.name}
                onClick={() => setScheduleFor(client.id)}
                className="flex w-11 shrink-0 items-center justify-end text-accent-text"
              >
                <CalendarPlus className="size-5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {mine && (
        <section aria-label={t('Môj tréning')} className="mt-3">
          <Link to={'/clients/' + mine.client.id} className="flex min-h-14 items-center justify-between gap-3 rounded-lg bg-surface px-4 py-3">
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold">
                {clientName(mine.client)} <span className="text-sm font-normal text-muted">{t('(tvoj tréning)')}</span>
              </span>
              <span className="block text-sm text-muted">
                {mine.activity.lastAt == null ? t('Zatiaľ bez tréningu') : t('Naposledy {when}', { when: fmtAgo(mine.activity.lastAt) })}
              </span>
            </span>
          </Link>
        </section>
      )}

        </>,
      )}

      {view === 'archived' && archived && panel(
        <section aria-label={t('Archivovaní ({length})', { length: archived.length })}>
          <ul className="flex flex-col divide-y divide-border rounded-lg bg-surface px-4">
            {archived.map((c) => (
              <li key={c.id}>
                <Link to={'/clients/' + c.id} className="flex min-h-12 items-center py-3 text-muted">
                  <span className="truncate">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ScheduleSheet open={scheduleFor != null} onClose={() => setScheduleFor(null)} clientId={scheduleFor ?? undefined} onDone={say} />
      <Toast message={toast} done />

      <BottomSheet open={adding} onClose={() => setAdding(false)} title={t('Nový klient')}>
        {adding && (
          <ClientForm
            submitLabel={t('Pridať klienta')}
            onSubmit={async (v) => {
              const id = await createClient(v)
              setAdding(false)
              navigate('/clients/' + id)
            }}
          />
        )}
      </BottomSheet>
      </PullToSync>
    </main>
  )
}
