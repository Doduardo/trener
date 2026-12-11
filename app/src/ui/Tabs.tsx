import type { ReactNode } from 'react'

export interface TabOption<T extends string> {
  value: T
  label: string
}

/** Sections of one screen as tabs across the full width. Pair each with a panel from `TabPanel`. */
export function Tabs<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: TabOption<T>[]; onChange: (v: T) => void }) {
  return (
    <div role="tablist" aria-label={label} className="flex rounded-md bg-surface-2 p-1">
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
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const i = options.findIndex((x) => x.value === value)
              const next = e.key === 'ArrowRight' ? options[(i + 1) % options.length] : e.key === 'ArrowLeft' ? options[(i - 1 + options.length) % options.length] : null
              if (!next) return
              e.preventDefault()
              onChange(next.value)
              document.getElementById('tab-' + next.value)?.focus()
            }}
            className={['min-h-10 flex-1 rounded-sm px-2 text-sm font-semibold transition', on ? 'bg-surface text-text shadow-card' : 'text-muted'].join(' ')}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function TabPanel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={'panel-' + id} aria-labelledby={'tab-' + id} className="mt-4">
      {children}
    </div>
  )
}
