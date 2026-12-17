import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { db } from '../data/db'
import { filledUnticked, finishWorkout, saveWorkoutText, tickFilledSets, volumeOf, WorkoutError } from '../data/workouts'
import { useActiveWorkout, useCredit, useUnit } from '../hooks'
import { fmtDuration, fmtMoney, fmtSessions, fmtVolume, plural, suggestedTitle } from '../lib/format'
import { Button } from '../ui/Button'
import { Field, TextArea } from '../ui/Inputs'
import { t } from '../i18n'

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-surface p-4">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="tnum text-lg font-semibold">{value}</dd>
    </div>
  )
}

/** S08: name the workout and save it. Sets that are not ticked are dropped, and the screen says so. */
export function Finish() {
  const navigate = useNavigate()
  const active = useActiveWorkout()
  const unit = useUnit()
  // what was typed is kept on the workout itself (see saveWorkoutText); until then the name is the routine's, or a time of day
  const [typedTitle, setTypedTitle] = useState<string | null>(null)
  const [typedNotes, setTypedNotes] = useState<string | null>(null)
  const routineName = useLiveQuery(async () => {
    const id = active?.workout.routine_id
    return id ? (await db.routines.get(id))?.name ?? '' : ''
  }, [active?.workout.routine_id], '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [charge, setCharge] = useState(true)
  const credit = useCredit(active?.workout.client_id)
  const saved = useRef(false)

  if (saved.current) return null
  if (active === undefined) return null
  if (active === null) return <Navigate to="/" replace />
  const title = typedTitle ?? (active.workout.title || routineName || suggestedTitle(active.workout.started_at))
  const notes = typedNotes ?? active.workout.notes

  const all = active.exercises.flatMap((e) => e.sets)
  const done = all.filter((s) => s.completed)
  const dropped = all.length - done.length
  // numbers typed in but never ticked: one tap keeps them instead of losing them
  const filled = filledUnticked(active).length
  const exerciseCount = new Set(done.map((s) => s.workout_exercise_id)).size
  const durationMs = Date.now() - active.workout.started_at

  async function save() {
    if (!active || busy) return
    setBusy(true)
    setError(null)
    try {
      await finishWorkout(active.workout.id, { title, notes, charge })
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
        <Stat label={t('Cviky')} value={String(exerciseCount)} />
        <Stat label={t('Série')} value={String(done.length)} />
        <Stat label={t('Objem')} value={fmtVolume(volumeOf(done), unit)} />
        <Stat label={t('Trvanie')} value={fmtDuration(durationMs)} />
      </dl>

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
        <Button size="lg" onClick={save} loading={busy} disabled={done.length === 0}>{t('Uložiť tréning')}</Button>
        <Button variant="secondary" size="lg" onClick={() => navigate('/workout')}>{t('Späť do tréningu')}</Button>
      </div>
    </main>
  )
}
