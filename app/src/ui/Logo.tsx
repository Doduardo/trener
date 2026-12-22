import { WORD, WORD_RED } from './wordmark'

/** The SOKRATES mark: a Greek sigma (Sokrates in Greek is ΣΩΚΡΑΤΗΣ) cut in stone. The falling stroke has a lit and a
 *  shaded facet, the rising one is the red chisel stroke. Same shape as public/icon.svg. `mono` draws it in one colour. */
export function LogoMark({ className = 'size-8', mono = false }: { className?: string; mono?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="currentColor" aria-hidden focusable="false">
      <path d="M8 6H54V20H51.6Q50.6 11.4 43.6 11.4H26L42.4 31.4H34.6L14.6 8.6Q14 8 8 8Z" />
      <path d="M8 6 14.6 8.6 34.6 31.4H28.6L8 8Z" opacity={mono ? undefined : 0.62} />
      <path d="M34.6 31.4H42.4L21 52.6H13.4Z" fill={mono ? undefined : 'var(--accent-line)'} />
      <path d="M8 58V56Q11 55.6 13.4 52.6H45Q52.4 52.6 54.4 43H56.8L54.6 58Z" />
    </svg>
  )
}

/** The mark as a loader: it is carved out again and again. Still when the phone asks for less motion. */
export function LogoLoader({ className = 'size-20' }: { className?: string }) {
  return <LogoMark className={'mark-loader ' + className} />
}

/** The SOKRATES wordmark as outlines, so it looks the same before the fonts load. It carries the name for a screen reader. */
export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const h = size === 'lg' ? 'h-7 lg:h-9' : size === 'sm' ? 'h-4' : 'h-6'
  return (
    <svg viewBox="-2 -73 602 76" className={`block w-auto ${h}`} fill="currentColor" role="img" aria-label="SOKRATES" focusable="false">
      {WORD.map((d, i) => (
        <path key={i} d={d} />
      ))}
      <path d={WORD_RED} fill="var(--accent-line)" />
    </svg>
  )
}
