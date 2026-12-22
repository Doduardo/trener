import { Check, Share2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Unit } from '../data/core'
import { dayOfDate } from '../data/plans'
import { clientReport } from '../data/report'
import type { Client } from '../data/types'
import { mondayOf, weekTotals, type WeekSummary } from '../data/week'
import { canShareFile, downloadFile, shareFile } from '../lib/files'
import { fmtDayMonth, fmtVolume, plural } from '../lib/format'
import { useKeptQuery } from '../lib/kept'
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
  const file = new File([blob], 'SOKRATES ' + clientName(client) + ' ' + fmtDayMonth(monday).replace(/\s/g, '') + '.png', { type: 'image/png' })
  if (canShareFile(file)) await shareFile(file)
  else downloadFile(file)
}

/** Hours and minutes as 3:12. */
const clock = (ms: number) => Math.floor(ms / 3_600_000) + ':' + String(Math.floor(ms / 60_000) % 60).padStart(2, '0')

/** One figure of the week over its label; thin lines stand between them. */
function WeekFigure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col-reverse px-3 first:pl-0 last:pr-0">
      <dt className="meta">{label}</dt>
      <dd className="figure whitespace-nowrap text-[30px] leading-9">{children}</dd>
    </div>
  )
}

/** This week of one person: workouts against the weekly goal, the streak, and the muscles of the last 7 days. */
export function WeekCard({ week, title, client, unit, muscles = true }: { /** Off where the page shows a muscle map of its own. */ muscles?: boolean; week: WeekSummary; title: string; client: Client; unit: Unit }) {
  const met = week.done >= week.goal
  // The week fills in when it is first shown in this run of the app, and again after a new workout; coming back to
  // the page otherwise shows it as it is.
  const key = client.id + ':' + week.done + ':' + Object.values(week.muscles).join(',')
  const [animate] = useState(() => shownWeek !== key)
  useEffect(() => {
    shownWeek = key
  }, [key])
  const totals = useKeptQuery('week-totals:' + key, () => weekTotals(client.id), [key])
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
  const volume = fmtVolume(totals?.volumeKg ?? 0, unit).replace(/\s*\D+$/, '')
  return (
    <section aria-labelledby="week-title">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="week-title" className="meta slash">
          {title}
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
      <div className="border-y border-border py-5">
        <dl className="grid grid-cols-[1fr_1.15fr_1.4fr] divide-x divide-border">
          <WeekFigure label={t('Tréningy')}>
            {week.done}
            <span className="text-faint">/{week.goal}</span>
          </WeekFigure>
          <WeekFigure label={t('Čas')}>{clock(totals?.durationMs ?? 0)}<small className="text-lg text-muted"> h</small></WeekFigure>
          <WeekFigure label={t('Objem')}>{volume.length > 6 ? <span className="text-xl">{volume}</span> : volume}<small className="text-lg text-muted"> {unit}</small></WeekFigure>
        </dl>
        <div
          className="mt-5 grid gap-1"
          style={{ gridTemplateColumns: `repeat(${Math.max(week.goal, week.done)}, minmax(0, 1fr))` }}
          role="img"
          aria-label={t('{done} z {goal} tréningov tento týždeň', { done: week.done, goal: week.goal })}
        >
          {Array.from({ length: Math.max(week.goal, week.done) }, (_, i) => (
            <span key={i} className="relative h-1 overflow-hidden bg-border">
              {i < week.done && <span className={['absolute inset-0 origin-left bg-accent-line', animate ? 'week-fill' : ''].join(' ')} style={animate ? { animationDelay: 120 + i * 130 + 'ms' } : undefined} />}
            </span>
          ))}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-sm">
          {met ? (
            <p className={['inline-flex origin-left items-center gap-1.5 font-semibold', animate ? 'week-met' : ''].join(' ')} style={animate ? { animationDelay: 120 + week.done * 130 + 'ms' } : undefined}>
              <Check className="size-4 text-accent-text" aria-hidden />
              {t('Cieľ týždňa splnený')}
            </p>
          ) : (
            <p className="text-muted">{week.done}/{week.goal} {t('tréningov zo cieľa')}</p>
          )}
          {week.streak > 0 && (
            <p className="text-muted">
              {week.streak} {plural(week.streak, 'týždeň', 'týždne', 'týždňov')} {t('po sebe')}
            </p>
          )}
        </div>

        {muscles && (
          <>
            <h3 className="meta mb-3 mt-6">{t('Svaly za posledných 7 dní')}</h3>
            <MuscleMap muscles={week.muscles} empty={t('Za posledných 7 dní nie je žiadny tréning.')} animate={animate} />
          </>
        )}
      </div>
    </section>
  )
}
