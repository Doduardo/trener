import { plural } from '../lib/format'
import { t } from '../i18n'
import { muscleLabel } from '../i18n/exercises'
import { BodyShapes } from './MuscleIcon'
import { FULL, MAIN_GROUPS, partLoad, type BodyPart } from './muscleMap'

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
export function MuscleMap({ muscles, empty, top = 4, untrained = false }: { muscles: Record<string, number>; empty: string; top?: number; untrained?: boolean }) {
  const rows = Object.entries(muscles).sort((a, b) => b[1] - a[1])
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>
  const load = partLoad(muscles)
  const missing = untrained ? MAIN_GROUPS.filter((m) => !muscles[m] && !muscles['Celé telo']) : []
  return (
    <div>
      <div className="flex items-center gap-4">
        <div className="flex shrink-0 gap-2" aria-hidden>
          <svg viewBox="-6 0 52 72" className="h-28 w-20">
            <BodyShapes back={false} paint={paintFor(load.front)} />
          </svg>
          <svg viewBox="-6 0 52 72" className="h-28 w-20">
            <BodyShapes back paint={paintFor(load.back)} />
          </svg>
        </div>
        <ul className="tnum flex min-w-0 flex-1 flex-col gap-1 text-sm">
          {rows.slice(0, top).map(([m, n]) => (
            <li key={m} className="flex justify-between gap-2">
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
