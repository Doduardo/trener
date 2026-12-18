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
