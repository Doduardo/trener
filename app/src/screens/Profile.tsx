import { useDay } from '../lib/day'
import { useKeptQuery } from '../lib/kept'
import { Settings } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listClients } from '../data/clients'
import { db } from '../data/db'
import { dayOfDate } from '../data/plans'
import { useMyWeek, useUnit } from '../hooks'
import { useSync } from '../sync/SyncProvider'
import { useApproval } from '../sync/approval'
import { useIsCoach } from '../lib/role'
import { CoachNumbers, Stat } from '../ui/CoachNumbers'
import { LatestWorkouts } from '../ui/LatestWorkouts'
import { MonthCalendar } from '../ui/MonthCalendar'
import { Page } from '../ui/Page'
import { WeekCard } from '../ui/WeekCard'
import { t } from '../i18n'

/** Your own training: this month, all time, and the calendar. "Ja" is a client like any other. */
function MyTraining({ coach }: { coach: boolean }) {
  const days = useKeptQuery(
    'my-days',
    () =>
      db.transaction('r', [db.clients, db.workouts], async () => {
        const me = (await listClients()).find((c) => c.is_self)
        if (!me) return []
        const done = await db.workouts.where('[client_id+started_at]').between([me.id, 0], [me.id, Infinity]).filter((w) => w.status === 'done').toArray()
        return done.map((w) => dayOfDate(new Date(w.started_at)))
      }),
    [],
  )
  const today = useDay()
  const [shown, setShown] = useState(() => {
    const d = new Date()
    return { year: d.getFullYear(), month: d.getMonth() }
  })
  if (days === undefined) return null
  const counts = new Map<number, number>()
  for (const d of days) counts.set(d, (counts.get(d) ?? 0) + 1)
  const now = new Date(today * 86_400_000) // a day number is a UTC midnight
  const monthStart = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 86_400_000)
  const month = days.filter((d) => d >= monthStart).length
  return (
    <section aria-labelledby="mine-title">
      <h2 id="mine-title" className="meta slash mb-3">{t('Môj tréning')}</h2>
      {days.length > 0 && (
        <dl className="mb-4 grid grid-cols-2 gap-4 border-y border-border py-4">
          <Stat label={t('Tento mesiac')} value={String(month)} />
          <Stat label={t('Spolu')} value={String(days.length)} accent />
        </dl>
      )}
      {days.length === 0 ? (
        <p className="py-2 text-muted">{coach ? t('Tvoje vlastné tréningy sa tu ukážu v kalendári. Klientov tréningy nájdeš v Histórii.') : t('Tvoje tréningy sa tu ukážu v kalendári.')}</p>
      ) : (
        <MonthCalendar
          year={shown.year}
          month={shown.month}
          counts={counts}
          today={today}
          onMonth={(delta) => {
            const d = new Date(shown.year, shown.month + delta, 1)
            setShown({ year: d.getFullYear(), month: d.getMonth() })
          }}
        />
      )}
    </section>
  )
}

/** S13: you: your week, your latest workouts, your calendar, and a coach's numbers. Settings are behind the gear. */
export function Profile() {
  const unit = useUnit()
  const coach = useIsCoach()
  const week = useMyWeek()
  const pending = useApproval().pending
  const attention = useSync()?.error != null || pending > 0
  return (
    <Page className="pt-4">
      <div className="mb-6 flex items-end justify-between gap-2">
        <h1 className="rule-top screen-title">{t('Profil')}</h1>
        <Link
          to="/profile/settings"
          aria-label={t('Nastavenia') + (pending > 0 ? ', ' + t('Čaká na schválenie: {n}', { n: pending }) : '')}
          title={t('Nastavenia')}
          className="relative flex size-11 shrink-0 items-center justify-center rounded-md border border-border-input text-text transition-colors hover:bg-surface"
        >
          <Settings className="size-5" aria-hidden />
          {attention && <span className="absolute -right-1 -top-1 size-3 rounded-pill bg-danger ring-2 ring-bg" aria-hidden />}
        </Link>
      </div>

      <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-10">
          {week && <WeekCard week={week.week} title={t('Tento týždeň')} client={week.client} unit={unit} />}
          <LatestWorkouts whose="mine" />
        </div>
        <div className="flex min-w-0 flex-col gap-10">
          <MyTraining coach={coach} />
          {coach && <CoachNumbers />}
        </div>
      </div>
    </Page>
  )
}
