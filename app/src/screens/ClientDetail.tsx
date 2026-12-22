import { useDay } from '../lib/day'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarPlus, ChevronLeft, FileText, MoreHorizontal, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { Halter } from '../ui/icons'
import { useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  addPayment,
  archiveClient,
  ClientError,
  deletePayment,
  eraseClient,
  getClientStats,
  getFootprint,
  listLedger,
  parseMoney,
  previewBackcharge,
  updateClient,
} from '../data/clients'
import type { LedgerEntry } from '../data/clients'
import { db } from '../data/db'
import { getAgenda, listPlans, listSessions, PlanError, planFromHistory, weekdayOfDay } from '../data/plans'
import { listRoutines } from '../data/routines'
import type { PlanStatus } from '../data/plans'
import { listWorkouts } from '../data/workouts'
import { musclesSince } from '../data/week'
import { MuscleMap } from '../ui/BodyMap'
import { useCredit, useUnit, useWeekOf } from '../hooks'
import { dayLabel } from '../lib/when'
import { fmtAgo, fmtDate, fmtDayMonth, fmtMoney, fmtSessions, fromDateInput, plural, toDateInput, weekdayShort } from '../lib/format'
import { Button, IconLink } from '../ui/Button'
import { BottomSheet, Toast } from '../ui/Chrome'
import { ClientForm } from '../ui/ClientForm'
import { CreditCard, CreditRow } from '../ui/Credit'
import { Field, SegmentedControl } from '../ui/Inputs'
import { focusTraining } from '../ui/ClientFilter'
import { ScheduleSheet } from '../ui/ScheduleSheet'
import type { ScheduledEdit } from '../ui/ScheduleSheet'
import { TabPanel, Tabs } from '../ui/Tabs'
import { WorkoutCard, WorkoutList } from '../ui/WorkoutList'
import { useRoomForAside } from '../lib/media'
import { Page } from '../ui/Page'
import { WeekCard } from '../ui/WeekCard'
import { t } from '../i18n'
import { exName } from '../i18n/exercises'
import { clientName } from '../i18n/clientName'

type Kind = 'payment' | 'writeoff'
type TabId = 'prehlad' | 'rutiny' | 'historia' | 'platby'
const TAB_IDS: readonly string[] = ['prehlad', 'rutiny', 'historia', 'platby']

function PaymentForm({
  clientId,
  priceCents,
  onSubmit,
}: {
  clientId: string
  priceCents: number
  onSubmit: (cents: number, note: string, paidAt: number, chargePast: boolean) => Promise<void>
}) {
  const [kind, setKind] = useState<Kind>('payment')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(() => toDateInput(Date.now()))
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  // Set at once, before the screen redraws, so two taps in the same instant save only once
  const latch = useRef(false)
  const cents = parseMoney(amount)
  const [chargePast, setChargePast] = useState(true)
  const paidAt = fromDateInput(date, Date.now())
  const isPast = date < toDateInput(Date.now())
  const back = useLiveQuery(
    () => (kind === 'payment' && cents != null && cents > 0 && isPast ? previewBackcharge(clientId, cents, paidAt) : undefined),
    [clientId, kind, cents, isPast, paidAt],
  )
  const covers = cents != null && priceCents > 0 && kind === 'payment' ? Math.floor(cents / priceCents) : null

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || latch.current) return
    if (cents == null) {
      setError(t('Zadaj sumu v eurách, napríklad 100 alebo 22,50.'))
      return
    }
    setError(undefined)
    latch.current = true
    setBusy(true)
    try {
      await onSubmit(kind === 'payment' ? cents : -cents, note, paidAt, chargePast && back != null && back.count > 0)
    } catch {
      latch.current = false
      setBusy(false)
      setError(t('Nepodarilo sa uložiť. Skús to znova.'))
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <SegmentedControl
        label={t('Druh')}
        value={kind}
        onChange={setKind}
        options={[
          { value: 'payment', label: t('Platba') },
          { value: 'writeoff', label: t('Odpis') },
        ]}
      />
      <Field
        label={t('Suma (€)')}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        inputMode="decimal"
        placeholder={t('napr. 100')}
        error={error}
        helper={covers != null ? t('Stačí na {sessions} po {price}', { sessions: fmtSessions(covers), price: fmtMoney(priceCents) }) : kind === 'writeoff' ? t('Odpis zníži kredit, napríklad pri oprave chyby.') : undefined}
        autoComplete="off"
      />
      <Field label={t('Dátum')} type="date" value={date} onChange={(e) => setDate(e.target.value)} max={toDateInput(Date.now())} />
      {back && back.count > 0 && (
        <label className="flex items-start gap-3 text-base">
          <input type="checkbox" className="mt-1 size-5" checked={chargePast} onChange={(e) => setChargePast(e.target.checked)} />
          <span>{t('Odpočítať odtrénované tréningy od tohto dňa')}{' '}<span className="block text-sm text-muted">{t('{count} {plural} po {fmtMoney} = {fmtMoney2}. Ide o tréningy, ktoré ešte nemajú účtovanú cenu.', { count: back.count, plural: plural(back.count, 'tréning', 'tréningy', 'tréningov'), fmtMoney: fmtMoney(back.priceCents), fmtMoney2: fmtMoney(back.count * back.priceCents) })}</span>
          </span>
        </label>
      )}
      <Field label={t('Poznámka')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder={t('napr. balík 10 tréningov, hotovosť')} autoComplete="off" />
      <Button type="submit" size="lg" loading={busy}>
        {kind === 'payment' ? t('Pridať platbu') : t('Uložiť odpis')}
      </Button>
    </form>
  )
}

function LedgerRow({ entry, onDelete }: { entry: LedgerEntry; onDelete: (id: string) => void }) {
  const label = entry.kind === 'workout' ? entry.title || t('Tréning') : entry.amountCents < 0 ? t('Odpis') : t('Platba')
  const note = entry.kind === 'payment' ? entry.note : ''
  const plus = entry.amountCents > 0
  return (
    <li className="flex min-h-14 items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-medium">{label}</p>
        <p className="truncate text-sm text-muted">
          {fmtDate(entry.at)}
          {note && ' · ' + note}
        </p>
      </div>
      <p className={['tnum shrink-0 text-base font-semibold', plus ? 'text-success' : 'text-text'].join(' ')}>
        {plus ? '+' : ''}
        {fmtMoney(entry.amountCents)}
      </p>
      {entry.kind === 'payment' && (
        <button
          type="button"
          aria-label={t('Zmazať záznam: ') + label + ' ' + fmtMoney(entry.amountCents)}
          onClick={() => onDelete(entry.id)}
          className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      )}
    </li>
  )
}

function ActionTile({ icon, label, onClick, primary }: { icon: React.ReactNode; label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={['flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-md px-2 py-2 text-center text-sm font-semibold leading-tight transition-colors lg:min-h-12 lg:flex-row lg:gap-2', primary ? 'bg-accent text-on-accent hover:bg-accent-hover' : 'border border-border-input text-text hover:bg-surface'].join(' ')}
    >
      {icon}
      {label}
    </button>
  )
}

function planLabel(status: PlanStatus, week: number | null, weeks: number): string {
  if (status === 'running') return t('Týždeň {week} z {weeks}', { week: week ?? 1, weeks })
  if (status === 'upcoming') return t('Začne sa')
  if (status === 'finished') return t('Skončil')
  return t('Nenaplánovaný')
}

/** The last step before everything about a client is gone: say what goes, and make the name be typed. */
function EraseForm({ id, name, onCancel, onErased }: { id: string; name: string; onCancel: () => void; onErased: () => void }) {
  const footprint = useLiveQuery(() => getFootprint(id), [id])
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const ok = typed.trim().toLowerCase() === name.trim().toLowerCase()
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted">{t('Zmizne klient {name} aj všetko, čo k nemu patrí{details}. Nedá sa to vrátiť.', {
          name,
          details: footprint
            ? t(': {workouts} {w}, {sets} {s}, {routines} {r} a {payments} {p}', {
                workouts: footprint.workouts,
                w: plural(footprint.workouts, 'tréning', 'tréningy', 'tréningov'),
                sets: footprint.sets,
                s: plural(footprint.sets, 'séria', 'série', 'sérií'),
                routines: footprint.routines,
                r: plural(footprint.routines, 'rutina', 'rutiny', 'rutín'),
                payments: footprint.payments,
                p: plural(footprint.payments, 'platba', 'platby', 'platieb'),
              })
            : '',
        })}</p>
      <p className="text-sm text-muted">{t('Ak ho chceš len skryť, použi Archivovať.')} {t('Pred zmazaním si môžeš uložiť zálohu v')}{' '}<Link to="/profile" className="text-accent-text underline">{t('Profile')}</Link>.</p>
      <Field label={t('Na potvrdenie napíš meno: ') + name} value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
      <Button
        variant="danger"
        size="lg"
        disabled={!ok}
        loading={busy}
        onClick={async () => {
          setBusy(true)
          try {
            await eraseClient(id)
            onErased()
          } catch (e) {
            setBusy(false)
            setError(e instanceof ClientError && e.code === 'workout_active' ? t('Klient má rozpracovaný tréning. Najprv ho dokonči alebo zahoď.') : t('Zmazanie sa nepodarilo a nič sa nezmenilo.'))
          }
        }}
      >{t('Zmazať natrvalo')}</Button>
      <Button variant="secondary" size="lg" onClick={onCancel}>{t('Zrušiť')}</Button>
    </div>
  )
}

/** S16: one client. Credit, payments, and the button that makes every screen follow them. */
export function ClientDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const client = useLiveQuery(async () => (await db.clients.get(id)) ?? null, [id])
  const credit = useCredit(id)
  const ledger = useLiveQuery(() => listLedger(id), [id])
  const plans = useLiveQuery(() => listPlans(id), [id])
  const routines = useLiveQuery(() => listRoutines(id), [id])
  const [sheet, setSheet] = useState<'payment' | 'edit' | 'archive' | 'erase' | 'more' | null>(null)
  const [params, setParams] = useSearchParams()
  const unit = useUnit()
  const stats = useLiveQuery(() => getClientStats(id), [id])
  const [histLimit, setHistLimit] = useState(50)
  const today = useDay()
  const scheduled = useLiveQuery(async () => (await listSessions(id, today, today + 365)).filter((x) => x.single), [id, today])
  const next = useLiveQuery(
    () =>
      db.transaction('r', db.tables, async () => {
        const agenda = await getAgenda(id, today)
        return agenda.today.find((s) => !s.done) ?? agenda.next?.sessions[0] ?? null
      }),
    [id, today],
  )
  const room = useRoomForAside()
  const week = useWeekOf(id)
  const [scheduling, setScheduling] = useState<{ editing?: ScheduledEdit } | null>(null)
  const asked = params.get('tab') ?? ''
  const rawTab: TabId = TAB_IDS.includes(asked) ? (asked as TabId) : 'prehlad'
  const muscles = useLiveQuery(() => musclesSince(id, 28), [id, today])
  const recent = useLiveQuery(() => listWorkouts(id, rawTab === 'historia' ? histLimit : 3), [id, rawTab, histLimit])
  const [toDelete, setToDelete] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [planNote, setPlanNote] = useState<string | undefined>()
  async function makePlanFromHistory() {
    setPlanNote(undefined)
    try {
      navigate('/plans/' + (await planFromHistory(id)))
    } catch (e) {
      setPlanNote(
        e instanceof PlanError && e.code === 'no_history'
          ? t('Klient nemá žiadny odcvičený tréning, z ktorého by sa plán dal urobiť.')
          : e instanceof PlanError && e.code === 'no_routines'
            ? t('Názvy tréningov klienta sa nezhodujú so žiadnou jeho rutinou.')
            : t('Plán sa nepodarilo vytvoriť.'),
      )
    }
  }

  if (client === undefined) return <p className="pt-4 text-muted">{t('Načítavam…')}</p>
  if (client === null) return <Navigate to="/clients" replace />

  function say(text: string) {
    setToast(text)
    setTimeout(() => setToast(null), 3000)
  }

  async function train() {
    await focusTraining(id)
    navigate('/training')
  }

  const tab: TabId = client.is_self && rawTab === 'platby' ? 'prehlad' : rawTab
  const tabOptions: { value: TabId; label: string }[] = [
    { value: 'prehlad', label: t('Prehľad') },
    { value: 'rutiny', label: t('Rutiny') },
    { value: 'historia', label: t('História') },
    ...(client.is_self ? [] : [{ value: 'platby' as const, label: t('Platby') }]),
  ]
  function setTab(t: TabId) {
    setParams(t === 'prehlad' ? {} : { tab: t }, { replace: true })
  }
  const statsText = stats === undefined ? ' ' : stats.workouts === 0 ? t('Zatiaľ bez tréningu') : stats.workouts + ' ' + plural(stats.workouts, 'tréning', 'tréningy', 'tréningov') + t(' · naposledy {when}', { when: fmtAgo(stats.lastAt ?? 0) })
  const programs = plans?.filter((p) => !p.plan.single)
  const running = programs?.find((p) => p.status === 'running')
  const showCredit = credit != null && (credit.priceCents > 0 || credit.paidCents > 0 || credit.chargedCents > 0)

  // the state of the client: first in the overview on a phone, beside every tab on a wide window
  const facts = (
    <>
          {client.notes && (
            <section className="mb-6" aria-labelledby="notes-title">
              <h2 id="notes-title" className="meta slash mb-1">{t('Poznámky')}</h2>
              <p className="whitespace-pre-wrap rounded-lg bg-surface px-4 py-3">{client.notes}</p>
            </section>
          )}
          {!client.is_self && showCredit && credit && (
            <div className="mb-4">
              <CreditRow credit={credit} />
            </div>
          )}
          {!client.archived && (
            <section className="mb-6" aria-labelledby="next-title">
              <h2 id="next-title" className="meta slash mb-2">{t('Ďalší tréning')}</h2>
              {next === undefined ? null : next ? (
                <Link to={'/routines/' + next.routine_id} className="flex min-h-14 items-center gap-3 rounded-lg bg-surface px-4 py-3">
                  <span className="w-20 shrink-0 text-sm font-semibold text-accent-text">
                    {dayLabel(next.day, today)}
                    {next.time && <span className="block text-sm font-normal text-muted">{next.time}</span>}
                  </span>
                  <span className="item-title min-w-0 break-words">{next.routine_name}</span>
                </Link>
              ) : (
                <p className="border-y border-border py-4 text-muted">{t('Nič naplánované.')}</p>
              )}
            </section>
          )}
          {running && (
            <section className="mb-6" aria-labelledby="running-title">
              <h2 id="running-title" className="meta slash mb-2">{t('Aktuálny plán')}</h2>
              <Link to={'/plans/' + running.plan.id} className="flex min-h-14 items-center justify-between gap-3 border-l-2 border-accent py-3 pl-3">
                <span className="min-w-0 break-words font-semibold text-accent-text">{running.plan.name}</span>
                <span className="shrink-0 text-sm text-accent-text">{planLabel(running.status, running.week, running.plan.weeks)}</span>
              </Link>
            </section>
          )}
    </>
  )

  return (
    <Page className="pt-2" aside={<div className="-mb-6">{facts}</div>}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link to="/clients" className="inline-flex min-h-11 items-center gap-1 text-accent-text">
          <ChevronLeft className="size-4" aria-hidden />{' '}{t('Klienti')}</Link>
        <div className="flex shrink-0 gap-2">
          <IconLink to={'/clients/' + id + '/report'} label={t('Výkaz a tlač do PDF')}>
            <FileText className="size-5" aria-hidden />
          </IconLink>
          <Button variant="secondary" size="icon" aria-label={t('Upraviť klienta')} onClick={() => setSheet('edit')}>
            <Pencil className="size-5" aria-hidden />
          </Button>
          {!client.is_self && (
            <Button variant="secondary" size="icon" aria-label={t('Ďalšie možnosti')} onClick={() => setSheet('more')}>
              <MoreHorizontal className="size-5" aria-hidden />
            </Button>
          )}
        </div>
      </div>
      <header className="mb-4">
        <h1 className="break-words page-title">{clientName(client)}</h1>
        <p className="nums text-[15px] text-muted">{statsText}</p>
      </header>

      {client.archived ? (
        <div className="flex flex-col gap-2 rounded-lg bg-surface px-4 py-3">
          <p className="text-sm text-muted">{t('Klient je archivovaný. Obnov ho, ak s ním chceš znova trénovať.')}</p>
          <Button variant="secondary" onClick={() => void archiveClient(id, false)}>{t('Obnoviť klienta')}</Button>
        </div>
      ) : (
        <div className={['grid gap-2', client.is_self ? 'grid-cols-2' : 'grid-cols-3'].join(' ')}>
          <ActionTile icon={<CalendarPlus className="size-5" aria-hidden />} label={t('Naplánovať')} onClick={() => setScheduling({})} />
          {!client.is_self && <ActionTile icon={<Wallet className="size-5" aria-hidden />} label={t('Platba')} onClick={() => setSheet('payment')} />}
          <ActionTile primary icon={<Halter className="size-5" aria-hidden />} label={t('Rutiny a tréning')} onClick={() => void train()} />
        </div>
      )}

      <div className="mt-4">
        <Tabs label={t('Sekcie klienta')} value={tab} options={tabOptions} onChange={setTab} />
      </div>

      {tab === 'prehlad' && (
        <TabPanel id="prehlad">
          {!room && facts}
          {!client.is_self && week && stats && stats.workouts > 0 && <div className="mb-8"><WeekCard week={week} title={t('Tento týždeň')} client={client} unit={unit} muscles={false} /></div>}
          {muscles && Object.keys(muscles).length > 0 && (
            <section className="mb-6" aria-labelledby="muscles-title">
              <h2 id="muscles-title" className="meta slash mb-2">{t('Svaly za posledné 4 týždne')}</h2>
              <div className="rounded-lg bg-surface p-4">
                <MuscleMap muscles={muscles} empty="" top={5} untrained />
              </div>
            </section>
          )}
          <section aria-labelledby="recent-title">
            <h2 id="recent-title" className="meta slash mb-2">{t('Posledné tréningy')}</h2>
            {recent === undefined ? (
              <div className="h-28 animate-pulse rounded-lg bg-surface-2" role="status" aria-busy="true" aria-label={t('Načítavam tréningy')} />
            ) : recent.length === 0 ? (
              <p className="border-y border-border py-4 text-muted">{t('Zatiaľ žiadny odcvičený tréning.')}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {recent.slice(0, 3).map((it) => (
                  <WorkoutCard key={it.workout.id} item={it} unit={unit} />
                ))}
                {stats && stats.workouts > 3 && (
                  <Button variant="secondary" onClick={() => setTab('historia')}>{t('Všetky tréningy ({workouts})', { workouts: stats.workouts })}</Button>
                )}
              </div>
            )}
          </section>
        </TabPanel>
      )}

      {tab === 'rutiny' && (
        <TabPanel id="rutiny">
          <section className="mb-6" aria-labelledby="sched-title">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 id="sched-title" className="meta slash">{t('Naplánované tréningy')}</h2>
              {!client.archived && (
                <button type="button" onClick={() => setScheduling({})} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent-text">
                  <CalendarPlus className="size-4" aria-hidden />{' '}{t('Naplánovať tréning')}</button>
              )}
            </div>
            {scheduled && scheduled.length === 0 ? (
              <p className="border-y border-border py-4 text-muted">{t('Zatiaľ nič naplánované. Vyber rutinu a deň, a tréning sa objaví na obrazovke Tréning v ten deň.')}</p>
            ) : (
              <ul className="ledger flex flex-col">
                {scheduled?.map((x) => (
                  <li key={x.plan_id}>
                    <button
                      type="button"
                      className="flex min-h-14 w-full items-center gap-3 py-3 text-left"
                      onClick={() => setScheduling({ editing: { planId: x.plan_id, clientId: id, routineId: x.routine_id, date: new Date(x.day * 86_400_000).toISOString().slice(0, 10), time: x.time ?? '' } })}
                    >
                      <span className="w-24 shrink-0 text-sm font-semibold text-accent-text">
                        {weekdayShort()[weekdayOfDay(x.day) - 1]} {fmtDayMonth(x.day)}
                        {x.time && <span className="block text-sm font-normal text-muted">{x.time}</span>}
                      </span>
                      <span className="item-title min-w-0 truncate">{x.routine_name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="routines-title">
            <h2 id="routines-title" className="meta slash mb-2">{t('Rutiny')}</h2>
            {routines && routines.routines.length === 0 ? (
              <p className="border-y border-border py-4 text-muted">{t('Zatiaľ žiadna rutina. Vzniknú pri importe tréningov alebo v záložke Rutiny.')}</p>
            ) : (
              <ul className="ledger flex flex-col">
                {routines?.routines.map((r) => (
                  <li key={r.routine.id}>
                    <Link to={'/routines/' + r.routine.id} className="block min-h-14 py-3">
                      <span className="item-title block break-words">{r.routine.name}</span>
                      <span className="block text-sm text-muted">
                        {r.exerciseCount} {plural(r.exerciseCount, 'cvik', 'cviky', 'cvikov')}
                        {r.exerciseNames.length > 0 && ' · ' + r.exerciseNames.slice(0, 3).map(exName).join(', ') + (r.exerciseCount > 3 ? ', …' : '')}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="mt-6" aria-labelledby="plans-title">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="plans-title" className="meta slash">{t('Plány')}</h2>
              {!client.archived && (
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => void makePlanFromHistory()} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-text">{t('Plán z histórie')}</button>
                  <Link to={'/clients/' + id + '/plans/new'} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent-text">
                    <Plus className="size-4" aria-hidden />{' '}{t('Nový plán')}</Link>
                </div>
              )}
            </div>
            {planNote && (
              <p role="alert" className="mb-2 text-sm text-danger-text">
                {planNote}
              </p>
            )}
            {programs && programs.length === 0 ? (
              <p className="border-y border-border py-4 text-muted">{t('Zatiaľ žiadny plán. Rozpíš viac týždňov tréningov z rutín tohto klienta.')}</p>
            ) : (
              <ul className="ledger flex flex-col">
                {programs?.map((p) => (
                  <li key={p.plan.id}>
                    <Link to={'/plans/' + p.plan.id} className="flex min-h-14 items-center justify-between gap-3 py-3">
                      <span className="min-w-0">
                        <span className="item-title block truncate">{p.plan.name}</span>
                        <span className="block text-sm text-muted">
                          {p.plan.weeks} {plural(p.plan.weeks, 'týždeň', 'týždne', 'týždňov')} · {p.sessions} {plural(p.sessions, 'tréning', 'tréningy', 'tréningov')}
                        </span>
                      </span>
                      <span className={['shrink-0 text-sm', p.status === 'running' ? 'font-semibold text-accent-text' : 'text-muted'].join(' ')}>{planLabel(p.status, p.week, p.plan.weeks)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </TabPanel>
      )}

      {tab === 'historia' && (
        <TabPanel id="historia">
          {recent === undefined ? (
            <div className="h-28 animate-pulse rounded-lg bg-surface-2" role="status" aria-busy="true" aria-label={t('Načítavam históriu')} />
          ) : recent.length === 0 ? (
            <p className="border-y border-border py-4 text-muted">{t('Zatiaľ žiadny odcvičený tréning.')}</p>
          ) : (
            <>
              <WorkoutList items={recent} unit={unit} headingLevel={2} />
              {recent.length === histLimit && (
                <Button variant="secondary" className="w-full" onClick={() => setHistLimit(histLimit + 50)}>{t('Zobraziť staršie')}</Button>
              )}
            </>
          )}
        </TabPanel>
      )}

      {tab === 'platby' && !client.is_self && (
        <TabPanel id="platby">
          {credit && <CreditCard credit={credit} />}
          <Button size="lg" className="mt-3 w-full" onClick={() => setSheet('payment')}>
            <Plus className="size-4" aria-hidden />{' '}{t('Pridať platbu')}</Button>
          <section className="mt-6" aria-labelledby="ledger-title">
            <h2 id="ledger-title" className="meta slash mb-2">{t('Platby a tréningy')}</h2>
            {ledger && ledger.length === 0 ? (
              <p className="border-y border-border py-4 text-muted">{t('Zatiaľ žiadna platba ani odpočítaný tréning.')}</p>
            ) : (
              <ul className="ledger flex flex-col">{ledger?.map((e) => <LedgerRow key={e.kind + e.id} entry={e} onDelete={setToDelete} />)}</ul>
            )}
          </section>
        </TabPanel>
      )}

      <ScheduleSheet
        open={scheduling != null}
        onClose={() => setScheduling(null)}
        clientId={id}
        editing={scheduling?.editing}
        onDone={say}
      />

      <BottomSheet open={sheet === 'more'} onClose={() => setSheet(null)} title={clientName(client)}>
        <div className="flex flex-col gap-2">
          {!client.archived && (
            <Button variant="secondary" size="lg" onClick={() => setSheet('archive')}>{t('Archivovať klienta')}</Button>
          )}
          <Button variant="danger" size="lg" onClick={() => setSheet('erase')}>{t('Zmazať klienta natrvalo')}</Button>
          <Button variant="ghost" size="lg" onClick={() => setSheet(null)}>{t('Zavrieť')}</Button>
        </div>
      </BottomSheet>

      <BottomSheet open={sheet === 'payment'} onClose={() => setSheet(null)} title={t('Nová platba')}>
        {sheet === 'payment' && (
          <PaymentForm
            clientId={id}
            priceCents={credit?.priceCents ?? 0}
            onSubmit={async (cents, note, paidAt, chargePast) => {
              await addPayment(id, { amount_cents: cents, note, paid_at: paidAt, charge_past: chargePast })
              setSheet(null)
              say(cents > 0 ? t('Platba pridaná.') : t('Odpis uložený.'))
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet open={sheet === 'edit'} onClose={() => setSheet(null)} title={t('Upraviť klienta')}>
        {sheet === 'edit' && (
          <ClientForm
            initial={{ name: client.name, notes: client.notes, email: client.email ?? '', session_price_cents: client.session_price_cents }}
            submitLabel={t('Uložiť')}
            onSubmit={async (v) => {
              await updateClient(id, client.is_self ? { name: v.name, notes: v.notes, email: v.email } : v)
              setSheet(null)
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet open={sheet === 'erase'} onClose={() => setSheet(null)} title={t('Zmazať klienta natrvalo?')}>
        {sheet === 'erase' && <EraseForm id={id} name={client.name} onCancel={() => setSheet(null)} onErased={() => navigate('/clients', { replace: true })} />}
      </BottomSheet>

      <BottomSheet open={sheet === 'archive'} onClose={() => setSheet(null)} title={t('Archivovať klienta?')}>
        <p className="mb-4 text-muted">{t('Klient zmizne zo zoznamu, ale jeho tréningy a platby zostanú uložené.')}</p>
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            size="lg"
            onClick={async () => {
              await archiveClient(id, true)
              navigate('/clients', { replace: true })
            }}
          >{t('Archivovať')}</Button>
          <Button variant="secondary" size="lg" onClick={() => setSheet(null)}>{t('Zrušiť')}</Button>
        </div>
      </BottomSheet>

      <BottomSheet open={toDelete != null} onClose={() => setToDelete(null)} title={t('Zmazať záznam?')}>
        <p className="mb-4 text-muted">{t('Kredit klienta sa zníži alebo zvýši o túto sumu. Dá sa vrátiť len novým zápisom.')}</p>
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            size="lg"
            onClick={async () => {
              if (toDelete) await deletePayment(toDelete)
              setToDelete(null)
            }}
          >{t('Zmazať')}</Button>
          <Button variant="secondary" size="lg" onClick={() => setToDelete(null)}>{t('Zrušiť')}</Button>
        </div>
      </BottomSheet>

      <Toast message={toast} done />
    </Page>
  )
}
