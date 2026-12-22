import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { stretch, useHops } from './glide'

export interface TabOption<T extends string> {
  value: T
  label: string
}

// The last tab change, so the panel that shows next knows to slide in, and from which side. A panel can be a new
// element or the same one with other content, so it cannot tell from its own life alone.
let lastMove = { at: -Infinity, dir: 1 }

/** Sections of one screen as tabs across the full width. Pair each with a panel from `TabPanel`. */
export function Tabs<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: TabOption<T>[]; onChange: (v: T) => void }) {
  const index = options.findIndex((x) => x.value === value)
  const { hops, moved } = useHops(index)
  const go = (next: T) => {
    const to = options.findIndex((x) => x.value === next)
    if (to !== index) lastMove = { at: performance.now(), dir: to > index ? 1 : -1 }
    onChange(next)
  }
  return (
    <div role="tablist" aria-label={label} className="relative flex border-b border-border">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            id={'tab-' + o.value}
            aria-selected={on}
            aria-controls={'panel-' + o.value}
            tabIndex={on ? 0 : -1}
            onClick={() => go(o.value)}
            onKeyDown={(e) => {
              const next = e.key === 'ArrowRight' ? options[(index + 1) % options.length] : e.key === 'ArrowLeft' ? options[(index - 1 + options.length) % options.length] : null
              if (!next) return
              e.preventDefault()
              go(next.value)
              document.getElementById('tab-' + next.value)?.focus()
            }}
            className={['-mb-px min-h-11 flex-1 border-b-2 border-transparent px-2 text-sm font-semibold transition-colors', on ? 'text-text' : 'text-muted'].join(' ')}
          >
            {o.label}
          </button>
        )
      })}
      {index >= 0 && (
        // one underline that glides to the open tab, like the tab bar's pill
        <span
          aria-hidden
          data-indicator
          className={['pointer-events-none absolute -bottom-px left-0 h-0.5', moved ? 'tab-slide' : ''].join(' ')}
          style={{ width: `${100 / options.length}%`, transform: `translateX(${index * 100}%)` }}
        >
          <span key={index} className={['block h-full w-full bg-accent-line', hops > 0 ? 'tab-liquid' : ''].join(' ')} style={stretch(hops)} />
        </span>
      )}
    </div>
  )
}

export function TabPanel({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // right after a tab change the new content slides in from the side of the tab that was tapped
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || performance.now() - lastMove.at > 400 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.animate([{ opacity: 0, transform: `translateX(${lastMove.dir * 16}px)` }, { opacity: 1, transform: 'none' }], {
      duration: 200,
      easing: 'cubic-bezier(.2, .8, .2, 1)',
    })
  }, [id])
  return (
    <div ref={ref} role="tabpanel" id={'panel-' + id} aria-labelledby={'tab-' + id} className="mt-4">
      {children}
    </div>
  )
}
