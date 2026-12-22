import { Loader2 } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'md' | 'lg' | 'icon'

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-hover',
  secondary: 'border border-border-input bg-transparent text-text hover:bg-[var(--state-hover)]',
  ghost: 'bg-transparent text-accent-text hover:bg-[var(--state-hover)]',
  danger: 'border border-danger bg-danger-soft text-danger-text hover:brightness-110',
}
const sizes: Record<Size, string> = {
  md: 'min-h-11 px-4 text-base',
  lg: 'min-h-[52px] px-6 text-[15px] tracking-[0.04em]',
  icon: 'size-11 p-0',
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  loading?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  disabled,
  children,
  type = 'button',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={[
        'inline-flex items-center justify-center gap-2 rounded-md font-semibold',
        'transition duration-150 active:scale-[0.97] active:brightness-95 disabled:opacity-[var(--state-disabled)] disabled:pointer-events-none',
        variants[variant],
        sizes[size],
        className,
      ].join(' ')}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

/** A link that looks exactly like a secondary icon button, for the icon actions in a screen's header; `plain` has no frame, beside a section title. */
export function IconLink({ to, label, plain = false, children }: { to: string; label: string; plain?: boolean; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={['inline-flex items-center justify-center gap-2 rounded-md font-semibold transition duration-150 active:scale-[0.97] active:brightness-95', plain ? variants.ghost : variants.secondary, sizes.icon].join(' ')}
    >
      {children}
    </Link>
  )
}
