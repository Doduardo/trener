import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ClipboardList, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { parseMoney } from '../data/clients'
import { fieldsOf } from '../data/exercises'
import { routineFromWorkout } from '../data/routines'
import { deleteWorkout, getWorkoutDetail, removePastSet, updateWorkout, WorkoutError } from '../data/workouts'
import type { WorkoutDetail as Detail } from '../data/workouts'
import { db } from '../data/db'
import { useUnit } from '../hooks'
import { fmtDate, fmtDuration, fmtMoney, fmtSet, fmtTime, fmtVolume, moneyToInput, plural, toDateInput } from '../lib/format'
import { Button } from '../ui/Button'
import { BottomSheet } from '../ui/Chrome'
import { Field, sanitize, TextArea } from '../ui/Inputs'

type Sheet = 'edit' | 'delete' | { set: string } | null

const timeInput = (ms: number) => String(new Date(ms).getHours()).padStart(2, '0') + ':' + String(new Date(ms).getMinutes()).padStart(2, '0')

function EditForm({ d, onDone, isSelf }: { d: Detail; onDone: () => void; isSelf: boolean }) {
  const w = d.workout
  const [title, setTitle] = useState(w.title)
  const [notes, setNotes] = useState(w.notes)
  const [date, setDate] = useState(toDateInput(w.started_at))
  const [time, setTime] = useState(timeInput(w.started_at))
  const [minutes, setMinutes] = useState(String(Math.max(1, Math.round(((w.ended_at ?? w.started_at) - w.started_at) / 60_000))))
  const [price, setPrice] = useState(moneyToInput(w.price_cents))
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)

  async function submit() {
    const [y, m, day] = date.split('-').map(Number)
    const [hh, mm] = time.split(':').map(Number)
    const started = new Date(y, m - 1, day, hh, mm).getTime()
    const mins = Number(minutes)
    const cents = /^0*([.,]0{0,2})?$/.test(price.trim()) ? 0 : parseMoney(price)
    if (!date || !time || !Number.isFinite(started)) return setError('Zadaj dátum a čas začiatku.')
    if (!Number.isInteger(mins) || mins < 1 || mins > 24 * 60) return setError('Trvanie zadaj v minútach, od 1 do 1 440.')
    if (cents == null) return setError('Cenu zadaj ako číslo, napríklad 25 alebo 22,50.')
    setBusy(true)
    try {
      await updateWorkout(w.id, { title, notes, started_at: started, duration_ms: mins * 60_000, price_cents: cents })
      onDone()
    } catch (e) {
      setBusy(false)
      setError(
        e instanceof WorkoutError && e.code === 'in_future' ? 'Tréning nemôže začať v budúcnosti.' : 'Zmeny sa nepodarilo uložiť. Skús to znova.',
      )
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <Field label="Názov" value={title} maxLength={60} autoComplete="off" onChange={(e) => setTitle(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Dátum" type="date" value={date} max={toDateInput(Date.now())} onChange={(e) => setDate(e.target.value)} />
        <Field label="Začiatok" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </div>
      <Field label="Trvanie (minúty)" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(sanitize(e.target.value, 'numeric').slice(0, 4))} />
      {!isSelf && (
        <Field
          label="Cena tréningu (€)"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(sanitize(e.target.value, 'decimal'))}
          helper="Táto suma sa odpočítala z kreditu klienta. 0 znamená tréning zadarmo."
        />
      )}
      <TextArea label="Poznámka" value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" loading={busy}>
        Uložiť zmeny
      </Button>
    </form>
  )
}

/** S10: a finished workout. Change its details, remove sets, delete it or turn it into a routine. */
export function WorkoutDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const unit = useUnit()
  // undefined while loading, null when there is no such finished workout
  const d = useLiveQuery(() => getWorkoutDetail(id), [id])
  const isSelf = useLiveQuery(async () => {
    const w = await getWorkoutDetail(id)
    if (!w) return true
    return (await db.clients.get(w.workout.client_id))?.is_self ?? true
  }, [id])
  const [sheet, setSheet] = useState<Sheet>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const close = () => setSheet(null)

  if (d === undefined) return <p className="pt-4 text-muted">Načítavam…</p>
  if (d === null)
    return (
      <main className="pt-4">
        <p className="mb-4">Tento tréning sa nenašiel, možno bol zmazaný.</p>
        <Button onClick={() => navigate('/history', { replace: true })}>Späť na históriu</Button>
      </main>
    )

  const w = d.workout
  const setToRemove = typeof sheet === 'object' && sheet ? sheet.set : null

  async function asRoutine() {
    try {
      await routineFromWorkout(w.id)
      navigate('/training')
    } catch {
      setMsg('Rutinu sa nepodarilo vytvoriť.')
    }
  }

  return (
    <main className="pt-4">
      <header className="mb-3 flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label="Späť na históriu" onClick={() => navigate('/history')}>
          <ChevronLeft className="size-6" aria-hidden />
        </Button>
        <h1 className="min-w-0 flex-1 break-words text-xl font-bold">{w.title || 'Tréning'}</h1>
        <Button variant="secondary" size="icon" aria-label="Upraviť tréning" onClick={() => setSheet('edit')}>
          <Pencil className="size-5" aria-hidden />
        </Button>
      </header>

      <p className="tnum text-sm text-muted">
        {fmtDate(w.started_at)} · {fmtTime(w.started_at)} · {fmtDuration((w.ended_at ?? w.started_at) - w.started_at)}
      </p>
      <p className="tnum mt-1 text-sm">
        {d.exercises.length} {plural(d.exercises.length, 'cvik', 'cviky', 'cvikov')} · {d.setCount} {plural(d.setCount, 'séria', 'série', 'sérií')}
        {d.volumeKg > 0 && ' · ' + fmtVolume(d.volumeKg, unit)}
        {!isSelf && w.price_cents > 0 && ' · ' + fmtMoney(w.price_cents)}
      </p>
      {w.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted">{w.notes}</p>}

      <section aria-label="Cviky" className="mt-4 flex flex-col gap-3">
        {d.exercises.map(({ we, exercise, sets }) => {
          const f = fieldsOf(exercise.type)
          let worked = 0
          return (
            <article key={we.id} className="rounded-lg bg-surface p-3 shadow-card">
              <h2 className="break-words text-base font-semibold">{exercise.name}</h2>
              {we.notes && <p className="whitespace-pre-wrap break-words text-sm text-muted">{we.notes}</p>}
              <ul className="mt-2 flex flex-col">
                {sets.map((s) => {
                  if (s.set_type !== 'warm_up') worked++
                  const tag = s.set_type === 'warm_up' ? 'Z' : String(worked)
                  const extra = [s.set_type === 'drop' ? 'drop' : s.set_type === 'failure' ? 'do zlyhania' : '', s.rpe != null ? 'RPE ' + String(s.rpe).replace('.', ',') : '']
                    .filter(Boolean)
                    .join(' · ')
                  return (
                    <li key={s.id} className="flex min-h-11 items-center gap-3 border-t border-border first:border-t-0">
                      <span className="tnum w-6 text-center text-sm font-semibold text-muted">{tag}</span>
                      <span className="tnum min-w-0 flex-1 text-base">
                        {fmtSet(s, unit, f)}
                        {f.weight && s.weight_kg != null ? ' ' + unit : ''}
                        {extra && <span className="ml-2 text-sm text-muted">{extra}</span>}
                      </span>
                      <button
                        type="button"
                        aria-label={'Odstrániť sériu ' + tag + ' z cviku ' + exercise.name}
                        onClick={() => setSheet({ set: s.id })}
                        className="flex size-11 items-center justify-center rounded-md text-muted"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </article>
          )
        })}
      </section>

      {msg && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {msg}
        </p>
      )}
      <div className="mt-6 flex flex-col gap-2">
        <Button variant="secondary" size="lg" onClick={() => void asRoutine()}>
          <ClipboardList className="size-4" aria-hidden /> Uložiť ako rutinu
        </Button>
        <Button variant="danger" size="lg" onClick={() => setSheet('delete')}>
          Zmazať tréning
        </Button>
      </div>

      <BottomSheet open={sheet === 'edit'} onClose={close} title="Upraviť tréning">
        {sheet === 'edit' && <EditForm d={d} isSelf={isSelf ?? true} onDone={close} />}
      </BottomSheet>

      <BottomSheet open={sheet === 'delete'} onClose={close} title="Zmazať tréning?">
        <p className="mb-4 text-muted">
          Tréning a všetky jeho série sa nenávratne zmažú.
          {!isSelf && w.price_cents > 0 && ' Klientovi sa vráti ' + fmtMoney(w.price_cents) + ' do kreditu.'}
        </p>
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            size="lg"
            onClick={async () => {
              await deleteWorkout(w.id)
              navigate('/history', { replace: true })
            }}
          >
            Zmazať tréning
          </Button>
          <Button variant="secondary" size="lg" onClick={close}>
            Zrušiť
          </Button>
        </div>
      </BottomSheet>

      <BottomSheet open={setToRemove != null} onClose={close} title="Odstrániť sériu?">
        <p className="mb-4 text-muted">
          {d.setCount <= 1 ? 'Toto je posledná séria. Ak ju chceš odstrániť, zmaž celý tréning.' : 'Séria sa zmaže z histórie a z výpočtu rekordov.'}
        </p>
        <div className="flex flex-col gap-2">
          {d.setCount > 1 && (
            <Button
              variant="danger"
              size="lg"
              onClick={async () => {
                if (setToRemove) await removePastSet(setToRemove)
                close()
              }}
            >
              Odstrániť sériu
            </Button>
          )}
          <Button variant="secondary" size="lg" onClick={close}>
            {d.setCount <= 1 ? 'Zavrieť' : 'Zrušiť'}
          </Button>
        </div>
      </BottomSheet>
    </main>
  )
}
