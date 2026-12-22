import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { figureSvg, framePose, sample, type Sketch } from './sketch/figure'

// the statue's materials; the ground line differs, as the figure stands in a dark niche or on a card
export const STATUE = {
  '--sk-body': 'var(--marble)',
  '--sk-far': 'var(--marble-far)',
  '--sk-hair': 'var(--marble-hair)',
  '--sk-cloth': 'var(--marble-cloth)',
  '--sk-line': 'var(--marble-line)',
  '--sk-iron': 'var(--bronze)',
  '--sk-wood': 'var(--marble-far)',
  '--sk-ground': 'var(--border)',
} as CSSProperties
const IN_NICHE = { ...STATUE, '--sk-ground': 'var(--marble-line)' } as CSSProperties

/** The drawn exercise: moving in a loop when animate is set (and motion is welcome), else its key pose. */
export function ExerciseSketch({ sketch, animate = false, className = '', label }: { sketch: Sketch; animate?: boolean; className?: string; label?: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const still = useMemo(() => figureSvg(sketch.build(framePose(sketch, sketch.still)), sketch.lit), [sketch])

  useEffect(() => {
    const svg = ref.current
    if (!svg || !animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const start = performance.now()
    const frame = (now: number) => {
      svg.innerHTML = figureSvg(sketch.build(sample(sketch, now - start)), sketch.lit)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      svg.innerHTML = still
    }
  }, [sketch, animate, still])

  return (
    <svg
      ref={ref}
      viewBox={sketch.view}
      className={className}
      style={IN_NICHE}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      dangerouslySetInnerHTML={{ __html: still }}
    />
  )
}
