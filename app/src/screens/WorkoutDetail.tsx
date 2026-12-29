import { useLiveQuery } from 'dexie-react-hooks'
import { fly, flightFound, flightStyle } from '../lib/flight'
import { baseName } from '../data/starterNames'
import { ChevronLeft, ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { parseMoney } from '../data/clients'
import { fromDisplay, toDisplay } from '../data/core'
import type { Unit } from '../data/core'
import type { WorkoutSet } from '../data/types'
import { fieldsOf } from '../data/exercises'
import type { Fields } from '../data/exercises'
import { routineFromWorkout } from '../data/routines'
import { addPastExercise, addPastSet, deleteWorkout, getWorkoutDetail, removePastSet, updatePastSet, updateWorkout, WorkoutError } from '../data/workouts'
import type { CompleteResult, WorkoutDetail as Detail } from '../data/workouts'
import { db } from '../data/db'
import { useUnit, useWorkoutNumbers } from '../hooks'
import { useDay } from '../lib/day'
import { useIsCoach } from '../lib/role'
import { pastLabel } from '../lib/when'
import { clientName } from '../i18n/clientName'
import { fmtDuration, fmtMoney, fmtNo, fmtSet, fmtSetTime, fmtTime, fmtVolume, moneyToInput, parseSetTime, plural, toDateInput } from '../lib/format'
import { ExerciseNote } from '../ui/ExerciseNote'
import { Button } from '../ui/Button'
import { BottomSheet } from '../ui/Chrome'
import { Field, sanitize, TextArea } from '../ui/Inputs'
import { decimalMark, t } from '../i18n'
import { MuscleMap } from '../ui/BodyMap'
import { AsideBlock, Facts, Page } from '../ui/Page'
import { exName } from '../i18n/exercises'
import { MuscleIcon } from '../ui/MuscleIcon'

type Sheet = 'edit' | 'delete' | { set: string } | { editSet: string } | { addTo: string } | { newEx: string } | null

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
    if (!date || !time || !Number.isFinite(started)) return setError(t('Zadaj dátum a čas začiatku.'))
    if (!Number.isInteger(mins) || mins < 1 || mins > 24 * 60) return setError(t('Trvanie zadaj v minútach, od 1 do 1 440.'))
    if (cents == null) return setError(t('Cenu zadaj ako číslo, napríklad 25 alebo 22,50.'))
    setBusy(true)
    try {
      await updateWorkout(w.id, { title, notes, started_at: started, duration_ms: mins * 60_000, price_cents: cents })
      onDone()
    } catch (e) {
      setBusy(false)
      setError(
        e instanceof WorkoutError && e.code === 'in_future' ? t('Tréning nemôže začať v budúcnosti.') : t('Zmeny sa nepodarilo uložiť. Skús to znova.'),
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
      <Field label={t('Názov')} value={title} maxLength={60} autoComplete="off" onChange={(e) => setTitle(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <Field label={t('Dátum')} type="date" value={date} max={toDateInput(Date.now())} onChange={(e) => setDate(e.target.value)} />
        <Field label={t('Začiatok')} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </div>
      <Field label={t('Trvanie (minúty)')} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(sanitize(e.target.value, 'numeric').slice(0, 4))} />
      {!isSelf && (
        <Field
          label={t('Cena tréningu (€)')}
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(sanitize(e.target.value, 'decimal'))}
          helper={t('Táto suma sa odpočítala z kreditu klienta. 0 znamená tréning zadarmo.')}
        />
      )}
      <TextArea label={t('Poznámka')} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" loading={busy}>{t('Uložiť zmeny')}</Button>
    </form>
  )
}

/** The numbers of one set of a finished workout: only the fields this exercise records. */
function SetEditForm({ set, f, unit, onDone, onRemove, onSave }: { set: Pick<WorkoutSet, 'weight_kg' | 'reps' | 'duration_s'>; f: Fields; unit: Unit; onDone: () => void; onRemove?: () => void; onSave: (v: { weight_kg: number | null; reps: number | null; duration_s: number | null }) => Promise<CompleteResult> }) {
  const [weight, setWeight] = useState(toDisplay(set.weight_kg, unit))
  const [reps, setReps] = useState(set.reps == null ? '' : String(set.reps))
  const [time, setTime] = useState(set.duration_s == null ? '' : fmtSetTime(set.duration_s))
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)

  async function submit() {
    const w = weight.trim() ? fromDisplay(weight, unit) : null
    if (weight.trim() && w == null) return setError(t('Váha nie je číslo.'))
    const n = reps.trim() ? Number.parseInt(reps, 10) : null
    const d = time.trim() ? parseSetTime(time) : null
    if (time.trim() && d == null) return setError(t('Čas zadaj ako 90 alebo 1:30.'))
    setBusy(true)
    try {
      const r = await onSave({ weight_kg: w, reps: n, duration_s: d })
      if (r.ok) return onDone()
      setBusy(false)
      setError(
        r.reason === 'weight_missing' ? t('Doplň váhu, aby sa séria započítala.') : r.reason === 'duration_missing' ? t('Doplň čas, aby sa séria započítala.') : t('Doplň počet opakovaní, aby sa séria započítala.'),
      )
    } catch {
      setBusy(false)
      setError(t('Zmeny sa nepodarilo uložiť. Skús to znova.'))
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
      {f.weight && <Field label={t('Váha') + ' (' + unit + ')'} inputMode="decimal" value={weight} onChange={(e) => setWeight(sanitize(e.target.value, 'decimal'))} />}
      {f.reps && <Field label={t('Opakovania')} inputMode="numeric" value={reps} onChange={(e) => setReps(sanitize(e.target.value, 'numeric').slice(0, 4))} />}
      {f.duration && <Field label={t('Čas')} inputMode="numeric" placeholder="1:30" value={time} onChange={(e) => setTime(sanitize(e.target.value, 'time'))} />}
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" loading={busy}>{t('Uložiť zmeny')}</Button>
      {onRemove && <Button type="button" variant="ghost" className="!text-danger-text" onClick={onRemove}>{t('Odstrániť sériu')}</Button>}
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
  const client = useLiveQuery(async () => {
    const w = await db.workouts.get(id)
    return w && db.clients.get(w.client_id)
  }, [id])
  const isSelf = client?.is_self ?? true
  const coach = useIsCoach() // someone who trains alone knows whose workout it is
  const today = useDay()
  // The routine this workout already is: the one it was started from, or one of the same client with the same name
  const existingRoutine = useLiveQuery(
    () =>
      db.transaction('r', db.workouts, db.routines, async () => {
        const w = await db.workouts.get(id)
        if (!w) return null
        const started = w.routine_id ? await db.routines.get(w.routine_id) : undefined
        if (started) return { id: started.id, name: started.name }
        const title = w.title.trim().toLowerCase()
        if (!title) return null
        const same = (await db.routines.where('client_id').equals(w.client_id).toArray()).find((r) => r.name.trim().toLowerCase() === title)
        return same ? { id: same.id, name: same.name } : null
      }),
    [id],
  )
  const no = useWorkoutNumbers().get(id ?? '')
  const [sheet, setSheet] = useState<Sheet>(null)
  // coming back from the picker with a new exercise: ask for its first set at once
  const [params, setParams] = useSearchParams()
  const newEx = params.get('newex')
  useEffect(() => {
    if (!newEx) return
    setSheet({ newEx })
    setParams({}, { replace: true })
  }, [newEx, setParams])
  const newExId = typeof sheet === 'object' && sheet && 'newEx' in sheet ? sheet.newEx : null
  const newExercise = useLiveQuery(() => (newExId ? db.exercises.get(newExId) : undefined), [newExId])
  const [msg, setMsg] = useState<string | null>(null)
  const close = () => setSheet(null)

  if (d === undefined) return <p className="pt-4 text-muted">{t('Načítavam…')}</p>
  if (d === null)
    return (
      <main className="pt-4">
        <p className="mb-4">{t('Tento tréning sa nenašiel, možno bol zmazaný.')}</p>
        <Button onClick={() => navigate('/history', { replace: true })}>{t('Späť na históriu')}</Button>
      </main>
    )

  const w = d.workout
  const setToRemove = typeof sheet === 'object' && sheet && 'set' in sheet ? sheet.set : null
  const addId = typeof sheet === 'object' && sheet && 'addTo' in sheet ? sheet.addTo : null
  const adding = addId ? d.exercises.find((x) => x.we.id === addId) : undefined
  const editId = typeof sheet === 'object' && sheet && 'editSet' in sheet ? sheet.editSet : null
  const editing = editId ? d.exercises.flatMap((x) => x.sets.map((s) => ({ s, f: fieldsOf(x.exercise.type) }))).find((x) => x.s.id === editId) : undefined

  async function asRoutine() {
    try {
      await routineFromWorkout(w.id)
      navigate('/training')
    } catch {
      setMsg(t('Rutinu sa nepodarilo vytvoriť.'))
    }
  }

  const load: Record<string, number> = {}
  for (const x of d.exercises) load[x.exercise.muscle_primary] = (load[x.exercise.muscle_primary] ?? 0) + x.sets.filter((y) => y.set_type !== 'warm_up').length

  return (
    <Page
      className="pt-4"
      aside={
        <>
          <AsideBlock title={t('Tréning v číslach')}>
            <Facts
              items={[
                { label: t('Trvanie'), value: fmtDuration((w.ended_at ?? w.started_at) - w.started_at) },
                { label: t('Cviky'), value: d.exercises.length },
                { label: t('Série'), value: d.setCount },
                ...(d.volumeKg > 0 ? [{ label: t('Objem'), value: fmtVolume(d.volumeKg, unit) }] : []),
              ]}
            />
          </AsideBlock>
          <AsideBlock title={t('Zaťažené svaly')}>
            <MuscleMap muscles={load} empty={t('Tréning nemá žiadny cvik.')} top={8} stacked />
          </AsideBlock>
        </>
      }
    >
      <header className="mb-3 flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label={t('Späť na históriu')} onClick={() => fly(() => navigate('/history'), () => flightFound(w.id, 'h3'))}>
          <ChevronLeft className="size-6" aria-hidden />
        </Button>
        <h1 className="min-w-0 flex-1 break-words page-title" data-flight={w.id} style={flightStyle(w.id, 'title')}>{w.title || t('Tréning')}</h1>
        <Button variant="secondary" size="icon" aria-label={t('Upraviť tréning')} onClick={() => setSheet('edit')}>
          <Pencil className="size-5" aria-hidden />
        </Button>
      </header>

      {coach && client && (
        <p className="-mt-2 mb-1 font-semibold [overflow-wrap:anywhere]">
          {isSelf ? clientName(client) : <Link to={'/clients/' + client.id} className="inline-flex min-h-11 items-center">{clientName(client)}</Link>}
        </p>
      )}
      <p className="tnum text-sm text-muted" style={flightStyle(w.id, 'when')}>
        {no != null && fmtNo(no) + ' · '}{pastLabel(w.started_at, today)} · {fmtTime(w.started_at)} · {fmtDuration((w.ended_at ?? w.started_at) - w.started_at)}
      </p>
      <p className="tnum mt-1 text-sm">
        {d.exercises.length} {plural(d.exercises.length, 'cvik', 'cviky', 'cvikov')} · {d.setCount} {plural(d.setCount, 'séria', 'série', 'sérií')}
        {d.volumeKg > 0 && ' · ' + fmtVolume(d.volumeKg, unit)}
        {!isSelf && w.price_cents > 0 && ' · ' + fmtMoney(w.price_cents)}
      </p>
      {w.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted">{w.notes}</p>}

      <section aria-label={t('Cviky')} className="mt-4 grid grid-cols-1 lg:grid-cols-2 lg:gap-x-10">
        {d.exercises.map(({ we, exercise, sets }) => {
          const f = fieldsOf(exercise.type)
          let worked = 0
          return (
            <article key={we.id} className="border-t border-border py-3 first:border-t-0 lg:[&:nth-child(2)]:border-t-0">
              <div className="flex items-center gap-3">
                <MuscleIcon muscle={exercise.muscle_primary} name={baseName(exercise)} className="size-10" />
                <h2 className="min-w-0 break-words text-lg font-semibold leading-6">{exName(exercise.name)}</h2>
              </div>
              {we.notes && <ExerciseNote text={we.notes} className="mt-2" />}
              <ul className="mt-2 flex flex-col">
                {sets.map((s) => {
                  if (s.set_type !== 'warm_up') worked++
                  const tag = s.set_type === 'warm_up' ? t('Z') : String(worked)
                  const extra = [s.set_type === 'drop' ? t('klesajúca') : s.set_type === 'failure' ? t('do zlyhania') : '', s.rpe != null ? 'RPE ' + String(s.rpe).replace('.', decimalMark()) : '']
                    .filter(Boolean)
                    .join(' · ')
                  return (
                    <li key={s.id} className="flex min-h-11 items-center gap-3 border-t border-border first:border-t-0">
                      <span className="tnum w-6 text-center text-sm font-semibold text-muted">{tag}</span>
                      <button
                        type="button"
                        aria-label={t('Upraviť sériu ') + t('{tag} z cviku {exercise}', { tag, exercise: exName(exercise.name) })}
                        onClick={() => setSheet({ editSet: s.id })}
                        className="tnum flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left text-base"
                      >
                        <span className="min-w-0">
                        {f.weight && f.duration
                          ? [s.weight_kg != null ? toDisplay(s.weight_kg, unit) + ' ' + unit : '', s.duration_s != null ? fmtSetTime(s.duration_s) : ''].filter(Boolean).join(' · ') || '–'
                          : (fmtSet(s, unit, f) || '–') + (f.weight && s.weight_kg != null ? ' ' + unit : '')}
                        {extra && <span className="ml-2 text-sm text-muted">{extra}</span>}
                        </span>
                        <Pencil className="size-3.5 shrink-0 text-faint" aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={t('Odstrániť sériu ') + t('{tag} z cviku {exercise}', { tag, exercise: exName(exercise.name) })}
                        onClick={() => setSheet({ set: s.id })}
                        className="flex size-11 items-center justify-center rounded-md text-muted"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </li>
                  )
                })}
              </ul>
              <Button variant="ghost" className="mt-1 w-full !justify-start" onClick={() => setSheet({ addTo: we.id })}>
                <Plus className="size-4" aria-hidden />{' '}{t('Pridať sériu')}</Button>
            </article>
          )
        })}
      </section>

      <Button variant="secondary" size="lg" className="mt-3 w-full lg:w-auto" onClick={() => navigate('/exercises?past=' + w.id)}>
        <Plus className="size-4" aria-hidden />{' '}{t('Pridať cvik')}</Button>

      {msg && (
        <p role="alert" className="mt-3 text-sm text-danger-text">
          {msg}
        </p>
      )}
      <div className="mt-6 flex flex-col gap-2 lg:flex-row">
        {existingRoutine ? (
          <Link to={'/routines/' + existingRoutine.id} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-md border border-border-input px-6 py-2 text-base font-semibold text-text">
            <ClipboardList className="size-4 shrink-0" aria-hidden /> <span className="min-w-0 [overflow-wrap:anywhere]">{t('Rutina: {name}', { name: existingRoutine.name })}</span>
          </Link>
        ) : existingRoutine === undefined ? null : (
          <Button variant="secondary" size="lg" onClick={() => void asRoutine()}>
            <ClipboardList className="size-4" aria-hidden />{' '}{t('Uložiť ako rutinu')}</Button>
        )}
        <Button variant="ghost" size="lg" className="!text-danger-text" onClick={() => setSheet('delete')}>{t('Zmazať tréning')}</Button>
      </div>

      <BottomSheet open={sheet === 'edit'} onClose={close} title={t('Upraviť tréning')}>
        {sheet === 'edit' && <EditForm d={d} isSelf={isSelf} onDone={close} />}
      </BottomSheet>

      <BottomSheet open={editing != null} onClose={close} title={t('Upraviť sériu')}>
        {editing && <SetEditForm key={editing.s.id} set={editing.s} f={editing.f} unit={unit} onDone={close} onSave={(v) => updatePastSet(editing.s.id, v)} onRemove={() => setSheet({ set: editing.s.id })} />}
      </BottomSheet>

      <BottomSheet open={adding != null} onClose={close} title={t('Pridať sériu')}>
        {adding && (
          <SetEditForm
            key={adding.we.id}
            set={adding.sets[adding.sets.length - 1] ?? { weight_kg: null, reps: null, duration_s: null }}
            f={fieldsOf(adding.exercise.type)}
            unit={unit}
            onDone={close}
            onSave={(v) => addPastSet(adding.we.id, v)}
          />
        )}
      </BottomSheet>

      <BottomSheet open={newExercise != null} onClose={close} title={newExercise ? exName(newExercise.name) : ''}>
        {newExercise && (
          <SetEditForm
            key={newExercise.id}
            set={{ weight_kg: null, reps: null, duration_s: null }}
            f={fieldsOf(newExercise.type)}
            unit={unit}
            onDone={close}
            onSave={(v) => addPastExercise(w.id, newExercise.id, v)}
          />
        )}
      </BottomSheet>

      <BottomSheet open={sheet === 'delete'} onClose={close} title={t('Zmazať tréning?')}>
        <p className="mb-4 text-muted">{t('Tréning a všetky jeho série sa nenávratne zmažú.')}
          {!isSelf && w.price_cents > 0 && ' ' + t('Klientovi sa vráti {amount} do kreditu.', { amount: fmtMoney(w.price_cents) })}</p>
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            size="lg"
            onClick={async () => {
              await deleteWorkout(w.id)
              navigate('/history', { replace: true })
            }}
          >{t('Zmazať tréning')}</Button>
          <Button variant="secondary" size="lg" onClick={close}>{t('Zrušiť')}</Button>
        </div>
      </BottomSheet>

      <BottomSheet open={setToRemove != null} onClose={close} title={t('Odstrániť sériu?')}>
        <p className="mb-4 text-muted">
          {d.setCount <= 1 ? t('Toto je posledná séria. Ak ju chceš odstrániť, zmaž celý tréning.') : t('Séria sa zmaže z histórie a z výpočtu rekordov.')}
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
            >{t('Odstrániť sériu')}</Button>
          )}
          <Button variant="secondary" size="lg" onClick={close}>
            {d.setCount <= 1 ? t('Zavrieť') : t('Zrušiť')}
          </Button>
        </div>
      </BottomSheet>
    </Page>
  )
}
