import { ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronDown, GripVertical, Link2, Plus, RefreshCw, Trash2, Weight, X } from 'lucide-react'
import { baseName } from '../data/starterNames'
import type { ReactNode } from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { fromDisplay, toDisplay } from '../data/core'
import type { Unit } from '../data/core'
import type { ActiveExercise } from '../data/workouts'
import { fieldsOf } from '../data/exercises'
import { allowExtraWeight } from '../data/exercises'
import { addSet, addToSuperset, discardWorkout, isForgotten, lastTick, leaveSuperset, moveExercise, moveExerciseTo, previousOf, removeExercise, removeSet, restoreExercise, restoreSet, setCompleted, setExerciseRest, startSetTimer, stopSetTimer, suggestionFor, updateExerciseNote, updateSet, volumeOf } from '../data/workouts'
import { buzz, primeAudio, tap } from '../lib/device'
import type { WorkoutSet } from '../data/types'
import { useActiveWorkoutWithHistory, useCurrentClient, useRestSeconds, useUnit } from '../hooks'
import { fmtDate, fmtDuration, fmtRecord, fmtSet, fmtSetTime, fmtTime, fmtVolume, parseSetTime } from '../lib/format'
import { Button } from '../ui/Button'
import { BottomSheet, EmptyState, Toast } from '../ui/Chrome'
import { TextArea, useDraft } from '../ui/Inputs'
import { WheelPicker } from '../ui/WheelPicker'
import { ElapsedClock, ExerciseCard, RpePicker, SetRow, SetTypePicker, useTick } from '../ui/Workout'
import { Roll } from '../ui/Roll'
import { AsideBlock, Page } from '../ui/Page'
import { t } from '../i18n'
import { exName } from '../i18n/exercises'
import { clientName } from '../i18n/clientName'
import { Niche } from '../ui/Niche'

/** The field to mark, and how many times finishing the set has failed (each failure shakes the field once). */
type Invalid = Record<string, { field: 'weight' | 'reps' | 'time'; n: number }>

/** Warm-up sets are counted on their own, so the first working set is always number 1. */
/** The rep goal of a set as placeholder text: "8" or "6–8". undefined when the routine set none. */
function targetReps(s: WorkoutSet): string | undefined {
  const a = s.target_reps_min
  const b = s.target_reps_max
  if (a == null) return undefined
  return b != null && b !== a ? a + '–' + b : String(a)
}

function displayNumbers(sets: WorkoutSet[]): number[] {
  let work = 0
  let warm = 0
  return sets.map((s) => (s.set_type === 'warm_up' ? ++warm : ++work))
}

const NUDGE_MS = 1800 // how long the next set's tick blinks after a rest

function SetLine({
  set,
  index,
  number,
  ae,
  unit,
  invalid,
  known,
  onEdit,
  onToggle,
  onMenu,
  onRemove,
  leaving,
  nudge,
}: {
  set: WorkoutSet
  index: number
  number: number
  ae: ActiveExercise
  unit: Unit
  invalid: Invalid
  /** Ids of the sets the screen has already shown; a set not in it when it appears is new and comes in. */
  known: { current: Set<string> | null }
  onEdit: (setId: string) => void
  onToggle: (set: WorkoutSet) => void
  onMenu: (set: WorkoutSet, position: number) => void
  onRemove: (set: WorkoutSet) => void
  /** The set is folding away before it is removed. */
  leaving: boolean
  /** The rest just ended and this is the set to do next. */
  nudge: boolean
}) {
  const f = fieldsOf(ae.exercise.type)
  const previous = previousOf(ae.sets, index, ae.previous)
  // what an empty set shows as a hint: last time's set, or the one before it for a set added on top; the routine's goal
  // only where there is no last time. Ticking the set takes the same (setCompleted)
  const hint = suggestionFor(ae.sets, index, ae.previous)
  const [enter] = useState(() => known.current != null && !known.current.has(set.id))
  const weight = useDraft(toDisplay(set.weight_kg, unit), (text) => {
    onEdit(set.id)
    void updateSet(set.id, { weight_kg: text.trim() === '' ? null : fromDisplay(text, unit) })
  })
  const reps = useDraft(set.reps == null ? '' : String(set.reps), (text) => {
    onEdit(set.id)
    const n = Number.parseInt(text, 10)
    void updateSet(set.id, { reps: Number.isFinite(n) ? n : null })
  })
  const time = useDraft(set.duration_s == null ? '' : fmtSetTime(set.duration_s), (text) => {
    onEdit(set.id)
    void updateSet(set.id, { duration_s: parseSetTime(text) })
  })
  return (
    <SetRow
      position={number}
      type={set.set_type}
      previous={previous ? fmtSet(previous, unit, f) || undefined : undefined}
      usesWeight={f.weight}
      unit={unit}
      weight={weight}
      reps={reps}
      time={f.duration ? time : undefined}
      timePlaceholder={hint?.duration_s != null ? fmtSetTime(hint.duration_s) : set.target_duration_s != null ? fmtSetTime(set.target_duration_s) : undefined}
      rpe={set.rpe}
      weightPlaceholder={hint?.weight_kg != null ? toDisplay(hint.weight_kg, unit) : set.target_weight_kg != null ? toDisplay(set.target_weight_kg, unit) : undefined}
      repsPlaceholder={hint?.reps != null ? String(hint.reps) : targetReps(set)}
      invalid={invalid[set.id]?.field ?? null}
      invalidTick={invalid[set.id]?.n}
      enter={enter}
      leaving={leaving}
      nudge={nudge && !set.completed}
      done={set.completed}
      pr={set.completed && ae.prSetId === set.id}
      setId={set.id}
      onToggle={() => onToggle(set)}
      onMenu={() => onMenu(set, number)}
      onRemove={() => onRemove(set)}
      timer={f.duration ? { startedAt: set.timer_started_at ?? null, onStart: () => void startSetTimer(set.id), onStop: () => void stopSetTimer(set.id) } : undefined}
    />
  )
}

/** One row of an action list: an icon and a label, rows divided by a line. */
function MenuRow({ icon, danger, onClick, children }: { icon?: ReactNode; danger?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <li className="border-b border-border last:border-b-0">
      <button type="button" onClick={onClick} className={['flex min-h-14 w-full items-center gap-4 px-4 text-left text-base font-medium', danger ? 'text-danger-text' : 'text-text'].join(' ')}>
        {icon}
        {children}
      </button>
    </li>
  )
}

const restLabel = (own: number | null, usual: number) =>
  own === 0 ? t('Oddych: vypnutý') : t('Oddych: {time}', { time: fmtSetTime(own ?? usual) })

// every 5 s up to 5 min, then every 15 s up to 10 min
const REST_STEPS: number[] = [...Array.from({ length: 60 }, (_, i) => (i + 1) * 5), ...Array.from({ length: 20 }, (_, i) => 300 + (i + 1) * 15)]

/** Choose the rest for one exercise on a wheel: the usual one from settings, off, or any time. Applied with "Hotovo". */
function RestPicker({ current, defaultSeconds, onPick }: { current: number | null; defaultSeconds: number; onPick: (seconds: number | null) => void }) {
  // a time from a routine that is not on the wheel (say 1:40) is added to it, so the wheel shows what is really set
  const steps = current != null && current > 0 && !REST_STEPS.includes(current) ? [...REST_STEPS, current].sort((a, b) => a - b) : REST_STEPS
  const values: (number | null)[] = [null, 0, ...steps]
  const labels = [t('Predvolený ({time})', { time: fmtSetTime(defaultSeconds) }), t('Vypnutý'), ...steps.map((x) => fmtSetTime(x))]
  const start = Math.max(0, values.indexOf(current))
  const [index, setIndex] = useState(start === -1 ? 0 : start)
  return (
    <div className="flex flex-col gap-4">
      <WheelPicker label={t('Oddych po sérii')} items={labels} index={index} onChange={setIndex} />
      <Button className="w-full" onClick={() => onPick(values[index] ?? null)}>{t('Hotovo')}</Button>
    </div>
  )
}

/** The note is saved on every keystroke, like the set values. */
function NoteField({ weId, value }: { weId: string; value: string }) {
  const draft = useDraft(value, (text) => void updateExerciseNote(weId, text))
  return (
    <TextArea
      label={t('Poznámka k cviku')}
      value={draft.value}
      onChange={(e) => draft.onChange(e.target.value)}
      onFocus={draft.onFocus}
      onBlur={draft.onBlur}
      maxLength={500}
      helper={t('Napríklad nastavenie stroja alebo úchop. Uloží sa k tomuto tréningu.')}
    />
  )
}

type Sheet =
  | { kind: 'set'; setId: string; position: number; exercise: string }
  | { kind: 'exercise'; weId: string; name: string }
  | { kind: 'rest'; weId: string; name: string }
  | { kind: 'note'; weId: string; name: string }
  | { kind: 'reorder' }
  | { kind: 'superset'; weId: string; name: string }
  | { kind: 'discard' }
  | null

const SPOT_KEY = 'workout_scroll_spot'

/** Where the screen was before leaving it: the workout, the card it was opened from (if any), where that card sat, the page's scroll and how many cards there were. */
interface Spot {
  w: string
  id: string | null
  top: number
  y: number
  cards: number
}

/** Remembers where the screen is before leaving it for another one (a detail, the picker, finishing). */
function rememberScrollSpot(workoutId: string, id: string | null = null) {
  const cards = document.querySelectorAll('[data-anchor]')
  const card = id ? document.querySelector<HTMLElement>('[data-anchor="' + id + '"]') : null
  const spot: Spot = { w: workoutId, id: card ? id : null, top: card ? card.getBoundingClientRect().top : 0, y: window.scrollY, cards: cards.length }
  sessionStorage.setItem(SPOT_KEY, JSON.stringify(spot))
}

/** What rememberScrollSpot saved, once: a later visit to the screen starts at the top as usual. */
function takeScrollSpot(workoutId: string): Spot | null {
  const raw = sessionStorage.getItem(SPOT_KEY)
  sessionStorage.removeItem(SPOT_KEY)
  try {
    const v = raw ? JSON.parse(raw) : null
    return v && v.w === workoutId && typeof v.y === 'number' && typeof v.top === 'number' && typeof v.cards === 'number' ? v : null
  } catch {
    return null
  }
}

/** Puts the screen back as it was: on the card it was opened from, at the new exercise if some were added, or where it was scrolled to. */
function restoreScrollSpot(saved: Spot) {
  const cards = document.querySelectorAll<HTMLElement>('[data-anchor]')
  if (cards.length > saved.cards) {
    // exercises were added: show the first new one, under the sticky header
    cards[saved.cards].scrollIntoView({ block: 'start' })
    window.scrollBy(0, -150)
    return
  }
  const card = saved.id ? document.querySelector<HTMLElement>('[data-anchor="' + saved.id + '"]') : null
  if (card) window.scrollBy(0, card.getBoundingClientRect().top - saved.top)
  else window.scrollTo(0, saved.y)
}

/** S04: the workout in progress. Every change is written to the database at once, so nothing is lost if the app is closed. */
/**
 * After a tick: if the next set still to do is hidden under the rest timer and tab bar (or below the screen), bring it
 * up, so the next numbers can be typed without scrolling by hand. A set that is already in view stays where it is.
 */
function showNextSet(doneId: string) {
  const rows = [...document.querySelectorAll<HTMLElement>('.set-row[data-set-id]')]
  const from = rows.findIndex((r) => r.dataset.setId === doneId)
  const next = rows.slice(from + 1).find((r) => r.dataset.done !== 'true')
  if (!next) return
  const bottomFree = window.innerHeight - 220 // the rest timer, the tab bar and a thumb's worth of room
  if (next.getBoundingClientRect().bottom <= bottomFree) return
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  next.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' })
}

export function WorkoutScreen() {
  const navigate = useNavigate()
  const active = useActiveWorkoutWithHistory()
  const client = useCurrentClient()
  const unit = useUnit()
  const defaultRest = useRestSeconds()
  const [sheet, setSheet] = useState<Sheet>(null)
  const [invalid, setInvalid] = useState<Invalid>({})
  const [toast, setToast] = useState<string | null>(null)
  /** Sets folding away just before they are removed. */
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set())
  /** What was just removed, until it is too late to take back. */
  const [undo, setUndo] = useState<{ text: string; restore: () => Promise<void> } | null>(null)
  // the sets shown so far; the first draw of the screen animates nothing, a set added later comes in
  const known = useRef<Set<string> | null>(null)
  const setIds = active ? active.exercises.flatMap((e) => e.sets.map((s) => s.id)) : null
  useEffect(() => {
    if (setIds) known.current = new Set(setIds)
  })

  // When the rest runs out, the tick button of the set to do next blinks for a moment: that is where to go on
  const [nudge, setNudge] = useState<string | null>(null)
  const restEnds = active?.workout.rest_ends_at ?? null
  const nextSet = active ? (active.exercises.flatMap((e) => e.sets).find((s) => !s.completed)?.id ?? null) : null
  const nextRef = useRef(nextSet)
  useEffect(() => {
    nextRef.current = nextSet
  })
  useEffect(() => {
    if (restEnds == null) return
    const ms = restEnds - Date.now()
    if (ms <= 0) return
    const id = setTimeout(() => setNudge(nextRef.current), ms)
    return () => clearTimeout(id)
  }, [restEnds])
  useEffect(() => {
    if (nudge == null) return
    const id = setTimeout(() => setNudge(null), NUDGE_MS)
    return () => clearTimeout(id)
  }, [nudge])

  // Coming back from the detail of an exercise: the card it was opened from goes back to where it was on the screen
  const loaded = active != null
  const workoutId = active?.workout.id
  useLayoutEffect(() => {
    if (!loaded || !workoutId) return
    const saved = takeScrollSpot(workoutId)
    if (saved) restoreScrollSpot(saved)
  }, [loaded, workoutId])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(id)
  }, [toast])

  // A set ticked here that turns out to beat everything before: say so at once, with a short buzz. Records that were
  // already there when the screen opened (or that come with the history loading) stay quiet.
  const ticked = useRef(new Set<string>())
  const announced = useRef(new Set<string>())
  const prKey = active ? active.exercises.map((e) => e.prSetId ?? '').join(',') : ''
  useEffect(() => {
    if (!active) return
    for (const ae of active.exercises) {
      const id = ae.prSetId
      if (!id || announced.current.has(id) || !ticked.current.has(id)) continue
      announced.current.add(id)
      const set = ae.sets.find((s) => s.id === id)
      if (!set) continue
      buzz()
      // the record comes from the database after the save, not from the tap itself
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setToast(t('Nový rekord: {exercise} · {value}', { exercise: exName(ae.exercise.name), value: fmtRecord(set, unit, fieldsOf(ae.exercise.type)) }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- prKey stands for the records of the workout
  }, [prKey])

  useEffect(() => {
    if (!undo) return
    const id = setTimeout(() => setUndo(null), 6000)
    return () => clearTimeout(id)
  }, [undo])

  // a workout left running says so without anything else changing on the screen
  useTick(60_000, active != null)

  if (active === undefined) return null // still loading from the database
  if (active === null) return <Navigate to="/" replace />

  const { workout, exercises } = active
  const allSets = exercises.flatMap((e) => e.sets)
  const supersets = [...new Set(exercises.flatMap((e) => (e.we.superset_group != null ? [e.we.superset_group] : [])))]
  const sheetSet = sheet?.kind === 'set' ? exercises.flatMap((e) => e.sets).find((x) => x.id === sheet.setId) : undefined
  const clearInvalid = (id: string) =>
    setInvalid((cur) => {
      if (!(id in cur)) return cur
      const { [id]: _removed, ...rest } = cur
      return rest
    })

  async function deleteSet(set: WorkoutSet) {
    // the row folds away first (see .set-fold), then the set goes; with reduced motion it goes at once
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setLeaving((cur) => new Set(cur).add(set.id))
      await new Promise((r) => setTimeout(r, 220))
    }
    const gone = await removeSet(set.id)
    setLeaving((cur) => {
      if (!cur.has(set.id)) return cur
      const next = new Set(cur)
      next.delete(set.id)
      return next
    })
    if (gone) setUndo({ text: t('Séria odstránená'), restore: () => restoreSet(gone) })
  }

  async function deleteExercise(weId: string) {
    const gone = await removeExercise(weId)
    if (gone) setUndo({ text: t('Cvik odstránený'), restore: () => restoreExercise(gone) })
  }

  async function toggle(set: WorkoutSet) {
    if (set.completed) {
      await setCompleted(set.id, false)
      return
    }
    primeAudio() // still inside the tap, so the rest beep can play later (iOS)
    ticked.current.add(set.id) // before the save: the record can show up before this call returns
    const result = await setCompleted(set.id, true)
    if (!result.ok) ticked.current.delete(set.id)
    if (result.ok) requestAnimationFrame(() => showNextSet(set.id))
    if (!result.ok) {
      const field = result.reason === 'weight_missing' ? 'weight' : result.reason === 'duration_missing' ? 'time' : 'reps'
      setInvalid((cur) => ({ ...cur, [set.id]: { field, n: (cur[set.id]?.n ?? 0) + 1 } }))
      setToast(
        field === 'weight'
          ? t('Doplň váhu, aby sa séria započítala.')
          : field === 'time'
            ? t('Doplň čas, aby sa séria započítala.')
            : t('Doplň počet opakovaní, aby sa séria započítala.'),
      )
    }
  }

  return (
    <Page
      className="pt-2"
      reading
      aside={exercises.length > 0 && (
        <AsideBlock title={t('Priebeh tréningu')}>
          <ol className="ledger">
            {exercises.map((e, i) => {
              const done = e.sets.filter((x) => x.completed).length
              const all = e.sets.length > 0 && done === e.sets.length
              return (
                <li key={e.we.id}>
                  <button
                    type="button"
                    className="row-link flex min-h-12 w-full items-center gap-3 py-2 text-left text-sm"
                    onClick={() => document.querySelector('[data-anchor="' + e.we.id + '"]')?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
                  >
                    <span className="tnum w-5 shrink-0 text-muted">{i + 1}</span>
                    <span className={['min-w-0 flex-1 break-words font-medium', all ? 'text-muted' : ''].join(' ')}>{exName(e.exercise.name)}</span>
                    {all ? <Check className="size-4 shrink-0 text-success" aria-label={t('Cvik hotový')} /> : <span className="tnum shrink-0 text-muted">{done}/{e.sets.length}</span>}
                  </button>
                </li>
              )
            })}
          </ol>
        </AsideBlock>
      )}
    >
      <div className="glass-top sticky top-[var(--safe-top)] z-10 -mx-4 mb-4 px-4 pb-3 pt-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label={t('Skryť tréning')}
            title={t('Skryť tréning')}
            className="flex size-11 shrink-0 items-center justify-center rounded-md bg-surface-2 text-text"
          >
            <ChevronDown className="size-6" aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold leading-6">{workout.title || t('Tréning')}</p>
            <p className="truncate text-sm leading-5 text-muted">{client ? clientName(client) : ''}</p>
          </div>
          <Button onClick={() => { rememberScrollSpot(workout.id); navigate('/workout/finish') }}>{t('Dokončiť')}</Button>
        </div>
        <dl className="tnum mt-3 grid grid-cols-[1fr_1.3fr_1fr] gap-2">
          <div>
            <dt className="meta">{t('Trvanie')}</dt>
            <dd className="text-2xl font-semibold leading-8">
              <ElapsedClock startedAt={workout.started_at} />
            </dd>
          </div>
          <div>
            <dt className="meta">{t('Objem')}</dt>
            <dd className="text-2xl font-semibold leading-8"><Roll text={fmtVolume(volumeOf(allSets), unit)} /></dd>
          </div>
          <div>
            <dt className="meta">{t('Série')}</dt>
            <dd className="text-2xl font-semibold leading-8">
              <Roll text={String(allSets.filter((x) => x.completed).length)} />
              <span className="text-muted">/{allSets.length}</span>
            </dd>
          </div>
        </dl>
        {allSets.length > 0 && (
          <div className="segs mt-3" role="img" aria-label={t('Hotové série: {done} z {total}', { done: allSets.filter((x) => x.completed).length, total: allSets.length })}>
            {allSets.slice(0, 48).map((x, i) => (
              <i key={i} className={x.completed ? 'on' : ''} />
            ))}
          </div>
        )}
      </div>

      {isForgotten(active) && (
        <div role="status" className="mb-4 rounded-md bg-warning-soft p-3 text-sm text-warning">
          <p>{t('Tréning stále beží, hoci už {time} nepribudla žiadna séria. Ak je po ňom, dokonči ho.', { time: fmtDuration(Date.now() - Math.max(workout.started_at, lastTick(active) ?? 0)) })}</p>
          <Button variant="secondary" className="mt-3 w-full" onClick={() => { rememberScrollSpot(workout.id); navigate('/workout/finish') }}>{t('Ukončiť tréning')}</Button>
        </div>
      )}

      {active.othersActive.length > 0 && (
        <p role="status" className="mb-4 rounded-md bg-warning-soft p-3 text-sm text-warning">
          {t('Beží ešte ďalší tréning, asi začatý na inom zariadení ({when}). Zobrazí sa, keď tento dokončíš alebo zahodíš.', {
            when: active.othersActive.map((w) => fmtDate(w.started_at) + ' ' + fmtTime(w.started_at)).join(', '),
          })}
        </p>
      )}

      {exercises.length === 0 ? (
        <EmptyState
          icon={<Niche figure="david" />}
          text={t('Tréning je prázdny. Pridaj prvý cvik.')}
          action={
            <Link to="/exercises" className="inline-flex min-h-11 items-center gap-2 rounded-md bg-accent px-4 font-semibold text-on-accent">
              <Plus className="size-4" aria-hidden />{' '}{t('Pridať cvik')}</Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-8 [&>section:first-child]:border-t-0 [&>section:first-child]:pt-0">
          {exercises.map((ae, i) => (
            <ExerciseCard
              key={ae.we.id}
              index={i + 1}
              name={exName(ae.exercise.name)}
              muscle={ae.exercise.muscle_primary}
              usesWeight={fieldsOf(ae.exercise.type).weight}
              timed={fieldsOf(ae.exercise.type).duration}
              note={ae.we.notes || undefined}
              unit={unit}
              onAddSet={() => void addSet(ae.we.id)}
              imageName={baseName(ae.exercise)}
              anchor={ae.we.id}
              done={ae.sets.length > 0 && ae.sets.every((x) => x.completed)}
              onDetail={() => { rememberScrollSpot(workout.id, ae.we.id); navigate('/exercises/' + ae.exercise.id + '?client=' + workout.client_id) }}
              onNote={() => setSheet({ kind: 'note', weId: ae.we.id, name: exName(ae.exercise.name) })}
              superset={ae.we.superset_group != null ? t('Superséria {letter}', { letter: String.fromCharCode(65 + Math.max(0, supersets.indexOf(ae.we.superset_group))) }) : undefined}
              rest={{ label: restLabel(ae.we.rest_seconds, defaultRest), time: ae.we.rest_seconds === 0 ? null : fmtSetTime(ae.we.rest_seconds ?? defaultRest), onClick: () => setSheet({ kind: 'rest', weId: ae.we.id, name: exName(ae.exercise.name) }) }}
              onMenu={() => setSheet({ kind: 'exercise', weId: ae.we.id, name: exName(ae.exercise.name) })}
            >
              {ae.sets.map((set, i) => (
                <SetLine
                  key={set.id}
                  set={set}
                  index={i}
                  number={displayNumbers(ae.sets)[i]}
                  ae={ae}
                  unit={unit}
                  invalid={invalid}
                  known={known}
                  onEdit={clearInvalid}
                  onToggle={(s) => void toggle(s)}
                  onMenu={(s, position) => setSheet({ kind: 'set', setId: s.id, position, exercise: exName(ae.exercise.name) })}
                  onRemove={(s) => void deleteSet(s)}
                  leaving={leaving.has(set.id)}
                  nudge={nudge === set.id}
                />
              ))}
            </ExerciseCard>
          ))}
          <Link
            to="/exercises"
            onClick={() => rememberScrollSpot(workout.id)}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-md border border-border-input font-semibold text-text"
          >
            <Plus className="size-4" aria-hidden />{' '}{t('Pridať cvik')}</Link>
          {/* the same as at the top of the screen, within the thumb's reach after the last set */}
          <Button size="lg" onClick={() => { rememberScrollSpot(workout.id); navigate('/workout/finish') }}>{t('Dokončiť tréning')}</Button>
        </div>
      )}

      <Button variant="ghost" className="mt-6 w-full !text-danger-text" onClick={() => setSheet({ kind: 'discard' })}>
        <Trash2 className="size-4" aria-hidden />{' '}{t('Zahodiť tréning')}</Button>

      <Toast
        message={undo ? undo.text : toast}
        action={undo ? { label: t('Vrátiť'), onClick: () => { void undo.restore(); setUndo(null) } } : undefined}
      />

      <BottomSheet
        open={sheet?.kind === 'set'}
        onClose={() => setSheet(null)}
        title={sheet?.kind === 'set' ? t('{exercise}, séria {position}', { exercise: sheet.exercise, position: sheet.position }) : ''}
      >
        {sheetSet && (
          <div className="flex flex-col gap-4">
            <SetTypePicker value={sheetSet.set_type} onPick={(t) => void updateSet(sheetSet.id, { set_type: t })} />
            <div>
              <p className="mb-1 text-sm font-medium">{t('RPE')}</p>
              <p className="mb-2 text-sm text-muted">{t('Ako náročná séria bola: 6 je ľahká, 10 je maximum.')}</p>
              <RpePicker value={sheetSet.rpe ?? undefined} onPick={(v) => void updateSet(sheetSet.id, { rpe: v })} />
              {sheetSet.rpe != null && (
                <Button variant="ghost" className="mt-1" onClick={() => void updateSet(sheetSet.id, { rpe: null })}>{t('Zrušiť RPE')}</Button>
              )}
            </div>
            <Button
              variant="danger"
              className="w-full"
              onClick={() => {
                void deleteSet(sheetSet)
                setSheet(null)
              }}
            >{t('Odstrániť sériu')}</Button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'rest'} onClose={() => setSheet(null)} title={sheet?.kind === 'rest' ? t('Oddych, {exercise}', { exercise: sheet.name }) : ''}>
        {sheet?.kind === 'rest' && (
          <RestPicker
            key={sheet.weId}
            current={exercises.find((e) => e.we.id === sheet.weId)?.we.rest_seconds ?? null}
            defaultSeconds={defaultRest}
            onPick={(s) => {
              void setExerciseRest(sheet.weId, s)
              setSheet(null)
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'exercise'} onClose={() => setSheet(null)} title={sheet?.kind === 'exercise' ? sheet.name : ''}>
        {sheet?.kind === 'exercise' && (() => {
          const ae = exercises.find((e) => e.we.id === sheet.weId)
          const close = () => setSheet(null)
          return (
            <ul className="overflow-hidden rounded-lg bg-surface-2">
              {exercises.length > 1 && (
                <MenuRow icon={<ArrowUpDown className="size-5" aria-hidden />} onClick={() => setSheet({ kind: 'reorder' })}>{t('Zmeniť poradie cvikov')}</MenuRow>
              )}
              <MenuRow icon={<RefreshCw className="size-5" aria-hidden />} onClick={() => { rememberScrollSpot(workout.id, sheet.weId); navigate('/exercises?replace=' + sheet.weId) }}>{t('Nahradiť cvik')}</MenuRow>
              {ae?.we.superset_group != null ? (
                <MenuRow icon={<X className="size-5" aria-hidden />} onClick={() => { void leaveSuperset(sheet.weId); close() }}>{t('Odstrániť zo supersérie')}</MenuRow>
              ) : (
                exercises.length > 1 && <MenuRow icon={<Link2 className="size-5" aria-hidden />} onClick={() => setSheet({ kind: 'superset', weId: sheet.weId, name: sheet.name })}>{t('Pridať do supersérie')}</MenuRow>
              )}
              {(ae?.exercise.type === 'bodyweight_reps' || ae?.exercise.type === 'duration') && (
                <MenuRow icon={<Weight className="size-5" aria-hidden />} onClick={() => { void allowExtraWeight(ae.exercise.id); close() }}>{t('Pridať váhu navyše')}</MenuRow>
              )}
              <MenuRow danger icon={<X className="size-5" aria-hidden />} onClick={() => { void deleteExercise(sheet.weId); close() }}>{t('Odstrániť cvik')}</MenuRow>
            </ul>
          )
        })()}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'note'} onClose={() => setSheet(null)} title={sheet?.kind === 'note' ? sheet.name : ''}>
        {sheet?.kind === 'note' && <NoteField key={sheet.weId} weId={sheet.weId} value={exercises.find((e) => e.we.id === sheet.weId)?.we.notes ?? ''} />}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'reorder'} onClose={() => setSheet(null)} title={t('Zmeniť poradie cvikov')}>
        <ReorderList exercises={exercises} />
        <Button className="w-full" onClick={() => setSheet(null)}>{t('Hotovo')}</Button>
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'superset'} onClose={() => setSheet(null)} title={t('Pridať do supersérie')}>
        {sheet?.kind === 'superset' && (
          <>
            <p className="mb-3 text-sm text-muted">{t('Vyber cvik, s ktorým sa {name} bude striedať.', { name: sheet.name })}</p>
            <ul className="overflow-hidden rounded-lg bg-surface-2">
              {exercises.filter((e) => e.we.id !== sheet.weId).map((e) => (
                <MenuRow key={e.we.id} onClick={() => { void addToSuperset(sheet.weId, e.we.id); setSheet(null) }}>{exName(e.exercise.name)}</MenuRow>
              ))}
            </ul>
          </>
        )}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'discard'} onClose={() => setSheet(null)} title={t('Zahodiť tréning?')}>
        <p className="mb-4 text-muted">{t('Všetky zapísané série z tohto tréningu sa stratia a nedajú sa obnoviť.')}</p>
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            onClick={async () => {
              await discardWorkout(workout.id)
              setSheet(null)
              navigate('/', { replace: true })
            }}
          >{t('Zahodiť tréning')}</Button>
          <Button variant="secondary" onClick={() => setSheet(null)}>{t('Pokračovať v tréningu')}</Button>
        </div>
      </BottomSheet>
    </Page>
  )
}

/**
 * The exercises in order, each movable by its grip (drag it; the others step aside and close up behind it) or by the
 * arrows, which work from the keyboard and a screen reader too.
 */
function ReorderList({ exercises }: { exercises: ActiveExercise[] }) {
  const list = useRef<HTMLUListElement>(null)
  const drag = useRef<{ id: string; from: number; to: number; y0: number; h: number; dy: number } | null>(null)
  const [held, setHeld] = useState<string | null>(null)
  // where the held row lands, once the new order is drawn: it settles from where it was let go
  const settle = useRef<{ id: string; to: number; dy: number } | null>(null)
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

  const rows = () => [...(list.current?.children ?? [])] as HTMLElement[]
  const show = () => {
    const d = drag.current
    if (!d) return
    rows().forEach((row, i) => {
      if (i === d.from) {
        row.style.transition = 'none'
        row.style.transform = `translateY(${d.dy}px) scale(1.03)`
        return
      }
      // a row between where the held one was and where it is now steps one place towards the gap
      const shift = d.from < d.to && i > d.from && i <= d.to ? -d.h : d.from > d.to && i < d.from && i >= d.to ? d.h : 0
      row.style.transition = calm() ? 'none' : 'transform 200ms cubic-bezier(0.2, 0.85, 0.25, 1)'
      row.style.transform = shift ? `translateY(${shift}px)` : ''
    })
  }

  useLayoutEffect(() => {
    // a redraw while a row is held keeps the rows where the drag put them
    if (drag.current) return show()
    const s = settle.current
    // after the drop, wait for the new order to come from the data before letting the rows go
    if (!s || exercises.findIndex((e) => e.we.id === s.id) !== s.to) return
    settle.current = null
    rows().forEach((row) => {
      row.style.transition = 'none'
      row.style.transform = ''
    })
    if (calm()) return
    const row = rows().find((r) => r.dataset.id === s.id)
    if (!row) return
    row.style.transform = `translateY(${s.dy}px) scale(1.03)`
    void row.offsetWidth
    row.style.transition = 'transform 260ms cubic-bezier(0.3, 1.3, 0.5, 1)'
    row.style.transform = ''
  })

  const done = () => {
    const d = drag.current
    drag.current = null
    setHeld(null)
    if (!d) return
    if (d.to === d.from) {
      // put back where it was: nothing changes in the data
      rows().forEach((row) => {
        row.style.transition = calm() ? 'none' : 'transform 260ms cubic-bezier(0.3, 1.3, 0.5, 1)'
        row.style.transform = ''
      })
      return
    }
    settle.current = { id: d.id, to: d.to, dy: d.dy - (d.to - d.from) * d.h }
    void moveExerciseTo(d.id, d.to)
  }

  return (
    <ul ref={list} className="mb-3 rounded-lg bg-surface-2">
      {exercises.map((e, i) => (
        <li
          key={e.we.id}
          data-id={e.we.id}
          className={['relative flex items-center gap-1 border-b border-border bg-surface-2 pl-1 pr-3 first:rounded-t-lg last:rounded-b-lg last:border-b-0', held === e.we.id ? 'z-10 rounded-md shadow-pop' : ''].join(' ')}
        >
          <span
            aria-hidden
            data-no-sheet-drag
            className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-muted active:cursor-grabbing"
            onPointerDown={(ev) => {
              const row = ev.currentTarget.parentElement!
              const next = row.nextElementSibling ?? row.previousElementSibling
              const h = next ? Math.abs(next.getBoundingClientRect().top - row.getBoundingClientRect().top) : row.offsetHeight
              drag.current = { id: e.we.id, from: i, to: i, y0: ev.clientY, h, dy: 0 }
              ev.currentTarget.setPointerCapture(ev.pointerId)
              setHeld(e.we.id)
              tap()
              show()
            }}
            onPointerMove={(ev) => {
              const d = drag.current
              if (!d) return
              // the row stays inside the list
              d.dy = Math.max(-d.from * d.h, Math.min((exercises.length - 1 - d.from) * d.h, ev.clientY - d.y0))
              const to = d.from + Math.round(d.dy / d.h)
              if (to !== d.to) {
                d.to = to
                tap()
              }
              show()
            }}
            onPointerUp={done}
            onPointerCancel={done}
          >
            <GripVertical className="size-5" />
          </span>
          <span className="min-w-0 flex-1 truncate py-3 font-medium">{exName(e.exercise.name)}</span>
          <Button variant="ghost" size="icon" disabled={i === 0} aria-label={t('Posunúť vyššie, ') + exName(e.exercise.name)} onClick={() => void moveExercise(e.we.id, -1)}>
            <ArrowUp className="size-5" aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" disabled={i === exercises.length - 1} aria-label={t('Posunúť nižšie, ') + exName(e.exercise.name)} onClick={() => void moveExercise(e.we.id, 1)}>
            <ArrowDown className="size-5" aria-hidden />
          </Button>
        </li>
      ))}
    </ul>
  )
}
