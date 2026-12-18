import { useEffect, useLayoutEffect, useRef } from 'react'

const DURATION = 400

/**
 * A figure that runs up from zero to its value in a short moment when `run` is set (once motion is welcome), else
 * shows the value at once. It writes its text itself (React renders the span empty), so the run is not restarted
 * or redrawn by the screen around it.
 */
export function CountUp({ to, format, run }: { to: number; format: (v: number) => string; run: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const still = !run || matchMedia('(prefers-reduced-motion: reduce)').matches
  // the newest way to write the figure; a new function on every redraw must not start the run again
  const fmt = useRef(format)
  const running = useRef(!still)
  // every redraw: keep the text right, unless a run is writing it; the first paint of a run starts at zero
  useLayoutEffect(() => {
    fmt.current = format
    const el = ref.current
    if (!el) return
    if (!running.current) el.textContent = format(to)
    else if (!el.textContent) el.textContent = format(0)
  })
  useEffect(() => {
    const el = ref.current
    if (!el || still) return
    running.current = true
    const t0 = performance.now()
    let raf = 0
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / DURATION)
      el.textContent = fmt.current(k < 1 ? to * (1 - Math.pow(1 - k, 3)) : to)
      if (k < 1) raf = requestAnimationFrame(step)
      else running.current = false
    }
    raf = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(raf)
      running.current = false
      el.textContent = fmt.current(to)
    }
  }, [to, still])
  return <span ref={ref} />
}
