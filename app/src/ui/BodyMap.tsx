import { plural } from '../lib/format'
import { t } from '../i18n'
import { muscleLabel } from '../i18n/exercises'
import { BodyShapes } from './MuscleIcon'
import { FULL, MAIN_GROUPS, muscleParts, partLoad, type BodyPart } from './muscleMap'

const paintFor = (side: Map<BodyPart, number>) => (p: BodyPart) => {
  const n = side.get(p) ?? 0
  if (n <= 0) return 'var(--border)'
  const share = Math.round(35 + 65 * Math.min(1, n / FULL))
  return `color-mix(in srgb, var(--accent) ${share}%, var(--border))`
}

/**
 * The body front and back with the worked muscle groups lit (more sets, stronger colour), and the groups with their
 * sets beside it. `untrained` also names the main groups with no set at all.
 */
export function MuscleMap({ muscles, empty, top = 4, untrained = false, animate = false, stacked = false }: { /** The list under the figures, for a narrow column. */ stacked?: boolean; muscles: Record<string, number>; empty: string; top?: number; untrained?: boolean; animate?: boolean }) {
  const rows = Object.entries(muscles).sort((a, b) => b[1] - a[1])
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>
  const load = partLoad(muscles)
  // lighting up: each part comes on in the order of its group, most sets first
  const rank = new Map<BodyPart, number>()
  if (animate) {
    rows.forEach(([m], i) => {
      for (const p of muscleParts(m).parts) if (!rank.has(p)) rank.set(p, i)
    })
  }
  const lightUp = animate ? (p: BodyPart) => (rank.has(p) ? 150 + rank.get(p)! * 140 : null) : undefined
  const missing = untrained ? MAIN_GROUPS.filter((m) => !muscles[m] && !muscles['Celé telo']) : []
  return (
    <div>
      <div className={stacked ? 'flex flex-col gap-4' : 'flex items-center gap-4'}>
        <div className="flex shrink-0 gap-2" aria-hidden>
          <svg viewBox="-6 0 52 72" className="h-28 w-20">
            <BodyShapes back={false} paint={paintFor(load.front)} lightUp={lightUp} />
          </svg>
          <svg viewBox="-6 0 52 72" className="h-28 w-20">
            <BodyShapes back paint={paintFor(load.back)} lightUp={lightUp} />
          </svg>
        </div>
        <ul className="tnum flex w-full min-w-0 flex-1 flex-col gap-1 text-sm">
          {rows.slice(0, top).map(([m, n], i) => (
            <li key={m} className={['flex justify-between gap-2', animate ? 'muscle-row' : ''].join(' ')} style={animate ? { animationDelay: 150 + i * 140 + 'ms' } : undefined}>
              <span className="truncate">{muscleLabel(m)}</span>
              <span className="shrink-0 text-muted">
                {n} {plural(n, 'séria', 'série', 'sérií')}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {missing.length > 0 && (
        <p className="mt-3 text-sm text-muted">
          <span className="font-semibold text-text">{t('Bez tréningu:')}</span> {missing.map(muscleLabel).join(', ')}
        </p>
      )}
    </div>
  )
}
