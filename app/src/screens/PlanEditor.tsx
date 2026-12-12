import { ChevronLeft, Copy, Minus, Plus, Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db } from '../data/db'
import { listClients } from '../data/clients'
import { copyPlanToClients, deletePlan, dayOfItem, dayOfText, getPlan, MAX_WEEKS, PlanError, savePlan } from '../data/plans'
import type { PlanItemDraft } from '../data/plans'
import { useRoutines } from '../hooks'
import { fmtDayMonth, plural, weekdayLong, weekdayShort } from '../lib/format'
import { Button } from '../ui/Button'
import { BottomSheet } from '../ui/Chrome'
import { Field, TextArea } from '../ui/Inputs'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'

/** Everything about a plan in one place: name, length, start, and what is trained on which day of which week. */
export function PlanEditor() {
  const { id, clientId: clientParam } = useParams()
  const navigate = useNavigate()
  const [clientId, setClientId] = useState<string | undefined>(clientParam)
  const [loaded, setLoaded] = useState(id == null)
  const [missing, setMissing] = useState(false)
  const [name, setName] = useState('')
  const [weeks, setWeeks] = useState(4)
  const [start, setStart] = useState('')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<PlanItemDraft[]>([])
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; start?: string; save?: string }>({})
  const [busy, setBusy] = useState(false)
  const [cell, setCell] = useState<{ week: number; weekday: number } | null>(null)
  const [sheet, setSheet] = useState<'leave' | 'delete' | 'copy' | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const client = useLiveQuery(async () => (clientId ? await db.clients.get(clientId) : undefined), [clientId])
  const routines = useRoutines(clientId)?.routines ?? []
  const routineName = new Map(routines.map((r) => [r.routine.id, r.routine.name]))

  useEffect(() => {
    if (!id) return
    let cancelled = false
    void (async () => {
      const p = await getPlan(id)
      if (cancelled) return
      if (!p) return setMissing(true)
      setClientId(p.client_id)
      setName(p.name)
      setWeeks(p.weeks)
      setStart(p.start_date ?? '')
      setNotes(p.notes)
      setItems(p.items)
      setLoaded(true)
    })()
    return () => {
      cancelled = true
    }
  }, [id])

  const touch = () => setDirty(true)
  const here = (week: number, weekday: number) => items.filter((i) => i.week === week && i.weekday === weekday)
  const hidden = items.filter((i) => i.week > weeks).length

  function toggle(week: number, weekday: number, routine_id: string) {
    setItems((xs) =>
      xs.some((i) => i.week === week && i.weekday === weekday && i.routine_id === routine_id)
        ? xs.filter((i) => !(i.week === week && i.weekday === weekday && i.routine_id === routine_id))
        : [...xs, { week, weekday, routine_id }],
    )
    touch()
  }

  function copyWeek(week: number) {
    setItems((xs) => [
      ...xs.filter((i) => i.week !== week + 1),
      ...xs.filter((i) => i.week === week).map((i) => ({ ...i, week: week + 1 })),
    ])
    touch()
  }

  async function save() {
    if (!clientId || busy) return
    const next: typeof errors = {}
    if (!name.trim()) next.name = t('Zadaj názov plánu.')
    if (start && dayOfText(start) == null) next.start = t('Zadaj platný dátum.')
    setErrors(next)
    if (next.name || next.start) return
    setBusy(true)
    try {
      const saved = await savePlan({
        id,
        client_id: clientId,
        name,
        weeks,
        start_date: start || null,
        notes,
        items: items.filter((i) => i.week <= weeks),
      })
      setDirty(false)
      setBusy(false)
      if (id) setMessage(t('Plán uložený.'))
      else navigate('/plans/' + saved, { replace: true })
    } catch (e) {
      setBusy(false)
      setErrors({ save: e instanceof PlanError ? t('Plán sa nepodarilo uložiť: skontroluj zadané hodnoty.') : t('Plán sa nepodarilo uložiť. Skús to znova.') })
    }
  }

  const leave = () => navigate(clientId ? '/clients/' + clientId : '/clients', { replace: true })
  const back = () => (dirty ? setSheet('leave') : leave())

  if (missing)
    return (
      <main className="pt-4">
        <p className="mb-4">{t('Tento plán neexistuje, možno bol zmazaný.')}</p>
        <Button onClick={() => navigate('/clients', { replace: true })}>{t('Späť na klientov')}</Button>
      </main>
    )
  if (!loaded || (clientId && client === undefined)) return <p className="pt-4 text-muted">{t('Načítavam…')}</p>
  if (!clientId || !client)
    return (
      <main className="pt-4">
        <p className="mb-4">{t('Chýba klient, pre ktorého plán vytváraš.')}</p>
        <Button onClick={() => navigate('/clients', { replace: true })}>{t('Späť na klientov')}</Button>
      </main>
    )

  const startDay = start ? dayOfText(start) : null

  return (
    <main className="pt-4">
      <header className="sticky top-[var(--safe-top)] z-10 -mx-4 mb-4 flex items-center gap-1 bg-bg px-4 py-2">
        <Button variant="ghost" size="icon" aria-label={t('Späť')} onClick={back}>
          <ChevronLeft className="size-6" aria-hidden />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">{id ? t('Plán') : t('Nový plán')}</h1>
          <p className="truncate text-sm text-muted">{client.is_self ? t('Tvoj tréning') : client.name}</p>
        </div>
        <Button onClick={() => void save()} loading={busy}>{t('Uložiť')}</Button>
      </header>

      <div className="flex flex-col gap-3">
        <Field
          label={t('Názov plánu')}
          value={name}
          maxLength={60}
          autoComplete="off"
          error={errors.name}
          onChange={(e) => {
            setName(e.target.value)
            touch()
          }}
        />

        <div>
          <p id="weeks-label" className="mb-1 text-sm font-medium">{t('Dĺžka plánu')}</p>
          <div className="flex items-center gap-3" role="group" aria-labelledby="weeks-label">
            <Button variant="secondary" size="icon" aria-label={t('O týždeň menej')} disabled={weeks <= 1} onClick={() => (setWeeks(weeks - 1), touch())}>
              <Minus className="size-5" aria-hidden />
            </Button>
            <span className="tnum min-w-24 text-center text-lg font-semibold" aria-live="polite">
              {weeks} {plural(weeks, 'týždeň', 'týždne', 'týždňov')}
            </span>
            <Button variant="secondary" size="icon" aria-label={t('O týždeň viac')} disabled={weeks >= MAX_WEEKS} onClick={() => (setWeeks(weeks + 1), touch())}>
              <Plus className="size-5" aria-hidden />
            </Button>
          </div>
          {hidden > 0 && <p className="mt-1 text-sm text-muted">{t('{hidden} {plural} za koncom plánu sa neuloží.', { hidden, plural: plural(hidden, 'tréning', 'tréningy', 'tréningov') })}</p>}
        </div>

        <Field
          label={t('Začiatok plánu')}
          type="date"
          value={start}
          error={errors.start}
          helper={t('Prvý týždeň začína v pondelok toho týždňa. Bez dátumu je plán len rozpísaný a nezobrazuje sa v dnešnom tréningu.')}
          onChange={(e) => {
            setStart(e.target.value)
            touch()
          }}
        />
        <TextArea
          label={t('Poznámka')}
          value={notes}
          rows={2}
          maxLength={400}
          onChange={(e) => {
            setNotes(e.target.value)
            touch()
          }}
        />
      </div>

      <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-muted">{t('Týždne')}</h2>
      {routines.length === 0 && (
        <p className="mb-3 rounded-lg bg-surface px-4 py-3 text-sm text-muted">{t('{p0} Vytvor ju v časti Rutiny (v hornej lište prepni na tohto klienta) alebo skopíruj existujúcu.', { p0: client.is_self ? t('Zatiaľ nemáš žiadnu rutinu.') : t('{name} zatiaľ nemá žiadnu rutinu.', { name: client.name }) })}</p>
      )}
      <ol className="flex flex-col gap-3">
        {Array.from({ length: weeks }, (_, w) => w + 1).map((week) => {
          const first = startDay == null ? null : dayOfItem({ start_date: start }, { week, weekday: 1 })
          return (
            <li key={week} className="rounded-lg bg-surface px-4 py-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-baseline gap-2">
                  <h3 className="font-semibold">{t('Týždeň {week}', { week })}</h3>
                  {first != null && <span className="text-sm text-muted">{fmtDayMonth(first)} – {fmtDayMonth(first + 6)}</span>}
                </div>
                {week < weeks && (
                  <Button variant="ghost" className="min-h-9 px-2 text-sm" onClick={() => copyWeek(week)} aria-label={t('Skopírovať týždeň ') + week + t(' do týždňa ') + (week + 1)}>
                    <Copy className="size-4" aria-hidden />{' '}{t('Do ďalšieho')}</Button>
                )}
              </div>
              <ul>
                {weekdayShort().map((label, d) => {
                  const weekday = d + 1
                  const list = here(week, weekday)
                  return (
                    <li key={weekday}>
                      <button
                        type="button"
                        onClick={() => setCell({ week, weekday })}
                        aria-label={weekdayLong()[d] + t(', týždeň ') + week + (list.length ? ': ' + list.map((i) => routineName.get(i.routine_id) ?? '?').join(', ') : t(': voľno')) + t('. Upraviť.')}
                        className="flex min-h-11 w-full items-center gap-3 border-t border-border py-1 text-left"
                      >
                        <span className="w-7 shrink-0 text-sm font-semibold text-muted" aria-hidden>{label}</span>
                        <span className="flex min-w-0 flex-1 flex-wrap gap-1" aria-hidden>
                          {list.length === 0 ? (
                            <span className="text-sm text-muted">{t('voľno')}</span>
                          ) : (
                            list.map((i) => (
                              <span key={i.routine_id} className="max-w-full truncate rounded-sm bg-accent-soft px-2 py-0.5 text-sm font-medium text-accent-text">
                                {routineName.get(i.routine_id) ?? '?'}
                              </span>
                            ))
                          )}
                        </span>
                        <Plus className="size-4 shrink-0 text-muted" aria-hidden />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </li>
          )
        })}
      </ol>

      {errors.save && (
        <p role="alert" className="mt-3 text-sm text-danger-text">
          {errors.save}
        </p>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm text-muted">
          {message}
        </p>
      )}

      {id && (
        <div className="mt-8 flex flex-col items-start gap-1">
          <Button variant="secondary" onClick={() => (dirty ? setMessage(t('Najprv ulož zmeny plánu.')) : setSheet('copy'))}>
            <Copy className="size-4" aria-hidden />{' '}{t('Kopírovať klientom…')}</Button>
          <Button variant="ghost" className="text-danger-text" onClick={() => setSheet('delete')}>
            <Trash2 className="size-4" aria-hidden />{' '}{t('Zmazať plán')}</Button>
        </div>
      )}

      <BottomSheet
        open={cell != null}
        onClose={() => setCell(null)}
        title={cell ? weekdayLong()[cell.weekday - 1] + t(' · týždeň ') + cell.week : ''}
      >
        {cell && (
          <div className="flex flex-col gap-2">
            {routines.length === 0 ? (
              <p className="text-muted">{t('Najprv vytvor rutinu pre tohto klienta.')}</p>
            ) : (
              <fieldset>
                <legend className="mb-1 text-sm text-muted">{t('Čo sa trénuje v tento deň')}</legend>
                {routines.map(({ routine, exerciseCount }) => (
                  <label key={routine.id} className="flex min-h-12 items-center gap-3">
                    <input
                      type="checkbox"
                      className="size-5 accent-[var(--accent)]"
                      checked={items.some((i) => i.week === cell.week && i.weekday === cell.weekday && i.routine_id === routine.id)}
                      onChange={() => toggle(cell.week, cell.weekday, routine.id)}
                    />
                    <span className="min-w-0 flex-1 truncate">{routine.name}</span>
                    <span className="text-sm text-muted">{exerciseCount} {plural(exerciseCount, 'cvik', 'cviky', 'cvikov')}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <Button size="lg" onClick={() => setCell(null)}>{t('Hotovo')}</Button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={sheet === 'leave'} onClose={() => setSheet(null)} title={t('Zahodiť zmeny?')}>
        <p className="mb-4 text-muted">{t('Plán nie je uložený. Ak odídeš, zmeny sa stratia.')}</p>
        <div className="flex flex-col gap-2">
          <Button variant="danger" size="lg" onClick={leave}>{t('Zahodiť zmeny')}</Button>
          <Button variant="secondary" size="lg" onClick={() => setSheet(null)}>{t('Pokračovať v úprave')}</Button>
        </div>
      </BottomSheet>

      <BottomSheet open={sheet === 'delete'} onClose={() => setSheet(null)} title={t('Zmazať plán?')}>
        <p className="mb-4 text-muted">{t('Zmizne rozpis plánu. Rutiny aj odtrénované tréningy zostanú.')}</p>
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            size="lg"
            onClick={async () => {
              if (id) await deletePlan(id)
              leave()
            }}
          >{t('Zmazať plán')}</Button>
          <Button variant="secondary" size="lg" onClick={() => setSheet(null)}>{t('Zrušiť')}</Button>
        </div>
      </BottomSheet>

      <BottomSheet open={sheet === 'copy'} onClose={() => setSheet(null)} title={t('Kopírovať plán klientom')}>
        {sheet === 'copy' && id && <CopyPlanForm planId={id} fromClient={clientId} onDone={() => setSheet(null)} />}
      </BottomSheet>
    </main>
  )
}

/** Each picked client gets their own plan and their own copies of its routines. */
function CopyPlanForm({ planId, fromClient, onDone }: { planId: string; fromClient: string; onDone: () => void }) {
  const clients = useLiveQuery(async () => (await listClients()).filter((c) => c.id !== fromClient), [fromClient])
  const [picked, setPicked] = useState<string[]>([])
  const [start, setStart] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [done, setDone] = useState<string[] | null>(null)
  if (clients === undefined) return <p className="text-muted">{t('Načítavam…')}</p>
  if (done)
    return (
      <div className="flex flex-col gap-3">
        <p role="status">{t('Hotovo. Plán je skopírovaný: {p0}. Každý má vlastný plán aj vlastné kópie rutín.', { p0: done.join(', ') })}</p>
        <Button size="lg" onClick={onDone}>{t('Zavrieť')}</Button>
      </div>
    )
  if (clients.length === 0) return <p className="text-muted">{t('Nemáš žiadneho ďalšieho klienta. Najprv ho pridaj v časti Klienti.')}</p>
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{t('Klient dostane vlastný plán a kópie rutín, ktoré plán používa. Neskoršia úprava jednej kópie nezmení ostatné.')}</p>
      <fieldset>
        <legend className="sr-only">{t('Komu kopírovať')}</legend>
        {clients.map((c) => (
          <label key={c.id} className="flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-[var(--accent)]"
              checked={picked.includes(c.id)}
              onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))}
            />
            <span className="min-w-0 truncate">{c.is_self ? clientName(c) + t(' (tvoj tréning)') : c.name}</span>
          </label>
        ))}
      </fieldset>
      <Field label={t('Začiatok plánu (nepovinné)')} type="date" value={start} onChange={(e) => setStart(e.target.value)} helper={t('Bez dátumu ho klient dostane nenaplánovaný.')} />
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
      <Button
        size="lg"
        disabled={picked.length === 0}
        loading={busy}
        onClick={async () => {
          setBusy(true)
          setError(undefined)
          try {
            await copyPlanToClients(planId, picked, start || null)
            setDone(clients.filter((c) => picked.includes(c.id)).map((c) => c.name))
          } catch {
            setError(t('Kopírovanie sa nepodarilo a nič sa nezmenilo. Skús to znova.'))
          } finally {
            setBusy(false)
          }
        }}
      >{t('Kopírovať ({length})', { length: picked.length })}</Button>
    </div>
  )
}
