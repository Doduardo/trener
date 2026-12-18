import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useSync } from '../sync/SyncProvider'
import { tap } from '../lib/device'
import { t } from '../i18n'
import { cycleMs, figureSvg, framePose, sample } from './sketch/figure'
import { pullUp } from './sketch/exercises'

const ROOM = 112 // px the list must be pulled down to sync; the figure and its line fit in it
const STRETCH = 7 // how far the hanging body sinks (shoulders to the ears) at full pull

// the figure stands alone above the list, so a little stronger than beside an exercise
const COLORS = {
  '--sk-body': 'color-mix(in srgb, var(--text-muted) 62%, var(--surface))',
  '--sk-far': 'color-mix(in srgb, var(--text-muted) 34%, var(--surface))',
  '--sk-iron': 'var(--text-muted)',
} as CSSProperties

type Phase = 'idle' | 'pull' | 'sync' | 'done'

const still = (stretch: number) => figureSvg(pullUp.build({ ...framePose(pullUp, 1), el: STRETCH * stretch }), [])

/**
 * Pull the list down from the top to sync now: a figure hangs from a bar above it and sinks as it is pulled;
 * let go far enough and it does pull-ups while the sync runs. Only with an account, and only by touch;
 * the sync runs on its own anyway, this is for "I want it now".
 */
export function PullToSync({ children }: { children: ReactNode }) {
  const sync = useSync()
  const box = useRef<HTMLDivElement>(null)
  const fig = useRef<SVGSVGElement>(null)
  const syncNow = useRef(sync?.syncNow)
  const [pull, setPull] = useState(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const busy = useRef(false)
  const on = sync != null

  useEffect(() => {
    syncNow.current = sync?.syncNow
  })

  useEffect(() => {
    const el = box.current
    if (!el || !on) return
    let y0: number | null = null
    let cur = 0
    let far = false

    async function run() {
      busy.current = true
      setPhase('sync')
      setPull(ROOM)
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      let finished = false
      const started = performance.now()
      const done = (syncNow.current?.() ?? Promise.resolve(true)).catch(() => false).finally(() => (finished = true))
      // pull-ups while the sync runs, always ending a whole one with the body hanging again
      await new Promise<void>((resolve) => {
        const rep = cycleMs(pullUp)
        const frame = (now: number) => {
          const ms = now - started
          if (finished && ms >= rep && ms % rep < 40) return resolve()
          if (fig.current && !calm) fig.current.innerHTML = figureSvg(pullUp.build(sample(pullUp, ms)), [])
          requestAnimationFrame(frame)
        }
        requestAnimationFrame(frame)
      })
      await done
      if (fig.current) fig.current.innerHTML = still(0)
      setPhase('done')
      await new Promise((r) => setTimeout(r, 350))
      setPull(0)
      setPhase('idle')
      busy.current = false
    }

    const start = (e: TouchEvent) => {
      if (busy.current || window.scrollY > 0 || e.touches.length !== 1) return
      y0 = e.touches[0].clientY
    }
    const move = (e: TouchEvent) => {
      if (y0 == null) return
      const raw = e.touches[0].clientY - y0
      if (raw <= 0 || window.scrollY > 0) {
        if (cur > 0) setPull(0)
        cur = 0
        if (raw < 0) y0 = null // scrolling up the list: not a pull
        return
      }
      e.preventDefault() // the page itself must not scroll or reload
      cur = ROOM * 1.5 * (1 - Math.exp(-raw / (ROOM * 1.5)))
      setPull(cur)
      setPhase('pull')
      if (cur >= ROOM !== far) {
        far = cur >= ROOM
        if (far) tap()
      }
    }
    const end = () => {
      if (y0 == null) return
      y0 = null
      const go = cur >= ROOM
      cur = 0
      far = false
      if (go) void run()
      else {
        setPull(0)
        setPhase('idle')
      }
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [on])

  const stretch = phase === 'pull' ? Math.min(1, pull / ROOM) : 0
  const svg = useMemo(() => still(Math.round(stretch * 20) / 20), [stretch])
  const line =
    phase === 'sync' ? t('Synchronizujem…') : phase === 'done' ? t('Hotovo') : pull >= ROOM ? t('Pusti a synchronizuje sa') : t('Potiahni a synchronizuje sa')

  return (
    <div ref={box}>
      {on && (
        <div
          aria-hidden
          className="flex flex-col items-center justify-end overflow-hidden"
          style={{ height: pull, transition: phase === 'pull' ? 'none' : 'height 320ms var(--ease-out)' }}
        >
          <svg ref={fig} viewBox={pullUp.view} className="h-[76px] w-7 shrink-0" style={COLORS} focusable="false" dangerouslySetInnerHTML={{ __html: svg }} />
          <span className="pb-3 pt-1 text-xs text-muted">{line}</span>
        </div>
      )}
      {on && (
        <p role="status" className="sr-only">
          {phase === 'sync' ? t('Synchronizujem…') : phase === 'done' ? t('Hotovo') : ''}
        </p>
      )}
      {children}
    </div>
  )
}
