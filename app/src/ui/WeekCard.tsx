import { Flame } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { WeekSummary } from '../data/week'
import { plural } from '../lib/format'
import { t } from '../i18n'
import { muscleLabel } from '../i18n/exercises'
import { BodyShapes } from './MuscleIcon'
import { FULL, partLoad, type BodyPart } from './muscleMap'

const paintFor = (side: Map<BodyPart, number>) => (p: BodyPart) => {
  const n = side.get(p) ?? 0
  if (n <= 0) return 'var(--border)'
  const share = Math.round(35 + 65 * Math.min(1, n / FULL))
  return `color-mix(in srgb, var(--accent) ${share}%, var(--border))`
}

/** This week of the open client: workouts against the weekly goal, the streak, and the muscles of the last 7 days. */
export function WeekCard({ week, who }: { week: WeekSummary; who?: string }) {
  const load = partLoad(week.muscles)
  const top = Object.entries(week.muscles).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const met = week.done >= week.goal
  return (
    <section aria-labelledby="week-title" className="mb-8">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="week-title" className="meta slash">
          {t('Tento týždeň')}
          {who && <span className="ml-1 normal-case text-muted">· {who}</span>}
        </h2>
        <Link to="/profile/settings" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-accent-text">{t('Zmeniť cieľ')}</Link>
      </div>
      <div className="rounded-lg bg-surface p-4">
        <div className="flex items-end justify-between gap-3">
          <p>
            <span className="tnum font-heading text-[40px] font-bold leading-none">{week.done}</span>
            <span className="tnum font-heading text-2xl font-bold text-muted"> / {week.goal}</span>
            <span className="block text-sm text-muted">{met ? t('Cieľ týždňa splnený') : t('tréningov zo cieľa')}</span>
          </p>
          {week.streak > 0 && (
            <p className="inline-flex items-center gap-1.5 rounded-sm bg-accent-soft px-3 py-1.5 text-sm font-semibold text-accent-text">
              <Flame className="size-4" aria-hidden />
              {week.streak} {plural(week.streak, 'týždeň', 'týždne', 'týždňov')} {t('po sebe')}
            </p>
          )}
        </div>
        <div
          className="mt-3 grid gap-1"
          style={{ gridTemplateColumns: `repeat(${Math.max(week.goal, week.done)}, minmax(0, 1fr))` }}
          role="img"
          aria-label={t('{done} z {goal} tréningov tento týždeň', { done: week.done, goal: week.goal })}
        >
          {Array.from({ length: Math.max(week.goal, week.done) }, (_, i) => (
            <span key={i} className={['h-2 rounded-sm', i < week.done ? 'bg-accent' : 'bg-surface-2'].join(' ')} />
          ))}
        </div>

        <h3 className="meta mb-2 mt-5">{t('Svaly za posledných 7 dní')}</h3>
        {top.length === 0 ? (
          <p className="text-sm text-muted">{t('Za posledných 7 dní nie je žiadny tréning.')}</p>
        ) : (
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
              {top.map(([m, n]) => (
                <li key={m} className="flex justify-between gap-2">
                  <span className="truncate">{muscleLabel(m)}</span>
                  <span className="shrink-0 text-muted">
                    {n} {plural(n, 'séria', 'série', 'sérií')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
