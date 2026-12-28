import { useLiveQuery } from 'dexie-react-hooks'
import { CountUp } from '../ui/CountUp'
import { MuscleMap } from '../ui/BodyMap'
import medal from '../assets/sculptures/medal-strength.webp'
import { useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { db } from '../data/db'
import { markFresh } from '../lib/flight'
import { filledUnticked, finishWorkout, forgottenEnd, isForgotten, lastTick, saveWorkoutText, tickFilledSets, volumeOf, WorkoutError } from '../data/workouts'
import { routineChange, saveRoutine } from '../data/routines'
import type { RoutineChange } from '../data/routines'
import { useActiveWorkoutWithHistory, useCredit, useUnit } from '../hooks'
import { fmtDate, fmtDuration, fmtMoney, fmtRecord, fmtSessions, fmtTime, fmtVolume, plural, suggestedTitle } from '../lib/format'
import { fieldsOf } from '../data/exercises'
import { exName } from '../i18n/exercises'
import { Button } from '../ui/Button'
import { BottomSheet } from '../ui/Chrome'
import { Field, TextArea } from '../ui/Inputs'
import { t } from '../i18n'

/** A figure of the workout; it runs up from zero when the screen opens. */
function Stat({ label, value, format }: { label: string; value: number; format: (v: number) => string }) {
  return (
    <div className="border-t border-border pt-3">
      <dt className="meta">{label}</dt>
      <dd className="figure text-[32px] leading-10">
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
  // exercises were added or removed: the question whether the routine should change too
  const [change, setChange] = useState<RoutineChange | null>(null)
  const [asking, setAsking] = useState(false)
  const credit = useCredit(active?.workout.client_id)
  const saved = useRef(false)
  // a workout nobody ended in time: decided once, when the screen opens, so ticking the filled sets here does not move it
  const late = useRef<{ end: number; ticked: boolean } | null | undefined>(undefined)

  if (saved.current) return null
  if (active === undefined) return null
  if (active === null) return <Navigate to="/" replace />
  // everything at once: the credit and the records showing up a moment later would push the save button away from a tap
  if (!active.historyLoaded || credit === undefined) return null
  if (late.current === undefined) late.current = isForgotten(active) ? { end: forgottenEnd(active), ticked: lastTick(active) != null } : null
  const forgotten = late.current
  const title = typedTitle ?? (active.workout.title || routineName || suggestedTitle(active.workout.started_at))
  const notes = typedNotes ?? active.workout.notes

  const all = active.exercises.flatMap((e) => e.sets)
  const done = all.filter((s) => s.completed)
  const dropped = all.length - done.length
  // numbers typed in but never ticked: one tap keeps them instead of losing them
  const filled = filledUnticked(active).length
  const exerciseCount = new Set(done.map((s) => s.workout_exercise_id)).size
  const durationMs = (forgotten?.end ?? Date.now()) - active.workout.started_at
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

  /** `routine`: what to do with changed exercises. Not decided yet = ask first, if there is anything to ask. */
  async function save(routine?: 'update' | 'leave') {
    if (!active || busy) return
    setBusy(true)
    setError(null)
    setAsking(false)
    try {
      if (routine !== 'leave') {
        const now = await routineChange(active.workout.id)
        if (now && !routine) {
          setChange(now)
          setAsking(true)
          setBusy(false)
          return
        }
        if (now) await saveRoutine(now.draft)
      }
      setKept(active)
      await finishWorkout(active.workout.id, { title, notes, charge, endedAt: forgotten?.end })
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
      <h1 className="page-title mb-4">{t('Dokončiť tréning')}</h1>

      <dl className="mb-6 grid grid-cols-2 gap-x-6 gap-y-4">
        <Stat label={t('Cviky')} value={exerciseCount} format={whole} />
        <Stat label={t('Série')} value={done.length} format={whole} />
        <Stat label={t('Objem')} value={volumeOf(done)} format={(v) => fmtVolume(v, unit)} />
        <Stat label={t('Trvanie')} value={durationMs} format={(v) => fmtDuration(v)} />
      </dl>

      {forgotten && (
        <p role="status" className="mb-4 rounded-md bg-warning-soft p-3 text-sm text-warning">
          {forgotten.ticked
            ? t('Tréning ostal spustený. Trvanie počítame po poslednú odškrtnutú sériu ({when}).', { when: fmtDate(forgotten.end) + ' ' + fmtTime(forgotten.end) })
            : t('Tréning ostal spustený bez odškrtnutej série, preto mu počítame hodinu.')}{' '}
          {t('Po uložení ho môžeš upraviť v histórii.')}
        </p>
      )}

      {records.length > 0 && (
        <section aria-label={t('Nové rekordy')} className="mb-4 flex flex-col gap-2">
          {records.map((r, i) => (
            <div key={r.id} className="pr-card flex items-center gap-4 rounded-lg bg-pr-soft p-4" style={{ animationDelay: i * 120 + 'ms' }}>
              <img src={medal} alt="" width={320} height={320} className="medal-in size-16 shrink-0" style={{ animationDelay: 160 + i * 120 + 'ms' }} />
              <div className="min-w-0">
                <p className="font-heading text-lg font-semibold leading-6 text-pr-text">{t('Nový rekord')}</p>
                <p className="text-sm">
                  {r.name} · <span className="tnum font-semibold text-pr-text">{r.value}</span>
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      {done.length > 0 && (
        <section aria-labelledby="muscles-title" className="mb-4 border-y border-border py-4">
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
          <section aria-labelledby="charge-title" className="mb-4 border-y border-border py-4">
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
        <Button size="lg" onClick={() => void save()} loading={busy && !stored} disabled={done.length === 0} className={stored ? 'save-ok' : undefined}>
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

      <BottomSheet open={asking} onClose={() => setAsking(false)} title={t('Uložiť zmeny aj do rutiny?')}>
        {change && (
          <>
            <p className="text-muted">{t('V tréningu sú iné cviky ako v rutine „{name}".', { name: change.draft.name })}</p>
            <dl className="mt-4 flex flex-col gap-3">
              {([[t('Pridané'), change.added], [t('Odobraté'), change.removed]] as const).map(([label, list]) => list.length > 0 && (
                <div key={label}>
                  <dt className="meta">{label}</dt>
                  {list.map((e, i) => <dd key={i} className="font-medium">{exName(e.name)}</dd>)}
                </div>
              ))}
            </dl>
            <div className="mt-6 flex flex-col gap-2">
              <Button size="lg" onClick={() => void save('update')}>{t('Uložiť do rutiny')}</Button>
              <Button variant="secondary" size="lg" onClick={() => void save('leave')}>{t('Nechať rutinu bez zmeny')}</Button>
            </div>
          </>
        )}
      </BottomSheet>
    </main>
  )
}
