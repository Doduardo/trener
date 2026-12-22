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
import { useClientBoard, useCoachOverview } from '../hooks'
import { fmtAgo, fmtDate, fmtMoney, fmtTime, plural, weekdayLong } from '../lib/format'
import { useDesktop } from '../lib/media'
import { dayLabel } from '../lib/when'
import { AsideBlock, Facts, Page } from '../ui/Page'
import { Reasons } from '../ui/Reasons'
import { Button } from '../ui/Button'
import { BottomSheet, EmptyState, Toast } from '../ui/Chrome'
import { ClientForm } from '../ui/ClientForm'
import { CreditBadge, CreditText } from '../ui/Credit'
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
  const overview = useCoachOverview()
  const desktop = useDesktop()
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
    <Page
      className="pt-4"
      aside={overview && overview.activeClients > 0 && (
        <AsideBlock title={t('Prehľad klientov')}>
          <Facts
            items={[
              { label: t('Aktívni klienti'), value: overview.activeClients },
              { label: t('Vyžadujú pozornosť'), value: overview.attention.length },
              { label: t('Tréningy za 7 dní'), value: overview.sessions7 },
              { label: t('Tréningy za 30 dní'), value: overview.sessions30 },
              { label: t('Prijaté za 30 dní'), value: fmtMoney(overview.paid30Cents) },
              { label: t('Dlhy'), value: fmtMoney(overview.owedCents), tone: overview.owedCents > 0 ? 'text-danger-text' : '' },
            ]}
          />
        </AsideBlock>
      )}
    >
      <PullToSync>
      <header className="mb-4 flex items-center justify-between gap-2">
        <h1 className="rule-top screen-title">{t('Klienti')}</h1>
        <Button size={desktop ? 'md' : 'icon'} aria-label={t('Pridať')} title={t('Pridať')} onClick={() => setAdding(true)}>
          <Plus className="size-5" aria-hidden />
          {desktop && t('Pridať klienta')}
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
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-4">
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
        <label className="mb-3 flex items-center gap-3 lg:col-start-2">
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
      </div>

      {rows === undefined && <p className="text-muted">{t('Načítavam…')}</p>}

      {rows && others.length === 0 && (
        <EmptyState
          icon={<SketchPose pose="hang" />}
          text={t('Zatiaľ nemáš žiadneho klienta. Pridaj prvého, nastav mu cenu tréningu a zapisuj mu platby.')}
          action={<Button onClick={() => setAdding(true)}>{t('Pridať klienta')}</Button>}
        />
      )}

      {rows && others.length > 0 && shown.length === 0 && <p className="border-y border-border py-4 text-muted">{t('Nikto sa nezhoduje s „{query}".', { query })}</p>}
      {desktop && shown.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{t('Klient')}</th>
              <th scope="col">{t('Kredit')}</th>
              <th scope="col">{t('Ďalší termín')}</th>
              <th scope="col">{t('Naposledy')}</th>
              <th scope="col" className="num">{t('Za 7 dní')}</th>
              <th scope="col"><span className="sr-only">{t('Naplánovať')}</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ client, credit, activity, next, reasons }) => {
              // the credit has its own column; the rest of the reasons stand under the name
              const other = reasons.filter((r) => r.kind === 'missed' || r.kind === 'quiet')
              return (
                <tr key={client.id} className="row-link cursor-pointer" onClick={(e) => { if (!(e.target as Element).closest('a, button')) navigate('/clients/' + client.id) }}>
                  <td className="w-[34%]">
                    <Link to={'/clients/' + client.id} className="flex min-h-10 flex-col justify-center text-base font-semibold">
                      <span className="break-words">{client.name}</span>
                      {other.length > 0 && <Reasons reasons={other} />}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap"><CreditText credit={credit} /></td>
                  <td>
                    {next ? (
                      <>
                        <span className="nums block whitespace-nowrap font-medium">{dayLabel(next.day, today)}{next.time ? ' ' + next.time : ''}</span>
                        <span className="block break-words text-muted">{next.routine_name}</span>
                      </>
                    ) : (
                      <span className="text-muted">{t('Bez termínu')}</span>
                    )}
                  </td>
                  <td className="nums whitespace-nowrap">{activity.lastAt == null ? <span className="text-muted">{t('Zatiaľ bez tréningu')}</span> : lastLabel(activity.lastAt, today)}</td>
                  <td className="num">{activity.last7}</td>
                  <td className="!p-0">
                    <button type="button" aria-label={t('Naplánovať: ') + client.name} title={t('Naplánovať')} onClick={() => setScheduleFor(client.id)} className="flex size-11 items-center justify-center rounded-md text-accent-text">
                      <CalendarPlus className="size-5" aria-hidden />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {!desktop && shown.length > 0 && (
        <ul className="ledger flex flex-col">
          {shown.map(({ client, credit, activity, next, reasons }) => (
            <li key={client.id} className="flex items-stretch">
              <Link to={'/clients/' + client.id} className="flex min-h-16 min-w-0 flex-1 flex-col justify-center gap-0.5 py-3">
                <span className="flex items-baseline gap-2">
                  <span className={'min-w-0 break-words text-lg font-semibold leading-6'}>{client.name}</span>
                  {/* where the credit needs a look, the line below says it in words */}
                  {!reasons.some((r) => r.kind === 'owes' || r.kind === 'low' || r.kind === 'no_credit') && <CreditBadge credit={credit} chip />}
                </span>
                <span className={['nums min-w-0 truncate text-sm', next ? 'font-medium text-text' : 'text-muted'].join(' ')}>
                  {next
                    ? dayLabel(next.day, today) + (next.time ? ' ' + next.time : '') + ' · ' + next.routine_name
                    : activity.lastAt == null
                      ? t('Zatiaľ bez tréningu')
                      : lastLabel(activity.lastAt, today) + ' · ' + activity.last7 + ' ' + plural(activity.last7, 'tréning', 'tréningy', 'tréningov') + t(' za 7 dní')}
                </span>
                {reasons.length > 0 && <Reasons reasons={reasons} />}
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
          <Link to={'/clients/' + mine.client.id} className="flex min-h-14 items-center justify-between gap-3 rounded-lg bg-surface px-4 py-3 transition-colors hover:bg-surface-2">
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
          <ul className="ledger flex flex-col">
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
    </Page>
  )
}
