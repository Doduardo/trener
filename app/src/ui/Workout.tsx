import { Check, MoreHorizontal, Pause, Play, Plus, SkipForward, StickyNote, Timer, TimerOff, Trash2 } from 'lucide-react'
import { tap } from '../lib/device'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from './Button'
import { NumberInput } from './Inputs'
import type { Draft } from './Inputs'
import { fmtSetTime } from '../lib/format'
import { decimalMark, t } from '../i18n'
import { muscleLabel } from '../i18n/exercises'
import { MuscleIcon } from './MuscleIcon'
import { Roll } from './Roll'

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'pr' | 'accent' | 'success' | 'muted'
  children: ReactNode
}) {
  const tones = {
    neutral: 'bg-surface-2 text-text',
    pr: 'bg-pr-soft text-pr',
    accent: 'bg-accent-soft text-accent-text',
    success: 'bg-success-soft text-success',
    muted: 'bg-surface-2 text-muted',
  }
  return (
    <span className={['inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-semibold', tones[tone]].join(' ')}>
      {children}
    </span>
  )
}

export function PrBadge() {
  return (
    <span className="pr-tag">{t('PR')}</span>
  )
}

export type SetType = 'normal' | 'warm_up' | 'drop' | 'failure'
const typeLetter: Record<SetType, string> = { normal: '', warm_up: 'Z', drop: 'D', failure: 'F' }
const typeName: Record<SetType, string> = {
  normal: 'Séria',
  warm_up: 'Zahrievacia séria',
  drop: 'Drop séria',
  failure: 'Séria do zlyhania',
}

const typeChoice: Record<SetType, string> = { normal: 'Pracovná', warm_up: 'Zahrievacia', drop: 'Drop', failure: 'Do zlyhania' }
export const SET_TYPES: SetType[] = ['normal', 'warm_up', 'drop', 'failure']

/** Four choices in two columns, each a real radio so a screen reader announces the state. */
export function SetTypePicker({ value, onPick }: { value: SetType; onPick: (t: SetType) => void }) {
  return (
    <div role="radiogroup" aria-label={t('Typ série')} className="grid grid-cols-2 gap-2">
      {SET_TYPES.map((ty) => (
        <button
          key={ty}
          type="button"
          role="radio"
          aria-checked={ty === value}
          onClick={() => onPick(ty)}
          className={[
            'min-h-12 rounded-md px-2 text-base font-medium',
            ty === value ? 'bg-accent text-on-accent' : 'bg-surface-2 text-text',
          ].join(' ')}
        >
          {t(typeChoice[ty])}
        </button>
      ))}
    </div>
  )
}

/** One definition for the header and every row, so columns always line up.
 *  minmax(0,1fr) lets the Previous column shrink instead of pushing the others. */
const gridCols = (usesWeight: boolean, timed = false) =>
  timed && usesWeight
    ? 'grid-cols-[36px_minmax(0,1fr)_44px_minmax(0,1.2fr)_44px]' // no "last time" column: it goes on a line under the row
    : timed
    ? 'grid-cols-[36px_minmax(0,1fr)_44px_96px_44px]'
    : usesWeight
      ? 'grid-cols-[36px_minmax(0,1fr)_72px_72px_44px]'
      : 'grid-cols-[36px_minmax(0,1fr)_72px_44px]'

type SetRowProps = {
  position: number // 1-based number shown on the left
  type: SetType
  previous?: string // already formatted, for example "80×8"
  usesWeight: boolean
  unit: string
  weight: Draft
  reps: Draft
  /** Set for exercises measured in time: replaces the reps field. Text like 1:30. */
  time?: Draft
  weightPlaceholder?: string
  repsPlaceholder?: string
  timePlaceholder?: string
  rpe?: number | null
  invalid?: 'weight' | 'reps' | 'time' | null
  /** Counts failed attempts to finish the set, so the field shakes again each time. */
  invalidTick?: number
  /** The row was added just now (or brought back): it unfolds instead of appearing. */
  enter?: boolean
  /** The row is being removed: it folds away, so the rows below slide up instead of jumping. */
  leaving?: boolean
  done: boolean
  pr?: boolean
  onToggle: () => void
  onMenu?: () => void
  /** Shows a delete button under the row when it is swiped to the left. */
  onRemove?: () => void
  /** Timed sets: a stopwatch (start time while it runs, null when stopped). */
  timer?: { startedAt: number | null; onStart: () => void; onStop: () => void }
  /** The set's id, on the row element, so the screen can find the next set. */
  setId?: string
}

const SWIPE_OPEN = 88 // px the row slides to show the delete button
const SWIPE_DELETE = 0.55 // a swipe past this share of the row deletes the set when it is let go

export function SetRow({
  position,
  type,
  previous,
  usesWeight,
  unit,
  weight,
  reps,
  time,
  weightPlaceholder,
  repsPlaceholder,
  timePlaceholder,
  rpe,
  invalid,
  invalidTick,
  enter,
  leaving,
  done,
  pr,
  onToggle,
  onMenu,
  setId,
  onRemove,
  timer,
}: SetRowProps) {
  const running = timer?.startedAt != null
  useTick(1000, running)
  const label = t(typeName[type]) + ' ' + position
  const letter = typeLetter[type]

  // Swipe to the left: the row slides aside and a delete button shows under it. Vertical scrolling is left alone.
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [popped, setPopped] = useState(false)
  // a swipe past most of the row deletes the set on release, with no tap on the button
  const [armed, setArmed] = useState(false)
  // the drag keeps its own "far enough", so a quick let-go decides by the finger, not by a redraw that has not happened yet
  const drag = useRef<{ x: number; y: number; from: number; active: boolean; width: number; far: boolean } | null>(null)
  const open = offset <= -SWIPE_OPEN / 2
  const justDragged = useRef(false) // the click the browser sends after a drag must not close the row again

  function down(e: React.PointerEvent) {
    if (!onRemove || (e.pointerType === 'mouse' && e.button !== 0)) return
    drag.current = { x: e.clientX, y: e.clientY, from: offset, active: false, width: (e.currentTarget as HTMLElement).offsetWidth, far: false }
  }
  function move(e: React.PointerEvent) {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    if (!d.active) {
      if (Math.abs(e.clientY - d.y) > 10 && Math.abs(e.clientY - d.y) > Math.abs(dx)) return void (drag.current = null) // scrolling
      if (Math.abs(dx) < 10) return
      d.active = true
      setDragging(true)
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    }
    const next = Math.max(-d.width, Math.min(0, d.from + dx))
    setOffset(next)
    const far = -next > d.width * SWIPE_DELETE
    if (far !== d.far) {
      d.far = far
      setArmed(far)
      if (far) tap()
    }
  }
  function up() {
    const d = drag.current
    drag.current = null
    if (!d?.active) return
    justDragged.current = true
    setTimeout(() => (justDragged.current = false), 0)
    setDragging(false)
    setArmed(false)
    if (d.far && onRemove) {
      setOffset(-d.width) // the row slides out of the way, then folds
      onRemove()
      return
    }
    setOffset((o) => (o <= -SWIPE_OPEN / 2 ? -SWIPE_OPEN : 0))
  }

  return (
    <div className={['set-box', enter ? 'set-unfold' : '', leaving ? 'set-fold' : ''].join(' ')} inert={leaving || undefined}>
    <div className="relative min-h-0 overflow-hidden">
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          aria-label={t('Odstrániť sériu ') + position}
          style={{ width: Math.max(SWIPE_OPEN, -offset), visibility: offset === 0 && !dragging ? 'hidden' : 'visible' }}
          className={['swipe-bin absolute inset-y-0 right-0 flex flex-col items-center justify-center gap-0.5 bg-danger text-xs font-semibold text-on-danger', armed ? 'swipe-armed' : ''].join(' ')}
        >
          <Trash2 className="size-5" aria-hidden />
          {t('Zmazať')}
        </button>
      )}
    <div
      role="group"
      aria-label={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClickCapture={(e) => {
        // a tap on an opened row only closes it
        if (open && !justDragged.current) {
          e.preventDefault()
          e.stopPropagation()
          setOffset(0)
        }
      }}
      style={{ transform: `translateX(${offset}px)`, transition: dragging ? 'none' : 'transform 0.18s ease-out', touchAction: onRemove ? 'pan-y' : undefined }}
      data-done={done}
      data-set-id={setId}
      className={['set-row relative isolate grid min-h-[52px] items-center gap-2 rounded-none px-2', done && popped ? 'row-flash' : '', gridCols(usesWeight, !!time)].join(' ')}
    >
      <button
        type="button"
        onClick={onMenu}
        aria-label={label + t(', možnosti')}
        // 32 px to look at, 44 px to hit: the ring around it takes the tap too
        className="tnum relative flex size-8 items-center justify-center rounded-sm bg-surface-2 text-base font-bold text-text after:absolute after:-inset-1.5"
      >
        {letter || position}
      </button>
      {!(usesWeight && time) && (
        <span className="tnum truncate text-center text-sm text-faint" aria-label={previous ? t('Minule {previous}', { previous }) : t('Minule nič')}>
          {previous ?? '-'}
        </span>
      )}
      {usesWeight && (
        <NumberInput
          draft={weight}
          label={t('Váha, ') + label + ', ' + unit}
          placeholder={weightPlaceholder}
          done={done}
          invalid={invalid === 'weight'}
          shake={invalidTick}
        />
      )}
      {time && (timer ? (
        <button
          type="button"
          onClick={running ? timer.onStop : timer.onStart}
          aria-label={(running ? t('Pozastaviť časomieru, ') : t('Spustiť časomieru, ')) + label}
          className={[
            'flex size-11 items-center justify-center rounded-md',
            running ? 'border-2 border-accent text-accent-text' : 'bg-surface-2 text-text',
          ].join(' ')}
        >
          {running ? <Pause className="size-4 fill-current" aria-hidden /> : <Play className="size-4 fill-current" aria-hidden />}
        </button>
      ) : (
        <span />
      ))}
      {time ? (
        running ? (
          <span
            role="timer"
            aria-label={t('Časomiera, ') + label}
            className="tnum flex h-11 w-full items-center justify-center rounded-sm bg-surface-2 text-num font-semibold text-accent-text outline-2 outline-accent"
          >
            {fmtSetTime((Date.now() - timer!.startedAt!) / 1000)}
          </span>
        ) : (
          <NumberInput
            draft={time}
            kind="time"
            label={t('Čas, ') + label + t(', minúty a sekundy')}
            placeholder={timePlaceholder ?? '0:00'}
            done={done}
            invalid={invalid === 'time'}
            shake={invalidTick}
          />
        )
      ) : (
        <NumberInput
          draft={reps}
          kind="numeric"
          label={t('Opakovania, ') + label}
          placeholder={repsPlaceholder}
          done={done}
          invalid={invalid === 'reps'}
          shake={invalidTick}
        />
      )}
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={t('Hotovo, ') + label}
        onClick={() => {
          setPopped(true)
          onToggle()
        }}
        className={[
          'flex size-11 items-center justify-center rounded-md transition active:scale-90',
          done && popped ? 'flash-ok' : '',
          done ? 'bg-accent text-on-accent' : 'bg-surface-2 text-muted',
        ].join(' ')}
      >
        <Check key={String(done)} className={['size-5', done && popped ? 'pop-in check-draw' : ''].join(' ')} aria-hidden />
      </button>
      {usesWeight && time && previous && (
        <span className="tnum col-span-full -mt-1 mb-1 pl-9 text-xs text-faint">{t('Minule {previous}', { previous })}</span>
      )}
      {(pr || rpe != null) && (
        <span className="col-span-full -mt-1 mb-1 flex gap-1 pl-9">
          {pr && <PrBadge />}
          {rpe != null && <Badge tone="neutral">{t('RPE {p0}', { p0: String(rpe).replace('.', decimalMark()) })}</Badge>}
        </span>
      )}
    </div>
    </div>
    </div>
  )
}

export function ExerciseCard({
  name,
  muscle,
  note,
  usesWeight,
  timed,
  unit,
  children,
  onAddSet,
  onMenu,
  rest,
  onNote,
  superset,
  imageName,
  onDetail,
  index,
  anchor,
  done = false,
}: {
  name: string
  muscle?: string
  note?: string
  usesWeight: boolean
  timed?: boolean
  unit: string
  children: ReactNode
  onAddSet?: () => void
  onMenu?: () => void
  /** The rest chip under the name: what it says, and what happens on a tap. */
  rest?: { label: string; time: string | null; onClick: () => void }
  /** Opens the note of this exercise. */
  onNote?: () => void
  /** The name of the superset this exercise is in, for example "Superset A". */
  superset?: string
  /** The stored name of the exercise, to look up its picture, and what a tap on the picture or the name does. */
  imageName?: string
  onDetail?: () => void
  /** The place of the exercise in the workout, shown as 01, 02 ... */
  index?: number
  /** An id that finds this card on the screen again, for going back to it after a detail. */
  anchor?: string
  /** Every set of the exercise is ticked: a badge with a tick says so. */
  done?: boolean
}) {
  // the badge pops in only when the exercise is finished here, not when the screen opens on one that already was
  const [pops, setPops] = useState(!done)
  if (!done && !pops) setPops(true)
  return (
    <section data-anchor={anchor} className={['border-t border-border pt-5', superset ? 'border-l-2 border-l-accent pl-3' : ''].join(' ')}>
      <header className="mb-3 flex items-center justify-between gap-2">
        {(() => {
          const body = (
            <>
              {muscle && <MuscleIcon muscle={muscle} name={imageName} className="size-10" />}
              <div className="min-w-0">
                {index != null && <p className="meta tnum">{String(index).padStart(2, '0')} · {muscleLabel(muscle ?? '')}</p>}
                <h3 className="break-words text-[24px] font-bold uppercase leading-7">{name}</h3>
                {superset && <p className="text-xs font-semibold uppercase tracking-wide text-accent-text">{superset}</p>}
              </div>
            </>
          )
          return onDetail ? (
            <button type="button" onClick={onDetail} aria-label={t('Detail cviku, ') + name} className="flex min-w-0 items-center gap-3 text-left">
              {body}
            </button>
          ) : (
            <div className="flex min-w-0 items-center gap-3">{body}</div>
          )
        })()}
        {done && (
          <span role="img" aria-label={t('Cvik hotový')} className={['flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent', pops ? 'ex-done' : ''].join(' ')}>
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
            </svg>
          </span>
        )}
        <button
          type="button"
          onClick={onMenu}
          aria-label={t('Možnosti, ') + name}
          className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted"
        >
          <MoreHorizontal className="size-5" aria-hidden />
        </button>
      </header>
      {(rest || onNote) && (
        <div className="mb-4 flex flex-wrap gap-2">
          {rest && (
            <button type="button" onClick={rest.onClick} aria-label={rest.label} title={rest.label} className="tnum inline-flex min-h-11 items-center gap-2 rounded-sm bg-surface-2 px-3 text-base font-bold text-text">
              {rest.time == null ? <TimerOff className="size-5" aria-hidden /> : <Timer className="size-5" aria-hidden />}
              {rest.time}
            </button>
          )}
          {onNote && (
            <button type="button" onClick={onNote} aria-label={t('Poznámka')} title={t('Poznámka')} className={['inline-flex size-11 items-center justify-center rounded-sm bg-surface-2', note ? 'text-accent-text' : 'text-text'].join(' ')}>
              <StickyNote className="size-5" aria-hidden />
            </button>
          )}
        </div>
      )}
      {note && <p className="mb-3 text-sm text-muted">{note}</p>}
      <div className={['meta mb-2 grid gap-2 px-2 !text-faint', gridCols(usesWeight, timed)].join(' ')} aria-hidden>
        <span>{t('Séria')}</span>
        {!(usesWeight && timed) && <span className="text-center">{t('Minule')}</span>}
        {usesWeight && <span className="text-center">{unit}</span>}
        {timed && <span />}
        <span className="text-center">{timed ? t('Čas') : t('Opak.')}</span>
        <span />
      </div>
      <div className="flex flex-col gap-1.5">{children}</div>
      <Button variant="ghost" className="mt-3 w-full !justify-start" onClick={onAddSet}>
        <Plus className="size-4" aria-hidden />{' '}{t('Pridať sériu')}</Button>
    </section>
  )
}

export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? h + ':' + String(m).padStart(2, '0') + ':' + sec : m + ':' + sec
}

/** Re-render every `ms`. Display code reads the clock itself, so a frozen tab never shows a stale time. */
export function useTick(ms: number, enabled = true) {
  const [, force] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const id = setInterval(() => force((n) => n + 1), ms)
    return () => clearInterval(id)
  }, [ms, enabled])
}

/** The workout's running time. Ticks on its own, so the rest of the workout screen is not redrawn every second. */
export function ElapsedClock({ startedAt }: { startedAt: number }) {
  useTick(1000)
  return (
    <span role="timer" aria-label={t('Uplynutý čas')}>
      <Roll text={formatClock((Date.now() - startedAt) / 1000)} />
    </span>
  )
}

/**
 * Shows endsAt - now. Never counts ticks, so it stays right after the phone
 * was locked or the tab was frozen. The interval only forces a re-render.
 */
const REST_OVER_SHOWN_MS = 3000 // "Oddych skončil" stays this long, then the bar goes away by itself

/** What is left of the rest as a ring that empties clockwise, beside the clock: readable from the corner of the eye. */
function RestRing({ ratio }: { ratio: number }) {
  const r = 13
  const c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 32 32" className="relative -ml-2 mr-1 size-8 shrink-0 -rotate-90" aria-hidden>
      <circle cx="16" cy="16" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="3.5" />
      <circle
        cx="16"
        cy="16"
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - ratio)}
        className="transition-[stroke-dashoffset] duration-[250ms] ease-linear motion-reduce:transition-none"
      />
    </svg>
  )
}

/** The rest is over: the ring snaps shut and a tick draws in it. */
function RestDone() {
  return (
    <svg viewBox="0 0 32 32" className="rest-done relative -ml-2 mr-1 size-8 shrink-0" aria-hidden>
      <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="3.5" />
      <path d="M10 16.5l4 4 8-8.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
    </svg>
  )
}

export function RestTimerBar({
  endsAt,
  onAdd,
  onSkip,
}: {
  endsAt: number | null
  onAdd: (seconds: number) => void
  onSkip: () => void
}) {
  useTick(250, endsAt != null)
  // the whole time of this rest, for the thin line: a +15/-15 button moves it, a new rest starts it again
  const span = useRef<{ end: number | null; total: number }>({ end: null, total: 0 })
  if (endsAt != null && span.current.end !== endsAt) {
    const prevEnd = span.current.end
    const adjusted = prevEnd != null && prevEnd > Date.now() && Math.abs(endsAt - prevEnd) === 15000
    span.current = { end: endsAt, total: adjusted ? span.current.total + (endsAt - prevEnd) : endsAt - Date.now() }
  }
  const skip = useRef(onSkip)
  skip.current = onSkip
  useEffect(() => {
    if (endsAt == null) return
    const id = setTimeout(() => skip.current(), Math.max(0, endsAt + REST_OVER_SHOWN_MS - Date.now()))
    return () => clearTimeout(id)
  }, [endsAt])
  // a light tap with each of the last three seconds, along with the beat of the clock
  const beatNow = endsAt != null ? Math.ceil((endsAt - Date.now()) / 1000) : 0
  const lastBeat = beatNow > 0 && beatNow <= 3 ? beatNow : 0
  useEffect(() => {
    if (lastBeat > 0) tap()
  }, [lastBeat])
  if (endsAt == null) return null
  const left = (endsAt - Date.now()) / 1000
  const over = left <= 0
  const secs = Math.ceil(left)
  const ratio = over || span.current.total <= 0 ? 0 : Math.min(1, (left * 1000) / span.current.total)
  const ghost = over ? '!text-on-accent' : ''
  return (
    <div role="timer" aria-label={t('Časovač oddychu')} className={['glass relative flex min-h-14 items-center gap-1 overflow-hidden rounded-float pl-5 pr-1.5', over ? 'text-on-accent' : 'text-accent-text'].join(' ')}>
      {/* the rest is over: an accent layer fades in over the bar */}
      <span aria-hidden className="pointer-events-none absolute inset-0 bg-accent transition-opacity duration-[120ms] ease-out" style={{ opacity: over ? 1 : 0 }} />
      {/* what is left of the rest: a thin line that shortens towards the right */}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left bg-accent transition-transform duration-[250ms] ease-linear" style={{ transform: 'scaleX(' + ratio + ')' }} />
      {over ? <RestDone /> : <RestRing ratio={ratio} />}
      {/* the last three seconds beat once each, so the end is felt coming without watching the clock */}
      <span key={over ? 'over' : secs <= 3 ? secs : 'run'} className={['tnum relative inline-block text-xl font-bold', !over && secs <= 3 ? 'rest-beat' : ''].join(' ')}>
        {over ? t('Oddych skončil') : <Roll text={formatClock(secs)} />}
      </span>
      <span className="flex-1" />
      <Button variant="ghost" size="icon" className={'relative ' + ghost} aria-label={t('Skrátiť oddych o 15 sekúnd')} onClick={() => onAdd(-15)}>
        -15
      </Button>
      <Button variant="ghost" size="icon" className={'relative ' + ghost} aria-label={t('Predĺžiť oddych o 15 sekúnd')} onClick={() => onAdd(15)}>
        +15
      </Button>
      <Button variant="ghost" size="icon" className={'relative ' + ghost} aria-label={t('Preskočiť oddych')} onClick={onSkip}>
        <SkipForward className="size-5" aria-hidden />
      </Button>
    </div>
  )
}

export function RpePicker({ value, onPick }: { value?: number; onPick: (v: number) => void }) {
  const values = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]
  return (
    <div role="radiogroup" aria-label={t('RPE')} className="grid grid-cols-5 gap-2">
      {values.map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === value}
          onClick={() => onPick(v)}
          className={[
            'tnum min-h-11 rounded-md text-base font-semibold',
            v === value ? 'bg-accent text-on-accent' : 'bg-surface-2 text-text',
          ].join(' ')}
          style={{ boxShadow: 'inset 0 -4px 0 var(--rpe-' + Math.floor(v) + ')' }}
        >
          {String(v).replace('.', decimalMark())}
        </button>
      ))}
    </div>
  )
}
