import { Flame, Share2 } from 'lucide-react'
import { FlipName } from './Roll'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Unit } from '../data/core'
import { dayOfDate } from '../data/plans'
import { clientReport } from '../data/report'
import type { Client } from '../data/types'
import { mondayOf, type WeekSummary } from '../data/week'
import { canShareFile, downloadFile, shareFile } from '../lib/files'
import { fmtDayMonth, plural } from '../lib/format'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'
import { MuscleMap } from './BodyMap'

/** What the week card last showed (see `animate` in WeekCard). */
let shownWeek: string | null = null

/** Local midnight of a calendar day number (a day number is a UTC midnight). */
const localStart = (day: number) => {
  const d = new Date(day * 86_400_000)
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime()
}

/** Build the picture of the week and hand it to the share sheet, or save it where sharing a file is not possible. */
async function shareWeek(client: Client, week: WeekSummary, unit: Unit) {
  const now = new Date()
  const monday = mondayOf(dayOfDate(now))
  const report = await clientReport(client.id, localStart(monday), now.getTime())
  const { weekImage } = await import('./weekImage')
  const blob = await weekImage({ client: clientName(client), monday, done: week.done, goal: week.goal, streak: week.streak, report, muscles: week.muscles, unit })
  const file = new File([blob], 'Forge ' + clientName(client) + ' ' + fmtDayMonth(monday).replace(/\s/g, '') + '.png', { type: 'image/png' })
  if (canShareFile(file)) await shareFile(file)
  else downloadFile(file)
}

/** This week of the open client: workouts against the weekly goal, the streak, and the muscles of the last 7 days. */
export function WeekCard({ week, who, client, unit }: { week: WeekSummary; who?: string; client: Client; unit: Unit }) {
  const met = week.done >= week.goal
  // The week fills in when it is first shown in this run of the app, and again after a new workout; coming back to
  // Prehľad otherwise shows it as it is.
  const key = client.id + ':' + week.done + ':' + Object.values(week.muscles).join(',')
  const [animate] = useState(() => shownWeek !== key)
  useEffect(() => {
    shownWeek = key
  }, [key])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function share() {
    setBusy(true)
    setFailed(false)
    try {
      await shareWeek(client, week, unit)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-labelledby="week-title" className="mb-8">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="week-title" className="meta slash">
          {t('Tento týždeň')}
          {who && <span className="ml-1 normal-case text-muted">· <FlipName name={who} /></span>}
        </h2>
        <span className="flex items-center">
          <Link to="/profile/settings" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-accent-text">{t('Zmeniť cieľ')}</Link>
          <button
            type="button"
            onClick={() => void share()}
            disabled={busy}
            aria-label={t('Zdieľať týždeň ako obrázok')}
            title={t('Zdieľať týždeň ako obrázok')}
            className="flex size-11 items-center justify-center text-accent-text disabled:opacity-50"
          >
            <Share2 className="size-5" aria-hidden />
          </button>
        </span>
      </div>
      {failed && <p role="alert" className="mb-2 text-sm text-danger-text">{t('Obrázok sa nepodarilo pripraviť. Skús to znova.')}</p>}
      <div className="rounded-lg bg-surface p-4">
        <div className="flex items-end justify-between gap-3">
          <p>
            <span className="tnum font-heading text-[40px] font-bold leading-none">{week.done}</span>
            <span className="tnum font-heading text-2xl font-bold text-muted"> / {week.goal}</span>
            {met ? (
              <span className={['block origin-left text-sm font-semibold text-accent-text', animate ? 'week-met' : ''].join(' ')} style={animate ? { animationDelay: 120 + week.done * 130 + 'ms' } : undefined}>
                {t('Cieľ týždňa splnený')}
              </span>
            ) : (
              <span className="block text-sm text-muted">{t('tréningov zo cieľa')}</span>
            )}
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
            <span key={i} className="relative h-2 overflow-hidden rounded-sm bg-surface-2">
              {i < week.done && <span className={['absolute inset-0 origin-left bg-accent', animate ? 'week-fill' : ''].join(' ')} style={animate ? { animationDelay: 120 + i * 130 + 'ms' } : undefined} />}
            </span>
          ))}
        </div>

        <h3 className="meta mb-2 mt-5">{t('Svaly za posledných 7 dní')}</h3>
        <MuscleMap muscles={week.muscles} empty={t('Za posledných 7 dní nie je žiadny tréning.')} animate={animate} />
      </div>
    </section>
  )
}
