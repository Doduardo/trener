import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, FileText, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  addPayment,
  archiveClient,
  ClientError,
  deletePayment,
  eraseClient,
  getFootprint,
  listLedger,
  parseMoney,
  setCurrentClient,
  updateClient,
} from '../data/clients'
import type { LedgerEntry } from '../data/clients'
import { db } from '../data/db'
import { listPlans, PlanError, planFromHistory } from '../data/plans'
import { listRoutines } from '../data/routines'
import type { PlanStatus } from '../data/plans'
import { useCredit } from '../hooks'
import { fmtDate, fmtMoney, fmtSessions, fromDateInput, plural, toDateInput } from '../lib/format'
import { Button } from '../ui/Button'
import { BottomSheet, Toast } from '../ui/Chrome'
import { ClientForm } from '../ui/ClientForm'
import { CreditCard } from '../ui/Credit'
import { Field, SegmentedControl } from '../ui/Inputs'

type Kind = 'payment' | 'writeoff'

function PaymentForm({ priceCents, onSubmit }: { priceCents: number; onSubmit: (cents: number, note: string, paidAt: number) => Promise<void> }) {
  const [kind, setKind] = useState<Kind>('payment')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(() => toDateInput(Date.now()))
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  // Set at once, before the screen redraws, so two taps in the same instant save only once
  const latch = useRef(false)
  const cents = parseMoney(amount)
  const covers = cents != null && priceCents > 0 && kind === 'payment' ? Math.floor(cents / priceCents) : null

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || latch.current) return
    if (cents == null) {
      setError('Zadaj sumu v eurách, napríklad 100 alebo 22,50.')
      return
    }
    setError(undefined)
    latch.current = true
    setBusy(true)
    try {
      await onSubmit(kind === 'payment' ? cents : -cents, note, fromDateInput(date, Date.now()))
    } catch {
      latch.current = false
      setBusy(false)
      setError('Nepodarilo sa uložiť. Skús to znova.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <SegmentedControl
        label="Druh"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'payment', label: 'Platba' },
          { value: 'writeoff', label: 'Odpis' },
        ]}
      />
      <Field
        label="Suma (€)"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        inputMode="decimal"
        placeholder="napr. 100"
        error={error}
        helper={covers != null ? 'Stačí na ' + fmtSessions(covers) + ' po ' + fmtMoney(priceCents) : kind === 'writeoff' ? 'Odpis zníži kredit, napríklad pri oprave chyby.' : undefined}
        autoComplete="off"
      />
      <Field label="Dátum" type="date" value={date} onChange={(e) => setDate(e.target.value)} max={toDateInput(Date.now())} />
      <Field label="Poznámka" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="napr. balík 10 tréningov, hotovosť" autoComplete="off" />
      <Button type="submit" size="lg" loading={busy}>
        {kind === 'payment' ? 'Pridať platbu' : 'Uložiť odpis'}
      </Button>
    </form>
  )
}

function LedgerRow({ entry, onDelete }: { entry: LedgerEntry; onDelete: (id: string) => void }) {
  const label = entry.kind === 'workout' ? entry.title || 'Tréning' : entry.amountCents < 0 ? 'Odpis' : 'Platba'
  const note = entry.kind === 'payment' ? entry.note : ''
  const plus = entry.amountCents > 0
  return (
    <li className="flex min-h-14 items-center gap-3 rounded-lg bg-surface p-3 shadow-card">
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
          aria-label={'Zmazať záznam: ' + label + ' ' + fmtMoney(entry.amountCents)}
          onClick={() => onDelete(entry.id)}
          className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      )}
    </li>
  )
}

function planLabel(status: PlanStatus, week: number | null, weeks: number): string {
  if (status === 'running') return 'Týždeň ' + week + ' z ' + weeks
  if (status === 'upcoming') return 'Začne sa'
  if (status === 'finished') return 'Skončil'
  return 'Nenaplánovaný'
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
      <p className="text-muted">
        Zmizne klient {name} aj všetko, čo k nemu patrí
        {footprint ? ': ' + footprint.workouts + ' ' + plural(footprint.workouts, 'tréning', 'tréningy', 'tréningov') + ', ' + footprint.sets + ' ' + plural(footprint.sets, 'séria', 'série', 'sérií') + ', ' + footprint.routines + ' ' + plural(footprint.routines, 'rutina', 'rutiny', 'rutín') + ' a ' + footprint.payments + ' ' + plural(footprint.payments, 'platba', 'platby', 'platieb') : ''}. Nedá sa to vrátiť.
      </p>
      <p className="text-sm text-muted">
        Ak ho chceš len skryť, použi Archivovať. Pred zmazaním si môžeš v <Link to="/profile" className="text-accent underline">Profile</Link> uložiť zálohu.
      </p>
      <Field label={'Na potvrdenie napíš meno: ' + name} value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
      {error && (
        <p role="alert" className="text-sm text-danger">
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
            setError(e instanceof ClientError && e.code === 'workout_active' ? 'Klient má rozpracovaný tréning. Najprv ho dokonči alebo zahoď.' : 'Zmazanie sa nepodarilo a nič sa nezmenilo.')
          }
        }}
      >
        Zmazať natrvalo
      </Button>
      <Button variant="secondary" size="lg" onClick={onCancel}>
        Zrušiť
      </Button>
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
  const [sheet, setSheet] = useState<'payment' | 'edit' | 'archive' | 'erase' | null>(null)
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
          ? 'Klient nemá žiadny odcvičený tréning, z ktorého by sa plán dal urobiť.'
          : e instanceof PlanError && e.code === 'no_routines'
            ? 'Názvy tréningov klienta sa nezhodujú so žiadnou jeho rutinou.'
            : 'Plán sa nepodarilo vytvoriť.',
      )
    }
  }

  if (client === undefined) return <p className="pt-4 text-muted">Načítavam…</p>
  if (client === null) return <Navigate to="/clients" replace />

  function say(text: string) {
    setToast(text)
    setTimeout(() => setToast(null), 3000)
  }

  async function train() {
    try {
      await setCurrentClient(id)
      navigate('/')
    } catch (e) {
      say(e instanceof ClientError && e.code === 'workout_active' ? 'Najprv dokonči alebo zahoď prebiehajúci tréning.' : 'Klienta sa nepodarilo prepnúť.')
    }
  }

  return (
    <main className="pt-2">
      <Link to="/clients" className="inline-flex min-h-11 items-center gap-1 text-accent">
        <ChevronLeft className="size-4" aria-hidden /> Klienti
      </Link>
      <header className="mb-4 flex items-start justify-between gap-2">
        <h1 className="min-w-0 break-words text-xl font-bold">{client.name}</h1>
        <Button variant="secondary" size="icon" aria-label="Upraviť klienta" onClick={() => setSheet('edit')}>
          <Pencil className="size-4" aria-hidden />
        </Button>
      </header>

      {!client.is_self && credit && <CreditCard credit={credit} />}

      <div className="mt-3 flex flex-col gap-2">
        {!client.is_self && (
          <Button size="lg" onClick={() => setSheet('payment')}>
            <Plus className="size-4" aria-hidden /> Pridať platbu
          </Button>
        )}
        {client.archived ? (
          <p className="rounded-lg bg-surface-2 p-3 text-sm text-muted">Klient je archivovaný. Obnov ho, ak s ním chceš znova trénovať.</p>
        ) : (
          <Button variant="secondary" size="lg" onClick={train}>
            <Play className="size-4" aria-hidden /> Trénovať{client.is_self ? '' : ' tohto klienta'}
          </Button>
        )}
        <Link to={'/clients/' + id + '/report'} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-md bg-surface-2 px-6 font-semibold text-text">
          <FileText className="size-4" aria-hidden /> Report a tlač do PDF
        </Link>
      </div>

      {client.notes && (
        <section className="mt-6" aria-labelledby="notes-title">
          <h2 id="notes-title" className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">
            Poznámky
          </h2>
          <p className="whitespace-pre-wrap rounded-lg bg-surface p-3 shadow-card">{client.notes}</p>
        </section>
      )}

      <section className="mt-6" aria-labelledby="routines-title">
        <h2 id="routines-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
          Rutiny
        </h2>
        {routines && routines.routines.length === 0 ? (
          <p className="rounded-lg bg-surface p-4 text-muted shadow-card">Zatiaľ žiadna rutina. Vzniknú pri importe tréningov alebo v záložke Rutiny.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {routines?.routines.map((r) => (
              <li key={r.routine.id}>
                <Link to={'/routines/' + r.routine.id} className="block min-h-14 rounded-lg bg-surface p-3 shadow-card">
                  <span className="block break-words font-semibold">{r.routine.name}</span>
                  <span className="block text-sm text-muted">
                    {r.exerciseCount} {plural(r.exerciseCount, 'cvik', 'cviky', 'cvikov')}
                    {r.exerciseNames.length > 0 && ' · ' + r.exerciseNames.slice(0, 3).join(', ') + (r.exerciseCount > 3 ? ', …' : '')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6" aria-labelledby="plans-title">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="plans-title" className="text-sm font-semibold uppercase tracking-wide text-muted">
            Plány
          </h2>
          {!client.archived && (
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => void makePlanFromHistory()} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent">
                Plán z histórie
              </button>
              <Link to={'/clients/' + id + '/plans/new'} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent">
                <Plus className="size-4" aria-hidden /> Nový plán
              </Link>
            </div>
          )}
        </div>
        {planNote && (
          <p role="alert" className="mb-2 text-sm text-danger">
            {planNote}
          </p>
        )}
        {plans && plans.length === 0 ? (
          <p className="rounded-lg bg-surface p-4 text-muted shadow-card">Zatiaľ žiadny plán. Rozpíš viac týždňov tréningov z rutín tohto klienta.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {plans?.map((p) => (
              <li key={p.plan.id}>
                <Link to={'/plans/' + p.plan.id} className="flex min-h-14 items-center justify-between gap-3 rounded-lg bg-surface p-3 shadow-card">
                  <span className="min-w-0">
                    <span className="block truncate text-base font-semibold">{p.plan.name}</span>
                    <span className="block text-sm text-muted">
                      {p.plan.weeks} {plural(p.plan.weeks, 'týždeň', 'týždne', 'týždňov')} · {p.sessions} {plural(p.sessions, 'tréning', 'tréningy', 'tréningov')}
                    </span>
                  </span>
                  <span className={['shrink-0 text-sm', p.status === 'running' ? 'font-semibold text-accent' : 'text-muted'].join(' ')}>{planLabel(p.status, p.week, p.plan.weeks)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!client.is_self && (
        <section className="mt-6" aria-labelledby="ledger-title">
          <h2 id="ledger-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
            Platby a tréningy
          </h2>
          {ledger && ledger.length === 0 ? (
            <p className="rounded-lg bg-surface p-4 text-muted shadow-card">Zatiaľ žiadna platba ani odpočítaný tréning.</p>
          ) : (
            <ul className="flex flex-col gap-2">{ledger?.map((e) => <LedgerRow key={e.kind + e.id} entry={e} onDelete={setToDelete} />)}</ul>
          )}
        </section>
      )}

      {!client.is_self && (
        <div className="mt-8 flex flex-col items-start gap-1">
          {client.archived ? (
            <Button variant="secondary" onClick={() => void archiveClient(id, false)}>
              Obnoviť klienta
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => setSheet('archive')}>
              Archivovať klienta
            </Button>
          )}
          <Button variant="ghost" className="text-danger" onClick={() => setSheet('erase')}>
            Zmazať klienta natrvalo
          </Button>
        </div>
      )}

      <BottomSheet open={sheet === 'payment'} onClose={() => setSheet(null)} title="Nová platba">
        {sheet === 'payment' && (
          <PaymentForm
            priceCents={credit?.priceCents ?? 0}
            onSubmit={async (cents, note, paidAt) => {
              await addPayment(id, { amount_cents: cents, note, paid_at: paidAt })
              setSheet(null)
              say(cents > 0 ? 'Platba pridaná.' : 'Odpis uložený.')
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet open={sheet === 'edit'} onClose={() => setSheet(null)} title="Upraviť klienta">
        {sheet === 'edit' && (
          <ClientForm
            initial={{ name: client.name, notes: client.notes, session_price_cents: client.session_price_cents }}
            submitLabel="Uložiť"
            onSubmit={async (v) => {
              await updateClient(id, client.is_self ? { name: v.name, notes: v.notes } : v)
              setSheet(null)
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet open={sheet === 'erase'} onClose={() => setSheet(null)} title="Zmazať klienta natrvalo?">
        {sheet === 'erase' && <EraseForm id={id} name={client.name} onCancel={() => setSheet(null)} onErased={() => navigate('/clients', { replace: true })} />}
      </BottomSheet>

      <BottomSheet open={sheet === 'archive'} onClose={() => setSheet(null)} title="Archivovať klienta?">
        <p className="mb-4 text-muted">Klient zmizne zo zoznamu, ale jeho tréningy a platby zostanú uložené.</p>
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            size="lg"
            onClick={async () => {
              await archiveClient(id, true)
              navigate('/clients', { replace: true })
            }}
          >
            Archivovať
          </Button>
          <Button variant="secondary" size="lg" onClick={() => setSheet(null)}>
            Zrušiť
          </Button>
        </div>
      </BottomSheet>

      <BottomSheet open={toDelete != null} onClose={() => setToDelete(null)} title="Zmazať záznam?">
        <p className="mb-4 text-muted">Kredit klienta sa zníži alebo zvýši o túto sumu. Dá sa vrátiť len novým zápisom.</p>
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            size="lg"
            onClick={async () => {
              if (toDelete) await deletePayment(toDelete)
              setToDelete(null)
            }}
          >
            Zmazať
          </Button>
          <Button variant="secondary" size="lg" onClick={() => setToDelete(null)}>
            Zrušiť
          </Button>
        </div>
      </BottomSheet>

      <Toast message={toast} />
    </main>
  )
}
