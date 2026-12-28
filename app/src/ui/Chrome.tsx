import { Check, ChevronDown, ChevronUp, Lock } from 'lucide-react'
import { Helmet, Helmets, Halter, Scroll, Temple } from './icons'
import { FlipName } from './Roll'
import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useIsCoach } from '../lib/role'
import { t } from '../i18n'
import { useApproval } from '../sync/approval'
import { formatClock } from './Workout'

export type Tab = 'home' | 'workout' | 'history' | 'clients' | 'profile'

export const tabs: { id: Tab; label: string; Icon: typeof Scroll }[] = [
  { id: 'home', label: 'Prehľad', Icon: Temple },
  { id: 'workout', label: 'Tréning', Icon: Halter },
  { id: 'history', label: 'História', Icon: Scroll },
  { id: 'clients', label: 'Klienti', Icon: Helmets },
  { id: 'profile', label: 'Profil', Icon: Helmet },
]

/** The tabs this account sees: a client-less account has no Klienti. */
export function useTabs() {
  const coach = useIsCoach()
  return coach ? tabs : tabs.filter((x) => x.id !== 'clients')
}

export function TabBar({ current, onChange }: { current: Tab; onChange: (t: Tab) => void }) {
  const shown = useTabs()
  const waiting = useApproval().pending
  const index = shown.findIndex((s) => s.id === current)
  // how far the pill travels this time: a longer way stretches it more
  const last = useRef(index)
  const hops = Math.abs(index - last.current)
  useEffect(() => {
    last.current = index
  }, [index])
  return (
    <>
    {/* Under the floating bar (and the strip or rest bar above it) the page dims a little towards the bottom edge. */}
    <div aria-hidden className="tab-scrim no-print pointer-events-none fixed inset-x-0 bottom-0 z-[9] lg:hidden" />
    <nav
      aria-label={t('Hlavná navigácia')}
      // floats above the bottom edge; what scrolls under it shows through blurred, so the icons stay readable
      className="no-print fixed inset-x-4 z-10 mx-auto max-w-[400px] glass rounded-pill lg:hidden"
      style={{ bottom: 'var(--tabbar-gap)' }}
    >
      <ul className="relative flex h-[60px] items-stretch px-1.5">
        {index >= 0 && (
          // one pill for the open tab, sliding under the icons (they are drawn above it)
          <li
            aria-hidden
            className="tab-slide pointer-events-none absolute inset-y-0 left-1.5 flex items-center justify-center"
            style={{ width: `calc((100% - 0.75rem) / ${shown.length})`, transform: `translateX(${index * 100}%)` }}
          >
            <span
              key={index}
              className={['tab-pill h-11 w-full max-w-[60px] rounded-pill', hops > 0 ? 'tab-liquid' : ''].join(' ')}
              style={{ '--stretch': String(1 + Math.min(hops, 3) * 0.18) } as CSSProperties}
            />
          </li>
        )}
        {shown.map(({ id, label, Icon }) => {
          const on = id === current
          return (
            <li key={id} className="relative min-w-0 flex-1">
              <button
                type="button"
                aria-current={on ? 'page' : undefined}
                aria-label={t(label)}
                title={t(label)}
                onClick={() => onChange(id)}
                className={[
                  'group flex h-full w-full items-center justify-center outline-none transition-colors',
                  on ? 'text-accent-text' : 'text-muted hover:text-text focus-visible:text-accent-text',
                ].join(' ')}
              >
                {/* icons only: the open tab sits in the sliding pill so it reads without a label */}
                <span className="relative flex h-11 w-full max-w-[60px] items-center justify-center">
                <Icon
                  className="tab-icon size-[26px] transition-transform group-active:scale-90"
                  strokeWidth={on ? 2.25 : 1.75}
                  aria-hidden
                />
                {id === 'profile' && waiting > 0 && (
                  <span className="absolute right-3 top-1.5 size-2.5 rounded-pill bg-danger ring-2 ring-bg" role="img" aria-label={t('Čaká na schválenie: {n}', { n: waiting })} />
                )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
    </>
  )
}

/** Header control that shows whose data every screen is showing. */
export function ClientSwitcher({
  name,
  locked,
  single,
  onOpen,
}: {
  name: string
  locked?: boolean
  single?: boolean
  onOpen: () => void
}) {
  if (single) return <p className="text-lg font-semibold"><FlipName name={name} /></p>
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      disabled={locked}
      onClick={onOpen}
      className="flex min-h-11 items-center gap-1.5 rounded-md border border-border-input px-4 text-base font-semibold disabled:opacity-70"
    >
      {locked && <Lock className="size-4 text-muted" aria-hidden />}
      <FlipName name={name} />
      {!locked && <ChevronDown className="size-4 text-muted" aria-hidden />}
      {locked && <span className="sr-only">{' '}{t('(zamknuté počas tréningu)')}</span>}
    </button>
  )
}

/** Always names the client, so a set can never be logged for the wrong person. */
/** What the running workout is up to, for the strip above the tab bar. */
export interface WorkoutDockInfo {
  /** the exercise being done now (the first one with a set left), or null before any is added */
  exercise: string | null
  /** 1-based number of that set and how many the exercise has */
  set: number
  sets: number
  /** ticked sets of the whole workout, and all of them */
  done: number
  total: number
  /** no set ticked for a long time: probably nobody ended it */
  forgotten?: boolean
}

/** The running workout, docked above the tab bar on every other screen: what is next, the time, the rest. Tap to go back. */
export function WorkoutDock({
  info,
  client,
  startedAt,
  restEndsAt,
  onOpen,
}: {
  info: WorkoutDockInfo
  /** a coach's client, shown under the exercise; empty for the account's own workout */
  client: string
  startedAt: number
  restEndsAt: number | null
  onOpen: () => void
}) {
  const now = Date.now()
  const resting = restEndsAt != null && restEndsAt > now
  // for a moment after the rest ends the strip says so, like the bar on the workout screen
  const restOver = restEndsAt != null && !resting && now - restEndsAt < 3000
  const line = info.exercise == null ? t('Zatiaľ bez cvikov') : info.set > info.sets ? t('Všetky série hotové') : t('{exercise} · séria {n}/{of}', { exercise: info.exercise, n: info.set, of: info.sets })
  const sub = resting ? t('Oddych {time}', { time: formatClock(Math.ceil((restEndsAt - now) / 1000)) }) : restOver ? t('Oddych skončil') : info.forgotten ? t('Stále beží. Nezabudni ho ukončiť.') : client
  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative flex min-h-14 w-full items-center gap-3 overflow-hidden glass glass-text rounded-float py-2 pl-4 pr-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-text"
    >
      <span aria-hidden className={['size-2 shrink-0 rounded-pill bg-accent', resting ? 'animate-pulse' : ''].join(' ')} />
      <span className="min-w-0 flex-1">
        {/* read out with what is on it, so a screen reader hears the exercise and the rest too */}
        <span className="sr-only">{t('Späť do prebiehajúceho tréningu')}: </span>
        <span className="block truncate text-sm font-semibold">{line}</span>
        {sub && <span className={['block truncate text-xs', resting || restOver ? 'tnum font-semibold text-text' : info.forgotten ? 'font-semibold text-warning' : 'text-muted'].join(' ')}>{sub}</span>}
      </span>
      <span className="tnum shrink-0 text-base font-semibold">{formatClock((now - startedAt) / 1000)}</span>
      <ChevronUp className="size-5 shrink-0 text-muted" aria-hidden />
      {/* how much of the workout is ticked: a thin line along the bottom edge */}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left bg-accent-line transition-transform duration-300 ease-out" style={{ transform: `scaleX(${info.total ? info.done / info.total : 0})` }} />
    </button>
  )
}

export function EmptyState({ icon, text, action }: { icon: ReactNode; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-8 text-center">
      <div className="text-muted" aria-hidden>
        {icon}
      </div>
      <p className="max-w-xs text-base text-muted">{text}</p>
      {action}
    </div>
  )
}

/** Short message that screen readers announce politely. Parent decides when to clear it. An action (for example "undo") is a button beside it. */
/**
 * A short note above the tab bar. `done` adds a tick, for a confirmation ("Uložené"). When the message goes, the note
 * slides away instead of vanishing, so it keeps the last text while it leaves.
 */
export function Toast({ message, action, done = false }: { message: string | null; action?: { label: string; onClick: () => void }; done?: boolean }) {
  const [last, setLast] = useState<{ message: string; done: boolean } | null>(null)
  if (message && (last?.message !== message || last.done !== done)) setLast({ message, done })
  const leaving = !message && last != null
  const shown = message ? { message, done } : last
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 z-20 flex justify-center px-4"
      // just above the tab bar, and above the workout strip or rest bar when one is there
      style={{ left: 'var(--side-w)', bottom: 'calc(var(--tabbar-h) + var(--safe-bottom) + var(--rest-h, 0px) + 12px)' }}
    >
      {shown && (
        <p
          className={['raised flex items-center gap-2.5 rounded-md py-2 text-sm font-medium text-text', leaving ? 'toast-out' : 'rise-in', shown.done ? 'pl-2' : 'pl-4', action && !leaving ? 'pr-2' : 'pr-4'].join(' ')}
          onAnimationEnd={(e) => {
            if (leaving && e.target === e.currentTarget) setLast(null)
          }}
        >
          {shown.done && (
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent" aria-hidden>
              <Check className="size-4" strokeWidth={3} />
            </span>
          )}
          <span className="py-0.5">{shown.message}</span>
          {action && !leaving && (
            <button type="button" onClick={action.onClick} className="pointer-events-auto -my-2 min-h-11 shrink-0 rounded-md px-3 font-semibold text-accent-text underline-offset-2 active:underline">
              {action.label}
            </button>
          )}
        </p>
      )}
    </div>
  )
}

let scrollLocks = 0

/** Freezes the page behind an open sheet, so a swipe on the sheet or its dim backdrop cannot scroll the screen under it. */
function lockPageScroll() {
  if (scrollLocks++ > 0) return
  const root = document.documentElement
  // a classic scrollbar (desktop) disappears with the lock: keep its width so nothing shifts
  // (where the page keeps room for it anyway, see scrollbar-gutter in tokens.css, there is nothing to make up for)
  const gap = getComputedStyle(root).scrollbarGutter === 'stable' ? 0 : window.innerWidth - root.clientWidth
  root.style.overflow = 'hidden'
  document.body.style.overflow = 'hidden'
  if (gap > 0) root.style.paddingRight = gap + 'px'
}

function unlockPageScroll() {
  if (--scrollLocks > 0) return
  const root = document.documentElement
  root.style.overflow = ''
  root.style.paddingRight = ''
  document.body.style.overflow = ''
}

const SPRING = 'transform 420ms cubic-bezier(0.3, 1.35, 0.5, 1)'

/**
 * Pulling an open sheet down with a finger or the mouse, from anywhere on it. It starts once the move is clearly
 * downwards (or upwards, where it gives a little like rubber) and not where the move means something else: a field,
 * a list that scrolls by itself (a wheel picker), or a sheet whose own content is scrolled down. Returns the clean-up.
 */
function sheetDrag(d: HTMLDialogElement, close: () => void): () => void {
  type G = { x0: number; y0: number; on: boolean; off: number; trail: [number, number][]; mouse: boolean }
  let g: G | null = null
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

  const allowed = (target: EventTarget | null) => {
    const el = target instanceof Element ? target : null
    if (!el || !d.contains(el)) return false
    if (el.closest('input, textarea, select, [contenteditable="true"], [data-no-sheet-drag]')) return false
    for (let n: Element | null = el; n && n !== d; n = n.parentElement) {
      const oy = getComputedStyle(n).overflowY
      if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return false
    }
    return true
  }
  const place = (off: number, how = 'none') => {
    d.style.transition = how
    d.style.transform = off ? 'translateY(' + off + 'px)' : ''
    // where the closing slide starts from, when the pull ends in closing
    d.style.setProperty('--drag', off > 0 ? 'translateY(' + off + 'px)' : 'none')
    // the handle stretches a little as the sheet is pulled, and springs back on release
    d.style.setProperty('--pull', String(Math.min(Math.max(off, 0), 120) / 120))
    d.style.setProperty('--fade', String(1 - Math.min(Math.max(off, 0) / d.offsetHeight, 1)))
  }
  const begin = (x: number, y: number, t: number, target: EventTarget | null, mouse: boolean) => {
    // on the handle a drag is always meant; elsewhere only where nothing else takes the move
    const grip = target instanceof Element && target.closest('.sheet-grip') != null
    g = grip || allowed(target) ? { x0: x, y0: y, on: grip, off: 0, trail: [[t, y]], mouse } : null
  }
  /** True when this move is the sheet's: the caller then keeps it from scrolling or clicking anything. */
  const move = (x: number, y: number, t: number): boolean => {
    if (!g) return false
    const dy = y - g.y0
    if (!g.on) {
      if (Math.abs(dy) < 8 && Math.abs(x - g.x0) < 8) return false
      // sideways, or up in a sheet that scrolls (it scrolls instead): not a pull
      if (Math.abs(dy) <= Math.abs(x - g.x0) || (dy < 0 && d.scrollHeight > d.clientHeight + 1) || d.scrollTop > 0) {
        g = null
        return false
      }
      g.on = true
    }
    g.off = dy >= 0 ? dy : -18 * (1 - Math.exp(dy / 60))
    place(g.off)
    g.trail.push([t, y])
    if (g.trail.length > 5) g.trail.shift()
    return true
  }
  const end = (): boolean => {
    const was = g
    g = null
    if (!was?.on) return false
    const [t0, y0] = was.trail[0]
    const [t1, y1] = was.trail[was.trail.length - 1]
    const speed = t1 > t0 ? (y1 - y0) / (t1 - t0) : 0 // px per ms
    if (was.off > 20 && (was.off > d.offsetHeight * 0.35 || speed > 0.6)) {
      d.style.transition = ''
      close()
    } else {
      place(0, calm() ? 'none' : SPRING)
    }
    return true
  }

  // a touch: native listeners, so the move can be kept from scrolling (touchmove must not be passive)
  const ts = (e: TouchEvent) => {
    if (e.touches.length === 1) begin(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp, e.target, false)
  }
  const tm = (e: TouchEvent) => {
    if (g && !g.mouse && move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp) && e.cancelable) e.preventDefault()
  }
  const te = () => {
    if (g && !g.mouse) end()
  }
  // the mouse (and a pen): pointer events
  const pd = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || e.button !== 0) return
    begin(e.clientX, e.clientY, e.timeStamp, e.target, true)
  }
  const pm = (e: PointerEvent) => {
    if (g?.mouse && move(e.clientX, e.clientY, e.timeStamp)) e.preventDefault()
  }
  const pu = () => {
    if (!g?.mouse) return
    if (!end()) return
    // a pull that ended over a button is not a click on it (the click comes right after the release, if at all)
    const stop = (e: MouseEvent) => {
      e.stopPropagation()
      e.preventDefault()
    }
    window.addEventListener('click', stop, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', stop, true), 0)
  }
  d.addEventListener('touchstart', ts, { passive: true })
  d.addEventListener('touchmove', tm, { passive: false })
  d.addEventListener('touchend', te)
  d.addEventListener('touchcancel', te)
  d.addEventListener('pointerdown', pd)
  window.addEventListener('pointermove', pm)
  window.addEventListener('pointerup', pu)
  return () => {
    d.removeEventListener('touchstart', ts)
    d.removeEventListener('touchmove', tm)
    d.removeEventListener('touchend', te)
    d.removeEventListener('touchcancel', te)
    d.removeEventListener('pointerdown', pd)
    window.removeEventListener('pointermove', pm)
    window.removeEventListener('pointerup', pu)
  }
}

/** Bottom sheet on the native <dialog>: focus trap, Esc and the back gesture come for free. */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  // Every sheet on a screen stays in the page, so each needs its own id for the dialog's name
  const titleId = useId()
  const titleRef = useRef<HTMLHeadingElement>(null)
  // The dialog's close event fires after the fact. When the parent closed the sheet itself (for example to
  // show another sheet in its place), telling the parent again would undo what it just did.
  const openNow = useRef(open)
  openNow.current = open
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open) {
      d.classList.remove('closing')
      d.style.transform = ''
      d.style.transition = ''
      d.style.removeProperty('--drag')
      d.style.removeProperty('--fade')
      if (!d.open) {
        d.showModal()
        // showModal puts the focus on the first field or button, which then wears a focus ring and on a phone can
        // pop the keyboard. Start on the title instead: nothing is marked, and Tab still moves into the form.
        titleRef.current?.focus({ preventScroll: true })
      }
      return
    }
    if (!d.open) return
    // slide down first, then close; with reduced motion there is nothing to wait for
    d.classList.add('closing')
    const done = () => {
      d.classList.remove('closing')
      d.style.transform = ''
      d.style.removeProperty('--drag')
      d.style.removeProperty('--pull')
      d.style.removeProperty('--fade')
      if (!openNow.current && d.open) d.close()
    }
    if (getComputedStyle(d).animationName === 'none') return done()
    const end = (e: Event) => {
      if (e.target === d) done()
    }
    d.addEventListener('animationend', end)
    return () => d.removeEventListener('animationend', end)
  }, [open])
  useEffect(() => {
    if (!open) return
    lockPageScroll()
    return unlockPageScroll
  }, [open])
  // The sheet can be pulled down from anywhere on it (lib: sheetDrag): it follows the finger, closes when pulled far or
  // flicked, and otherwise springs back
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })
  useEffect(() => {
    const d = ref.current
    if (!d || !open) return
    return sheetDrag(d, () => onCloseRef.current())
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={() => {
        if (openNow.current) onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className="sheet m-0 mt-auto mb-0 w-full max-w-none rounded-t-sheet border-t border-border bg-surface p-4 text-text shadow-pop backdrop:bg-black/70 lg:m-auto lg:max-w-[560px] lg:rounded-sheet lg:border lg:p-6"
      style={{ paddingBottom: 'calc(1rem + var(--safe-bottom))' }}
    >
      <div className="mx-auto max-w-[560px]">
        <div className="sheet-grip -mt-4 mb-1 flex lg:hidden h-8 cursor-grab touch-none items-center justify-center pt-4" aria-hidden>
          <div className="sheet-handle h-1 rounded-pill bg-border" />
        </div>
        <h2 id={titleId} ref={titleRef} tabIndex={-1} className="mb-4 text-lg font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  )
}
