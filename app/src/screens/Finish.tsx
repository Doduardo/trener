import { useLiveQuery } from 'dexie-react-hooks'
import { CountUp } from '../ui/CountUp'
import { MuscleMap } from '../ui/BodyMap'
import { Trophy } from 'lucide-react'
import { useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { db } from '../data/db'
import { markFresh } from '../lib/flight'
import { filledUnticked, finishWorkout, saveWorkoutText, tickFilledSets, volumeOf, WorkoutError } from '../data/workouts'
import { useActiveWorkoutWithHistory, useCredit, useUnit } from '../hooks'
import { fmtDuration, fmtMoney, fmtRecord, fmtSessions, fmtVolume, plural, suggestedTitle } from '../lib/format'
import { fieldsOf } from '../data/exercises'
import { exName } from '../i18n/exercises'
import { Button } from '../ui/Button'
import { Field, TextArea } from '../ui/Inputs'
import { t } from '../i18n'

/** A figure of the workout; it runs up from zero when the screen opens. */
function Stat({ label, value, format }: { label: string; value: number; format: (v: number) => string }) {
  return (
    <div className="rounded-lg bg-surface p-4">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="tnum text-lg font-semibold">
        <CountUp to={value} format={format} run />
      </dd>
    </div>
  )
}

const whole = (v: number) => String(Math.round(v))

/** S08: name the workout and save it. Sets that are not ticked are dropped, and the screen says so. */
export function Finish() {
  const navigate = useNavigate()
  const current = useActiveWorkoutWithHistory()
  // while the button shows its tick the workout is already saved (no longer active): the screen keeps showing it
  const [kept, setKept] = useState<typeof current>(undefined)
  const active = current === null && kept ? kept : current
  const unit = useUnit()
  // what was typed is kept on the workout itself (see saveWorkoutText); until then the name is the routine's, or a time of day
  const [typedTitle, setTypedTitle] = useState<string | null>(null)
  const [typedNotes, setTypedNotes] = useState<string | null>(null)
  const routineName = useLiveQuery(async () => {
    const id = active?.workout.routine_id
    return id ? (await db.routines.get(id))?.name ?? '' : ''
  }, [active?.workout.routine_id], '')
  const [busy, setBusy] = useState(false)
  const [stored, setStored] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [charge, setCharge] = useState(true)
  const credit = useCredit(active?.workout.client_id)
  const saved = useRef(false)

  if (saved.current) return null
  if (active === undefined) return null
  if (active === null) return <Navigate to="/" replace />
  // everything at once: the credit and the records showing up a moment later would push the save button away from a tap
  if (!active.historyLoaded || credit === undefined) return null
  const title = typedTitle ?? (active.workout.title || routineName || suggestedTitle(active.workout.started_at))
  const notes = typedNotes ?? active.workout.notes

  const all = active.exercises.flatMap((e) => e.sets)
  const done = all.filter((s) => s.completed)
  const dropped = all.length - done.length
  // numbers typed in but never ticked: one tap keeps them instead of losing them
  const filled = filledUnticked(active).length
  const exerciseCount = new Set(done.map((s) => s.workout_exercise_id)).size
  const durationMs = Date.now() - active.workout.started_at
  // the sets of this workout that beat everything done before, one per exercise
  const records = active.exercises.flatMap((ae) => {
    const set = ae.sets.find((s) => s.id === ae.prSetId)
    if (!set) return []
    const f = fieldsOf(ae.exercise.type)
    return [{ id: set.id, name: exName(ae.exercise.name), value: fmtRecord(set, unit, f) }]
  })

  // the muscles this workout worked: ticked sets per main group, warm-ups left out
  const muscles: Record<string, number> = {}
  for (const ae of active.exercises) {
    const n = ae.sets.filter((s) => s.completed && s.set_type !== 'warm_up').length
    if (n > 0) muscles[ae.exercise.muscle_primary] = (muscles[ae.exercise.muscle_primary] ?? 0) + n
  }

  async function save() {
    if (!active || busy) return
    setBusy(true)
    setError(null)
    try {
      setKept(active)
      await finishWorkout(active.workout.id, { title, notes, charge })
      markFresh(active.workout.id)
      // the button turns into a tick for a moment, then the history greets the workout
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      if (!calm) {
        setStored(true)
        await new Promise((r) => setTimeout(r, 450))
      }
      saved.current = true
      navigate('/history', { replace: true })
    } catch (e) {
      setBusy(false)
      setError(
        e instanceof WorkoutError && e.code === 'nothing_done'
          ? t('Zatiaľ nie je odškrtnutá žiadna séria. Odškrtni aspoň jednu, alebo tréning zahoď.')
          : t('Tréning sa nepodarilo uložiť. Skús to znova.'),
      )
    }
  }

  return (
    <main className="pt-4">
      <h1 className="mb-4 text-xl font-bold">{t('Dokončiť tréning')}</h1>

      <dl className="mb-4 grid grid-cols-2 gap-2">
        <Stat label={t('Cviky')} value={exerciseCount} format={whole} />
        <Stat label={t('Série')} value={done.length} format={whole} />
        <Stat label={t('Objem')} value={volumeOf(done)} format={(v) => fmtVolume(v, unit)} />
        <Stat label={t('Trvanie')} value={durationMs} format={(v) => fmtDuration(v)} />
      </dl>

      {records.length > 0 && (
        <section aria-label={t('Nové rekordy')} className="mb-4 flex flex-col gap-2">
          {records.map((r, i) => (
            <div key={r.id} className="pr-card flex items-center gap-3 rounded-lg border border-pr/40 bg-pr-soft p-3" style={{ animationDelay: i * 120 + 'ms' }}>
              <span className="pr-stamp flex size-11 shrink-0 items-center justify-center rounded-full bg-pr text-pr-soft" style={{ animationDelay: 160 + i * 120 + 'ms' }}>
                <Trophy className="size-6" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-heading text-lg font-bold uppercase leading-6 tracking-wide text-pr">{t('Nový rekord')}</p>
                <p className="text-sm">
                  {r.name} · <span className="tnum font-semibold text-pr">{r.value}</span>
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      {done.length > 0 && (
        <section aria-labelledby="muscles-title" className="mb-4 rounded-lg bg-surface p-4">
          <h2 id="muscles-title" className="meta slash mb-2">{t('Svaly v tomto tréningu')}</h2>
          <MuscleMap muscles={muscles} empty={t('Len zahrievacie série.')} animate />
        </section>
      )}

      {dropped > 0 && done.length > 0 && (
        <p className="mb-4 rounded-md bg-warning-soft p-3 text-sm text-warning">
          {dropped} {plural(dropped, 'séria, ktorá nie je odškrtnutá, sa neuloží', 'série, ktoré nie sú odškrtnuté, sa neuložia', 'sérií, ktoré nie sú odškrtnuté, sa neuloží')}.
        </p>
      )}
      {done.length === 0 && (
        <p role="alert" className="mb-4 rounded-md bg-danger-soft p-3 text-sm text-danger-text">{t('Zatiaľ nie je odškrtnutá žiadna séria, takže nie je čo uložiť.')}</p>
      )}
      {filled > 0 && (
        <Button variant="secondary" className="mb-4 w-full" onClick={() => void tickFilledSets(active.workout.id)}>
          {t('Odškrtnúť vyplnené série ({n})', { n: filled })}
        </Button>
      )}

      {credit && credit.priceCents > 0 && done.length > 0 && (() => {
        const after = credit.balanceCents - (charge ? credit.priceCents : 0)
        const left = Math.max(0, Math.floor(after / credit.priceCents))
        return (
          <section aria-labelledby="charge-title" className="mb-4 rounded-lg bg-surface p-4">
            <h2 id="charge-title" className="meta slash">{t('Kredit klienta')}</h2>
            <label className="mt-2 flex min-h-11 items-center gap-3">
              <input type="checkbox" checked={charge} onChange={(e) => setCharge(e.target.checked)} className="size-5 accent-[var(--accent)]" />
              <span>{t('Odpočítať tréning ({fmtMoney})', { fmtMoney: fmtMoney(credit.priceCents) })}</span>
            </label>
            <p className="tnum mt-1 text-base font-semibold">{t('Po uložení: {fmtMoney} · {p1}', { fmtMoney: fmtMoney(after), p1: after < 0 ? t('dlh') : fmtSessions(left) })}</p>
          </section>
        )
      })()}

      <div className="flex flex-col gap-3">
        <Field label={t('Názov tréningu')} value={title} onChange={(e) => { setTypedTitle(e.target.value); void saveWorkoutText(active.workout.id, { title: e.target.value }) }} maxLength={80} />
        <TextArea label={t('Poznámky')} value={notes} onChange={(e) => { setTypedNotes(e.target.value); void saveWorkoutText(active.workout.id, { notes: e.target.value }) }} maxLength={2000} />
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger-text">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2">
        <Button size="lg" onClick={save} loading={busy && !stored} disabled={done.length === 0} className={stored ? 'save-ok' : undefined}>
          {stored ? (
            <>
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
              </svg>
              {t('Uložené')}
            </>
          ) : (
            t('Uložiť tréning')
          )}
        </Button>
        <Button variant="secondary" size="lg" onClick={() => navigate('/workout')}>{t('Späť do tréningu')}</Button>
      </div>
    </main>
  )
}
