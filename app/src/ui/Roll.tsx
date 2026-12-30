import { useState } from 'react'

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

/**
 * A figure whose digits roll like a counter when it changes: each digit is a column of 0 to 9 that slides
 * to its value, so only the digits that changed move. Screen readers get the plain text.
 * Digits are matched from the right, so 9 → 10 keeps the ones rolling in place.
 */
export function Roll({ text, className }: { text: string; className?: string }) {
  const chars = [...text]
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="roll">
        {chars.map((c, i) => {
          const key = chars.length - i
          return /\d/.test(c) ? (
            <span key={'d' + key} className="roll-d">
              <span className="invisible">{c}</span>
              <span className="roll-col" style={{ transform: `translateY(${-Number(c) * 1.1}em)` }}>
                {DIGITS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            </span>
          ) : (
            <span key={'s' + key}>{c}</span>
          )
        })}
      </span>
    </span>
  )
}

/** One digit of a clock: the old one slides out as the new one slides in, always a single step (9 → 0 too). */
function ClockDigit({ digit }: { digit: string }) {
  const [shown, setShown] = useState<{ now: string; was: string | null }>({ now: digit, was: null })
  if (shown.now !== digit) setShown({ now: digit, was: shown.now })
  return (
    <span className="roll-d">
      <span className="invisible">{digit}</span>
      {shown.was != null && <span key={'was' + shown.was} className="digit-out">{shown.was}</span>}
      <span key={'now' + shown.now} className={shown.was != null ? 'digit-in' : 'digit-still'}>{shown.now}</span>
    </span>
  )
}

/** A running clock. `down` for a countdown: the digits move downwards. Screen readers get the plain text. */
export function ClockText({ text, down = false }: { text: string; down?: boolean }) {
  const chars = [...text]
  return (
    <span>
      <span className="sr-only">{text}</span>
      <span aria-hidden className={down ? 'roll clock-down' : 'roll'}>
        {chars.map((c, i) => (/\d/.test(c) ? <ClockDigit key={'d' + (chars.length - i)} digit={c} /> : <span key={'s' + (chars.length - i)}>{c}</span>))}
      </span>
    </span>
  )
}

/** A name that flips in like a card when it changes to another one (not on the first draw). */
export function FlipName({ name, className }: { name: string; className?: string }) {
  const [first] = useState(name)
  const changed = first !== name
  return (
    <span className={['flip-box', className ?? ''].join(' ')}>
      <span key={name} className={changed ? 'name-flip' : undefined}>
        {name}
      </span>
    </span>
  )
}
