import { useId } from 'react'

/** The F mark of the Forge brand: an ice bar over a lime blade. Same shape as public/icon.svg. */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="20 24 170 164" className={className} aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}i`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#bcd3ff" />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d6ff80" />
          <stop offset="0.5" stopColor="#a8ff3e" />
          <stop offset="1" stopColor="#78d81c" />
        </linearGradient>
      </defs>
      <path d="M64 30 L182 30 L173 58 L104 58 L98 84 L52 84 Z" fill={`url(#${id}i)`} />
      <path d="M50.8 90 L166 90 L158 116 L91.1 116 L28 182 Z" fill={`url(#${id}l)`} />
    </svg>
  )
}

/** Mark plus the FORGE wordmark. The visible name is the app's name, so the mark itself stays hidden from screen readers. */
export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const mark = size === 'lg' ? 'size-14' : size === 'sm' ? 'size-6' : 'size-9'
  const word = size === 'lg' ? 'text-4xl' : size === 'sm' ? 'text-base' : 'text-2xl'
  return (
    <span className="inline-flex items-center gap-3">
      <LogoMark className={mark} />
      <span className={`font-brand font-extrabold italic uppercase tracking-[0.08em] ${word}`}>Forge</span>
    </span>
  )
}
