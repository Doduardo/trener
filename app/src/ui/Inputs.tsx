import { AlertCircle } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { stretch, useHops } from './glide'
import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  label: string
  helper?: string
  error?: string
}

const fieldBase = 'w-full rounded-md border bg-surface px-3 text-base text-text placeholder:text-muted disabled:opacity-50'

function Note({ id, error, text }: { id: string; error?: string; text?: string }) {
  if (!text) return null
  return (
    <p id={id} className={['mt-1 flex items-center gap-1 text-sm', error ? 'text-danger-text' : 'text-muted'].join(' ')}>
      {error && <AlertCircle className="size-4 shrink-0" aria-hidden />}
      {text}
    </p>
  )
}

export function Field({ label, helper, error, className = '', ...rest }: FieldProps) {
  const id = useId()
  const note = error ?? helper
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? id + '-note' : undefined}
        className={[
          fieldBase,
          'h-11',
          error ? 'border-danger border-2' : 'border-border-input focus:border-accent focus:border-2',
        ].join(' ')}
        {...rest}
      />
      <Note id={id + '-note'} error={error} text={note} />
    </div>
  )
}

type AreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> & { label: string; helper?: string }

export function TextArea({ label, helper, className = '', ...rest }: AreaProps) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        aria-describedby={helper ? id + '-note' : undefined}
        className={[fieldBase, 'border-border-input py-2 focus:border-accent focus:border-2'].join(' ')}
        {...rest}
      />
      <Note id={id + '-note'} text={helper} />
    </div>
  )
}

/**
 * Text that is written to the database on every keystroke but keeps its own
 * copy while the input has focus. Without this a controlled input fed by an
 * async live query jumps its cursor to the end while you type.
 */
export function useDraft(value: string, commit: (text: string) => void) {
  const [text, setText] = useState(value)
  const focused = useRef(false)
  const latest = useRef(value)
  latest.current = value
  useEffect(() => {
    if (!focused.current) setText(value)
  }, [value])
  return {
    value: text,
    onChange: (t: string) => {
      setText(t)
      commit(t)
    },
    onFocus: () => {
      focused.current = true
    },
    onBlur: () => {
      focused.current = false
      setText(latest.current)
    },
  }
}

export type Draft = ReturnType<typeof useDraft>

type NumberProps = {
  draft: Draft
  label: string // spoken label, for example "Váha, séria 3, kg"
  kind?: 'decimal' | 'numeric' | 'time'
  placeholder?: string
  done?: boolean
  invalid?: boolean
  /** Changes on every failed attempt to finish the set; each change shakes the field once. */
  shake?: number
}

/** Keep only digits, plus one decimal separator for weights. A pasted "8x" becomes "8". */
export function sanitize(text: string, kind: 'decimal' | 'numeric' | 'time'): string {
  if (kind === 'numeric') return text.replace(/\D/g, '')
  if (kind === 'time') {
    const cleaned = text.replace(/[^\d:]/g, '')
    const first = cleaned.indexOf(':')
    return first === -1 ? cleaned : cleaned.slice(0, first + 1) + cleaned.slice(first + 1).replace(/:/g, '').slice(0, 2)
  }
  const cleaned = text.replace(/[^\d.,]/g, '')
  const first = cleaned.search(/[.,]/)
  return first === -1 ? cleaned : cleaned.slice(0, first + 1) + cleaned.slice(first + 1).replace(/[.,]/g, '')
}

/** Set input: centred, tabular figures. No spin buttons. The box is 36 px high; the label around it makes the tap area 44 px. */
export function NumberInput({ draft, label, kind = 'decimal', placeholder, done, invalid, shake }: NumberProps) {
  const ref = useRef<HTMLInputElement>(null)
  // a failed attempt to finish the set: two short nudges sideways (transform only, skipped with reduced motion)
  useEffect(() => {
    if (!shake || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    ref.current?.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }],
      { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' },
    )
  }, [shake])
  return (
    <label className="block w-full min-w-0 cursor-text py-1">
    <input
      ref={ref}
      type="text"
      inputMode={kind === 'decimal' ? 'decimal' : 'numeric'}
      enterKeyHint="next"
      data-set-input=""
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        // Enter ("Ďalej" on the keyboard) moves on: weight, reps, then the next set; after the last one the keyboard closes
        e.preventDefault()
        const fields = [...document.querySelectorAll<HTMLInputElement>('input[data-set-input]')]
        const next = fields[fields.indexOf(e.currentTarget) + 1]
        if (next) next.focus()
        else e.currentTarget.blur()
      }}
      aria-label={label}
      aria-invalid={invalid || undefined}
      value={draft.value}
      placeholder={placeholder}
      onFocus={(e) => {
        draft.onFocus()
        e.currentTarget.select()
      }}
      onBlur={draft.onBlur}
      onChange={(e) => draft.onChange(sanitize(e.target.value, kind))}
      className={[
        'tnum block h-9 w-full min-w-0 rounded-sm text-center text-num font-semibold tracking-tight',
        'placeholder:font-normal placeholder:text-muted',
        done ? 'bg-transparent text-text' : 'border border-border-input bg-transparent text-text',
        invalid ? 'outline-2 outline-danger' : '',
      ].join(' ')}
    />
    </label>
  )
}

type SegProps<T extends string> = {
  label: string
  value: T
  /** `short` is what is drawn (an icon or an abbreviation); `label` is then the spoken name. */
  options: { value: T; label: string; short?: ReactNode }[]
  onChange: (value: T) => void
}

export function SegmentedControl<T extends string>({ label, value, options, onChange }: SegProps<T>) {
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; w: number } | null>(null)
  const { hops, moved } = useHops(options.findIndex((o) => o.value === value))
  // the background under the chosen option is one piece that glides between them, like the tab bar's pill; options
  // differ in width, so it is placed from the chosen button, again whenever the control changes size
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const place = () => {
      const b = el.querySelector<HTMLElement>('[aria-checked="true"]')
      if (b && b.offsetWidth > 0) setPos({ x: b.offsetLeft, w: b.offsetWidth })
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    return () => ro.disconnect()
  }, [value])
  return (
    <div ref={box} role="radiogroup" aria-label={label} className="relative inline-flex rounded-md bg-surface-2 p-1">
      {pos && (
        <span
          aria-hidden
          data-indicator
          className={['pointer-events-none absolute inset-y-1 left-0', moved ? 'glide' : ''].join(' ')}
          style={{ transform: `translateX(${pos.x}px)`, width: pos.w }}
        >
          <span key={value} className={['block h-full w-full rounded-sm bg-surface shadow-card', hops > 0 ? 'tab-liquid' : ''].join(' ')} style={stretch(hops, 0.1)} />
        </span>
      )}
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.short != null ? o.label : undefined}
            title={o.short != null ? o.label : undefined}
            onClick={() => onChange(o.value)}
            className={[
              'relative min-h-11 min-w-11 rounded-sm px-3 text-sm font-medium transition-colors',
              on ? 'text-text' : 'text-muted',
              // until the gliding background is placed, the chosen option carries its own
              on && !pos ? 'bg-surface shadow-card' : '',
            ].join(' ')}
          >
            {o.short ?? o.label}
          </button>
        )
      })}
    </div>
  )
}

type SelectOption = string | { value: string; label: string }
type SelectProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'id'> & { label: string; options: readonly SelectOption[] }

/** A native select: the phone shows its own picker, which beats any custom list on a small screen. */
export function SelectField({ label, options, className = '', ...rest }: SelectProps) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <select id={id} className={[fieldBase, 'h-11 border-border-input focus:border-accent focus:border-2'].join(' ')} {...rest}>
        {options.map((o) => {
          const v = typeof o === 'string' ? o : o.value
          return (
            <option key={v} value={v}>
              {typeof o === 'string' ? o : o.label}
            </option>
          )
        })}
      </select>
    </div>
  )
}

type RadioListProps<T extends string> = {
  label: string
  value: T
  options: { value: T; label: string; hint?: string }[]
  onChange: (v: T) => void
  disabled?: boolean
}

/** Stacked choices for options that need a line of explanation. */
export function RadioList<T extends string>({ label, value, options, onChange, disabled }: RadioListProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-1">
      <span className="text-sm font-medium" aria-hidden>
        {label}
      </span>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={[
              'flex min-h-12 flex-col justify-center rounded-md border px-3 text-left disabled:opacity-60',
              on ? 'border-2 border-accent bg-accent-soft' : 'border-border-input bg-surface',
            ].join(' ')}
          >
            <span className="text-base font-medium">{o.label}</span>
            {o.hint && <span className="text-sm text-muted">{o.hint}</span>}
          </button>
        )
      })}
    </div>
  )
}
