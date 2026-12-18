import { useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { figureSvg, framePose, sample, type Sketch } from './sketch/figure'

// colours of the figure, from the theme so it follows light and dark
const COLORS = {
  '--sk-body': 'color-mix(in srgb, var(--text-muted) 45%, var(--surface-2))',
  '--sk-far': 'color-mix(in srgb, var(--text-muted) 22%, var(--surface-2))',
  '--sk-iron': 'var(--text-muted)',
  '--sk-wood': 'color-mix(in srgb, var(--text-muted) 30%, var(--surface-2))',
} as CSSProperties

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
      style={COLORS}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      dangerouslySetInnerHTML={{ __html: still }}
    />
  )
}
