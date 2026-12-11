/** The F mark of the Forge brand: two separate angular blocks in the accent colour. Same shape as public/icon.svg. */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="20 24 170 164" className={`fill-accent ${className}`} aria-hidden focusable="false">
      <path d="M64 30 L182 30 L173 58 L104 58 L98 84 L52 84 Z" />
      <path d="M50.8 90 L166 90 L158 116 L91.1 116 L28 182 Z" />
    </svg>
  )
}

/** The mark as a loader: the two blocks arrive one after the other, over and over. Still when the phone asks for less motion. */
export function LogoLoader({ className = 'size-20' }: { className?: string }) {
  return (
    <svg viewBox="20 24 170 164" className={`forge-loader fill-accent ${className}`} aria-hidden focusable="false">
      <path className="forge-a" d="M64 30 L182 30 L173 58 L104 58 L98 84 L52 84 Z" />
      <path className="forge-b" d="M50.8 90 L166 90 L158 116 L91.1 116 L28 182 Z" />
    </svg>
  )
}

/** The horizontal logo: mark plus the FORGE wordmark. The mark is decorative, the word is the name. */
export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const mark = size === 'lg' ? 'size-12' : size === 'sm' ? 'size-6' : 'size-9'
  const word = size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-base' : 'text-2xl'
  return (
    <span className="inline-flex items-center gap-3">
      <LogoMark className={mark} />
      <span className={`font-brand font-extrabold uppercase tracking-[0.06em] ${word}`}>Forge</span>
    </span>
  )
}
