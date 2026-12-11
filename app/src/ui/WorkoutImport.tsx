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

const NEW = '__new__'
const day = new Intl.DateTimeFormat('sk-SK', { day: 'numeric', month: 'numeric', year: 'numeric' })

/** A client name from a file called like the client, but not from "workouts (1).csv". */
function nameFromFile(file: string): string {
  const base = file.replace(/\.[^.]+$/, '').replace(/\s*\(\d+\)$/, '').replace(/[_-]+/g, ' ').trim()
  return /^(workouts?|export|hevy|treningy|tréningy)\b/i.test(base) ? '' : base
}

/** S13 part: bring finished workouts of one client in from an exported CSV. */
export function WorkoutImportSection() {
  const clients = useLiveQuery(() => listClients(), [])
  const picker = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [parsed, setParsed] = useState<ParsedWorkout[] | null>(null)
  const [clientId, setClientId] = useState(NEW)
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
    setClientId(NEW)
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
      setClientId(NEW)
      setPlan(null)
      setParsed(rows)
    } catch (e) {
      setParsed(null)
      setPlan(null)
      setError(e instanceof ImportError ? e.message : 'Súbor sa nepodarilo načítať.')
    }
  }

  async function run() {
    if (!parsed || latch.current) return
    const name = clientId === NEW ? newName.trim() : (clients ?? []).find((c) => c.id === clientId)?.name ?? ''
    if (clientId === NEW && !name) {
      setError('Napíš meno nového klienta.')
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
      setError(e instanceof ImportError ? e.message : 'Import sa nepodaril, nič sa neuložilo.')
    } finally {
      latch.current = false
      setBusy(false)
    }
  }

  const empty = plan != null && plan.add.length === 0

  return (
    <div className="rounded-lg bg-surface p-3 shadow-card">
      <h3 className="mb-1 text-base font-semibold">Import tréningov z CSV</h3>
      <p className="mb-3 text-sm text-muted">
        Do appky vložíš odcvičené tréningy klienta zo súboru CSV, ktorý exportuje aplikácia Hevy. Jeden súbor patrí jednému klientovi. Nič sa neuloží, kým to nepotvrdíš.
      </p>
      <input
        ref={picker}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        aria-label="Vybrať súbor CSV s tréningami"
        tabIndex={-1}
        onChange={(e) => {
          void onPick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <Button variant="secondary" size="lg" className="w-full" onClick={() => picker.current?.click()}>
        <FileUp className="size-5" aria-hidden />
        {parsed ? 'Vybrať iný súbor' : 'Vybrať súbor CSV'}
      </Button>

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      {done && (
        <div role="status" className="mt-3 rounded-md bg-accent-soft p-3 text-sm">
          <p className="font-medium">
            Hotovo: {done.result.workouts} {plural(done.result.workouts, 'tréning', 'tréningy', 'tréningov')} pre klienta {done.name}.
          </p>
          <p className="text-muted">
            {done.result.sets} sérií, {done.result.newExercises} nových cvikov
            {done.result.routines > 0 ? ', ' + done.result.routines + ' ' + plural(done.result.routines, 'rutina', 'rutiny', 'rutín') : ''}.
          </p>
          <Link to={'/clients/' + done.result.clientId} className="mt-1 inline-block font-medium text-accent underline">
            Otvoriť klienta
          </Link>
        </div>
      )}

      {parsed && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-sm text-muted">
            Súbor <span className="break-all font-medium text-text">{fileName}</span>: {parsed.length} {plural(parsed.length, 'tréning', 'tréningy', 'tréningov')}.
          </p>
          <SelectField
            label="Komu patria tieto tréningy"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            options={[{ value: NEW, label: 'Nový klient…' }, ...(clients ?? []).map((c) => ({ value: c.id, label: c.is_self ? c.name + ' (tvoj tréning)' : c.name }))]}
          />
          {clientId === NEW && <Field label="Meno nového klienta" value={newName} maxLength={80} autoComplete="off" onChange={(e) => setNewName(e.target.value)} />}

          {plan && (
            <div className="rounded-md bg-surface-2 p-3 text-sm">
              {empty ? (
                <p>Všetky tréningy z tohto súboru už tento klient má. Nič sa nepridá.</p>
              ) : (
                <>
                  <p className="font-medium">
                    Pridá sa {plan.add.length} {plural(plan.add.length, 'tréning', 'tréningy', 'tréningov')} ({plan.sets} sérií)
                    {plan.from != null && plan.to != null ? ', od ' + day.format(plan.from) + ' do ' + day.format(plan.to) : ''}.
                  </p>
                  <p className="text-muted">{plan.titles.slice(0, 6).map((t) => t.title + ' ×' + t.count).join(', ')}{plan.titles.length > 6 ? ', …' : ''}</p>
                  <p className="mt-1">
                    Cviky: {plan.matchedExercises} už v appke je, {plan.newExercises.length} {plural(plan.newExercises.length, 'sa pridá', 'sa pridajú', 'sa pridá')} ako vlastné. Ich svalovú skupinu som odhadol z názvu, dá sa zmeniť v zozname cvikov.
                  </p>
                  {plan.already > 0 && (
                    <p className="text-muted">
                      {plan.already} {plural(plan.already, 'tréning', 'tréningy', 'tréningov')} už v appke je, preskočí sa.
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          <label className="flex items-start gap-3 text-base">
            <input type="checkbox" className="mt-1 size-5" checked={makeRoutines} onChange={(e) => setMakeRoutines(e.target.checked)} />
            <span>
              Vytvoriť rutiny z posledných tréningov
              <span className="block text-sm text-muted">Pre každý názov tréningu (napríklad Fullbody A) jedna rutina z jeho najnovšieho záznamu. Rutina s rovnakým názvom sa nepridá znova.</span>
            </span>
          </label>
          <p className="text-sm text-muted">Importované tréningy sa neodpočítajú z kreditu klienta.</p>

          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" disabled={busy} onClick={reset}>
              Zrušiť
            </Button>
            <Button className="flex-1" loading={busy} disabled={!plan || empty} onClick={() => void run()}>
              Importovať
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
