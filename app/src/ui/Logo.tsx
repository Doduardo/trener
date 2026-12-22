import { t } from '../i18n'
import { MOTTO, WORD, WORD_RED } from './wordmark'

/** The Sparta mark: the lambda of Lacedaemon that Spartans carried on their shields; the right stroke is the red one.
 *  Same shape as public/icon.svg. `mono` draws it in one colour. */
export function LogoMark({ className = 'size-8', mono = false }: { className?: string; mono?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="currentColor" aria-hidden focusable="false">
      <path d="M28.1 13.9L33.1 26L19.1 57.2L5.4 57.2Z" />
      <path d="M28.1 6.8L37.3 6.8L58.6 57.2L46.1 57.2L28.1 13.9Z" fill={mono ? undefined : 'var(--accent-line)'} />
    </svg>
  )
}

/** The mark as a loader: it is carved out again and again. Still when the phone asks for less motion. */
export function LogoLoader({ className = 'size-20' }: { className?: string }) {
  return <LogoMark className={'mark-loader ' + className} />
}

/** The SPARTA wordmark as outlines, so it looks the same before the fonts load. It carries the name for a screen reader. */
export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const h = size === 'lg' ? 'h-7 lg:h-9' : size === 'sm' ? 'h-4' : 'h-6'
  return (
    <svg viewBox="-2 -73 436.4 76" className={`block w-auto ${h}`} fill="currentColor" role="img" aria-label="Sparta" focusable="false">
      {WORD.map((d, i) => (
        <path key={i} d={d} />
      ))}
      <path d={WORD_RED} fill="var(--accent-line)" />
    </svg>
  )
}

/** What Leonidas answered when Xerxes asked for the Spartans' weapons: molon labe, "come and take them". */
export function Motto({ className = 'h-3' }: { className?: string }) {
  return (
    <svg viewBox="-2 -73 855.1 76" className={'block w-auto ' + className} fill="currentColor" role="img" aria-label={'Molon labe: ' + t('príď a vezmi si ich')} focusable="false">
      {MOTTO.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
