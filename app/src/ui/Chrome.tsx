import { ChevronDown, Dumbbell, History, LayoutDashboard, Lock, User, Users } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useIsCoach } from '../lib/role'
import { t } from '../i18n'
import { useApproval } from '../sync/approval'

export type Tab = 'home' | 'workout' | 'history' | 'clients' | 'profile'

export const tabs: { id: Tab; label: string; Icon: typeof History }[] = [
  { id: 'home', label: 'Prehľad', Icon: LayoutDashboard },
  { id: 'workout', label: 'Tréning', Icon: Dumbbell },
  { id: 'history', label: 'História', Icon: History },
  { id: 'clients', label: 'Klienti', Icon: Users },
  { id: 'profile', label: 'Profil', Icon: User },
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
    <nav
      aria-label={t('Hlavná navigácia')}
      // floats above the bottom edge; what scrolls under it shows through blurred, so the icons stay readable
      className="no-print fixed inset-x-4 z-10 mx-auto max-w-[400px] rounded-pill border border-border/70 bg-bg/95 shadow-card supports-[backdrop-filter]:bg-bg/65 supports-[backdrop-filter]:backdrop-blur-xl supports-[backdrop-filter]:backdrop-saturate-150 lg:hidden"
      style={{ bottom: 'calc(var(--safe-bottom) + 12px)' }}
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
              className={['tab-glass h-10 w-14 rounded-pill', hops > 0 ? 'tab-liquid' : ''].join(' ')}
              style={{ '--stretch': String(1 + Math.min(hops, 3) * 0.18) } as CSSProperties}
            />
          </li>
        )}
        {shown.map(({ id, label, Icon }) => {
          const on = id === current
          return (
            <li key={id} className="relative flex-1">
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
                <span className="relative flex h-10 w-14 items-center justify-center">
                <Icon
                  className="tab-icon size-6 transition-transform group-active:scale-90"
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
  if (single) return <p className="text-lg font-semibold">{name}</p>
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      disabled={locked}
      onClick={onOpen}
      className="flex min-h-11 items-center gap-1.5 rounded-md bg-surface-2 px-4 text-base font-semibold disabled:opacity-70"
    >
      {locked && <Lock className="size-4 text-muted" aria-hidden />}
      {name}
      {!locked && <ChevronDown className="size-4 text-muted" aria-hidden />}
      {locked && <span className="sr-only">{' '}{t('(zamknuté počas tréningu)')}</span>}
    </button>
  )
}

/** Always names the client, so a set can never be logged for the wrong person. */
export function ActiveWorkoutBanner({ client, elapsed }: { client: string; elapsed: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-2 border-l-2 border-accent bg-surface px-3 text-sm font-semibold">
      <span className="min-w-0 truncate">{t('Tréning: {client}', { client })}</span>
      <span className="tnum" role="timer" aria-label={t('Uplynutý čas')}>
        {elapsed}
      </span>
    </div>
  )
}

export function EmptyState({ icon, text, action }: { icon: ReactNode; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg bg-surface px-4 py-8 text-center">
      <div className="text-muted" aria-hidden>
        {icon}
      </div>
      <p className="max-w-xs text-base text-muted">{text}</p>
      {action}
    </div>
  )
}

/** Short message that screen readers announce politely. Parent decides when to clear it. An action (for example "undo") is a button beside it. */
export function Toast({ message, action }: { message: string | null; action?: { label: string; onClick: () => void } }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 z-20 flex justify-center px-4"
      style={{ left: 'var(--side-w)', bottom: 'calc(var(--tabbar-h) + var(--safe-bottom) + 80px)' }}
    >
      {message && (
        <p className="rise-in flex items-center gap-4 rounded-md bg-text py-3 pl-4 pr-3 text-sm font-medium text-bg shadow-pop">
          <span>{message}</span>
          {action && (
            <button type="button" onClick={action.onClick} className="pointer-events-auto -my-2 min-h-11 shrink-0 rounded-sm px-3 font-bold uppercase tracking-wide underline-offset-2 active:underline">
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
  const gap = window.innerWidth - root.clientWidth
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
      if (!d.open) d.showModal()
      return
    }
    if (!d.open) return
    // slide down first, then close; with reduced motion there is nothing to wait for
    d.classList.add('closing')
    const done = () => {
      d.classList.remove('closing')
      d.style.transform = ''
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
  // Pull the sheet down by its handle to close it
  const drag = useRef<{ y: number; id: number } | null>(null)
  const pull = (dy: number) => {
    const d = ref.current
    if (d) d.style.setProperty('--drag', dy > 0 ? 'translateY(' + dy + 'px)' : 'none')
    if (d) d.style.transform = dy > 0 ? 'translateY(' + dy + 'px)' : ''
  }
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
      className="sheet m-0 mt-auto mb-0 w-full max-w-none rounded-t-sheet bg-surface p-4 text-text shadow-pop backdrop:bg-black/50"
      style={{ paddingBottom: 'calc(1rem + var(--safe-bottom))' }}
    >
      <div className="mx-auto max-w-[560px]">
        <div
          className="-mt-4 mb-1 flex h-8 cursor-grab touch-none items-center justify-center pt-4"
          aria-hidden
          onPointerDown={(e) => {
            drag.current = { y: e.clientY, id: e.pointerId }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (drag.current) pull(e.clientY - drag.current.y)
          }}
          onPointerUp={(e) => {
            const d = drag.current
            drag.current = null
            if (!d) return
            if (e.clientY - d.y > 90) onClose()
            else pull(0)
          }}
          onPointerCancel={() => {
            drag.current = null
            pull(0)
          }}
        >
          <div className="h-1 w-10 rounded-pill bg-border" />
        </div>
        <h2 id={titleId} className="mb-3 text-lg font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  )
}
