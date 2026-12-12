import { useLiveQuery } from 'dexie-react-hooks'
import { FileUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { listClients } from '../data/clients'
import { applyImport, ImportError, parseWorkoutCsv, planImport } from '../data/workoutImport'
import type { ImportPlan, ImportResult, ParsedWorkout } from '../data/workoutImport'
import { plural } from '../lib/format'
import { Button } from './Button'
import { Field, SelectField } from './Inputs'
import { useIsCoach } from '../lib/role'
import { lazyDate, t } from '../i18n'
import { clientName } from '../i18n/clientName'

const NEW = '__new__'
const day = lazyDate({ day: 'numeric', month: 'numeric', year: 'numeric' })

/** A client name from a file called like the client, but not from "workouts (1).csv". */
function nameFromFile(file: string): string {
  const base = file.replace(/\.[^.]+$/, '').replace(/\s*\(\d+\)$/, '').replace(/[_-]+/g, ' ').trim()
  return /^(workouts?|export|hevy|treningy|tréningy)\b/i.test(base) ? '' : base
}

/** S13 part: bring finished workouts of one client in from an exported CSV. */
export function WorkoutImportSection() {
  const coach = useIsCoach()
  const clients = useLiveQuery(() => listClients(), [])
  // an account without clients imports into its own training, with no questions asked
  const selfId = clients?.find((c) => c.is_self)?.id
  const startId = !coach && selfId ? selfId : NEW
  const picker = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [parsed, setParsed] = useState<ParsedWorkout[] | null>(null)
  const [clientIdState, setClientId] = useState(NEW)
  const clientId = !coach && selfId ? selfId : clientIdState
  const [newName, setNewName] = useState('')
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [makeRoutines, setMakeRoutines] = useState(true)
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ result: ImportResult; name: string } | null>(null)
  const latch = useRef(false)

  // what would happen, for the chosen client; again whenever the choice changes
  useEffect(() => {
    if (!parsed) return
    let alive = true
    void planImport(parsed, clientId === NEW ? null : clientId).then((p) => alive && setPlan(p))
    return () => {
      alive = false
    }
  }, [parsed, clientId])

  function reset() {
    setParsed(null)
    setPlan(null)
    setFileName('')
    setError(undefined)
    setClientId(startId)
    setNewName('')
  }

  async function onPick(file: File | undefined) {
    if (!file) return
    setDone(null)
    setError(undefined)
    try {
      const rows = parseWorkoutCsv(await file.text())
      setFileName(file.name)
      setNewName(nameFromFile(file.name))
      setClientId(startId)
      setPlan(null)
      setParsed(rows)
    } catch (e) {
      setParsed(null)
      setPlan(null)
      setError(e instanceof ImportError ? e.message : t('Súbor sa nepodarilo načítať.'))
    }
  }

  async function run() {
    if (!parsed || latch.current) return
    const name = clientId === NEW ? newName.trim() : (clients ?? []).find((c) => c.id === clientId)?.name ?? ''
    if (clientId === NEW && !name) {
      setError(t('Napíš meno nového klienta.'))
      return
    }
    latch.current = true
    setBusy(true)
    setError(undefined)
    try {
      const result = await applyImport(parsed, clientId === NEW ? { newClientName: name } : { clientId }, { makeRoutines })
      setDone({ result, name })
      reset()
    } catch (e) {
      setError(e instanceof ImportError ? e.message : t('Import sa nepodaril, nič sa neuložilo.'))
    } finally {
      latch.current = false
      setBusy(false)
    }
  }

  const empty = plan != null && plan.add.length === 0

  return (
    <div className="rounded-lg bg-surface p-3 shadow-card">
      <h3 className="mb-1 text-base font-semibold">{t('Import tréningov z CSV')}</h3>
      <p className="mb-3 text-sm text-muted">{t('Do appky vložíš odcvičené tréningy klienta zo súboru CSV, ktorý exportuje aplikácia Hevy. Jeden súbor patrí jednému klientovi. Nič sa neuloží, kým to nepotvrdíš.')}</p>
      <input
        ref={picker}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        aria-label={t('Vybrať súbor CSV s tréningami')}
        tabIndex={-1}
        onChange={(e) => {
          void onPick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <Button variant="secondary" size="lg" className="w-full" onClick={() => picker.current?.click()}>
        <FileUp className="size-5" aria-hidden />
        {parsed ? t('Vybrať iný súbor') : t('Vybrať súbor CSV')}
      </Button>

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger-text">
          {error}
        </p>
      )}

      {done && (
        <div role="status" className="mt-3 rounded-md bg-accent-soft p-3 text-sm">
          <p className="font-medium">{t('Hotovo: {workouts} {plural} pre klienta {name}.', { workouts: done.result.workouts, plural: plural(done.result.workouts, 'tréning', 'tréningy', 'tréningov'), name: done.name })}</p>
          <p className="text-muted">{t('{sets} sérií, {newExercises} nových cvikov{routines}.', { sets: done.result.sets, newExercises: done.result.newExercises, routines: done.result.routines > 0 ? ', ' + done.result.routines + ' ' + plural(done.result.routines, 'rutina', 'rutiny', 'rutín') : '' })}</p>
          {coach && <Link to={'/clients/' + done.result.clientId} className="mt-1 inline-block font-medium text-accent-text underline">{t('Otvoriť klienta')}</Link>}
        </div>
      )}

      {parsed && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-sm text-muted">
            {t('Súbor')} <span className="break-all font-medium text-text">{fileName}</span>: {parsed.length} {plural(parsed.length, 'tréning', 'tréningy', 'tréningov')}.
          </p>
          {coach && <SelectField
            label={t('Komu patria tieto tréningy')}
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            options={[{ value: NEW, label: t('Nový klient…') }, ...(clients ?? []).map((c) => ({ value: c.id, label: c.is_self ? clientName(c) + t(' (tvoj tréning)') : c.name }))]}
          />}
          {coach && clientId === NEW && <Field label={t('Meno nového klienta')} value={newName} maxLength={80} autoComplete="off" onChange={(e) => setNewName(e.target.value)} />}

          {plan && (
            <div className="rounded-md bg-surface-2 p-3 text-sm">
              {empty ? (
                <p>{t('Všetky tréningy z tohto súboru už tento klient má. Nič sa nepridá.')}</p>
              ) : (
                <>
                  <p className="font-medium">{t('Pridá sa {length} {plural} ({sets} sérií){range}.', { length: plan.add.length, plural: plural(plan.add.length, 'tréning', 'tréningy', 'tréningov'), sets: plan.sets, range: plan.from != null && plan.to != null ? t(', od {from} do {to}', { from: day.format(plan.from), to: day.format(plan.to) }) : '' })}</p>
                  <p className="text-muted">{plan.titles.slice(0, 6).map((t) => t.title + ' ×' + t.count).join(', ')}{plan.titles.length > 6 ? ', …' : ''}</p>
                  <p className="mt-1">{t('Cviky: {matchedExercises} už v appke je, {length} {plural} ako vlastné. Ich svalovú skupinu som odhadol z názvu, dá sa zmeniť v zozname cvikov.', { matchedExercises: plan.matchedExercises, length: plan.newExercises.length, plural: plural(plan.newExercises.length, 'sa pridá', 'sa pridajú', 'sa pridá') })}</p>
                  {plan.already > 0 && (
                    <p className="text-muted">{t('{already} {plural} už v appke je, preskočí sa.', { already: plan.already, plural: plural(plan.already, 'tréning', 'tréningy', 'tréningov') })}</p>
                  )}
                </>
              )}
            </div>
          )}

          <label className="flex items-start gap-3 text-base">
            <input type="checkbox" className="mt-1 size-5" checked={makeRoutines} onChange={(e) => setMakeRoutines(e.target.checked)} />
            <span>{t('Vytvoriť rutiny z posledných tréningov')}{' '}<span className="block text-sm text-muted">{t('Pre každý názov tréningu (napríklad Fullbody A) jedna rutina z jeho najnovšieho záznamu. Rutina s rovnakým názvom sa nepridá znova.')}</span>
            </span>
          </label>
          <p className="text-sm text-muted">{t('Importované tréningy sa neodpočítajú z kreditu klienta.')}</p>

          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" disabled={busy} onClick={reset}>{t('Zrušiť')}</Button>
            <Button className="flex-1" loading={busy} disabled={!plan || empty} onClick={() => void run()}>{t('Importovať')}</Button>
          </div>
        </div>
      )}
    </div>
  )
}
