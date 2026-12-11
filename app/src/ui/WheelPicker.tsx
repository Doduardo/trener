import { useEffect, useRef, useState } from 'react'

const ROW = 44 // px per row
const VISIBLE = 5 // rows in view; the middle one is the chosen one

/**
 * A column of values to scroll through with the chosen one in the middle band, like a phone's own time picker.
 * Scrolling snaps to a row; a tap on a row or the arrow keys move it too, so it works without a touch screen.
 */
export function WheelPicker({ label, items, index, onChange }: { label: string; items: string[]; index: number; onChange: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [live, setLive] = useState(index)
  // while the wheel is moving to a row we chose (tap, key), the rows it passes on the way are not choices
  const heading = useRef<number | null>(null)
  const pad = ((VISIBLE - 1) / 2) * ROW

  // start with the current value in the middle. The sheet opens right after this mounts, so wait a frame.
  useEffect(() => {
    const id = requestAnimationFrame(() => box.current?.scrollTo({ top: index * ROW }))
    return () => cancelAnimationFrame(id)
    // only on the first showing: later moves come from the person
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function go(i: number, smooth = true) {
    const n = Math.max(0, Math.min(items.length - 1, i))
    setLive(n)
    onChange(n)
    heading.current = smooth ? n : null
    if (smooth) setTimeout(() => (heading.current = null), 700)
    box.current?.scrollTo({ top: n * ROW, behavior: smooth ? 'smooth' : 'auto' })
  }

  return (
    <div className="relative" style={{ height: ROW * VISIBLE }}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 rounded-lg bg-surface-2" style={{ top: pad, height: ROW }} />
      <div
        ref={box}
        role="listbox"
        aria-label={label}
        aria-activedescendant={'wheel-' + live}
        tabIndex={0}
        // a finger or wheel on it takes over from any move in progress
        onPointerDown={() => (heading.current = null)}
        onWheel={() => (heading.current = null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') (e.preventDefault(), go(live + 1))
          else if (e.key === 'ArrowUp') (e.preventDefault(), go(live - 1))
          else if (e.key === 'Home') (e.preventDefault(), go(0))
          else if (e.key === 'End') (e.preventDefault(), go(items.length - 1))
        }}
        onScroll={(e) => {
          const i = Math.max(0, Math.min(items.length - 1, Math.round(e.currentTarget.scrollTop / ROW)))
          if (heading.current != null) {
            if (i === heading.current) heading.current = null
            return
          }
          if (i !== live) {
            setLive(i)
            onChange(i)
          }
        }}
        className="relative h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ paddingTop: pad, paddingBottom: pad }}
      >
        {items.map((text, i) => (
          <div
            key={i}
            id={'wheel-' + i}
            role="option"
            aria-selected={i === live}
            onClick={() => go(i)}
            className={['flex snap-center items-center justify-center tabular-nums', i === live ? 'text-lg font-semibold text-text' : 'text-base text-muted'].join(' ')}
            style={{ height: ROW }}
          >
            {text}
          </div>
        ))}
      </div>
    </div>
  )
}
