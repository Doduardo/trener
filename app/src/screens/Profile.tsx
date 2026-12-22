import { useDay } from '../lib/day'
import { useKeptQuery } from '../lib/kept'
import { ChevronRight, HardDriveDownload, SlidersHorizontal, Upload, UserCheck } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getBackupStatus } from '../data/backup'
import { listClients } from '../data/clients'
import { db } from '../data/db'
import { dayOfDate, weekdayOfDay } from '../data/plans'
import { useRestSeconds, useUnit } from '../hooks'
import { fmtAgo, fmtSetTime } from '../lib/format'
import { useSync } from '../sync/SyncProvider'
import { useApproval } from '../sync/approval'
import { plural } from '../lib/format'
import { useIsCoach } from '../lib/role'
import { AccountActions, AccountSection } from '../ui/Account'
import { CoachNumbers, Stat } from '../ui/CoachNumbers'
import { MonthCalendar } from '../ui/MonthCalendar'
import { Page } from '../ui/Page'
import { t } from '../i18n'

function Row({ to, icon, title, hint, warn }: { to: string; icon: ReactNode; title: string; hint: string; warn?: boolean }) {
  return (
    <li>
      <Link to={to} className="flex min-h-16 items-center gap-4 row-link py-3">
        <span className="flex size-6 shrink-0 items-center justify-center text-accent-text" aria-hidden>
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{title}</span>
          <span className={['block truncate text-sm', warn ? 'font-medium text-warning' : 'text-muted'].join(' ')}>{hint}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  )
}

/** Your own training: this week, this month, all time, and the calendar. "Ja" is a client like any other. */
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
  const weekStart = today - (weekdayOfDay(today) - 1)
  const now = new Date(today * 86_400_000) // a day number is a UTC midnight
  const monthStart = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 86_400_000)
  const week = days.filter((d) => d >= weekStart).length
  const month = days.filter((d) => d >= monthStart).length
  return (
    <section className="mb-6" aria-labelledby="mine-title">
      <h2 id="mine-title" className="meta slash mb-3">{t('Môj tréning')}</h2>
      {days.length > 0 && (
        <dl className="mb-4 grid grid-cols-3 gap-4 border-y border-border py-4">
          <Stat label={t('Tento týždeň')} value={String(week)} />
          <Stat label={t('Tento mesiac')} value={String(month)} />
          <Stat label={t('Spolu')} value={String(days.length)} accent />
        </dl>
      )}
      {days.length === 0 ? (
        <p className="border-y border-border py-4 text-muted">{coach ? t('Tvoje vlastné tréningy sa tu ukážu v kalendári. Klientov tréningy nájdeš v Histórii.') : t('Tvoje tréningy sa tu ukážu v kalendári.')}</p>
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

/** S13: the account, and a short list of where each setting lives. */
export function Profile() {
  const unit = useUnit()
  const rest = useRestSeconds()
  const backup = useKeptQuery('backup-status', () => getBackupStatus(), [])
  const synced = useSync() != null
  const coach = useIsCoach()
  const ap = useApproval()
  return (
    <Page className="pt-4">
      <div className="mb-6 flex items-end justify-between gap-2">
        <h1 className="rule-top screen-title">{t('Profil')}</h1>
        <AccountActions />
      </div>

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-12">
      <div>
      <AccountSection />

      <ul className="mb-8 ledger">
        <Row to="/profile/settings" icon={<SlidersHorizontal className="size-5" />} title={t('Nastavenia')} hint={unit + t(' · oddych ') + fmtSetTime(rest)} />
        <Row
          to="/profile/backup"
          icon={<HardDriveDownload className="size-5" />}
          title={t('Záloha a export')}
          hint={backup == null ? ' ' : backup.lastBackupAt == null ? t('Zatiaľ nezálohované') : t('Naposledy {when}', { when: fmtAgo(backup.lastBackupAt) })}
          warn={!synced && backup != null && backup.lastBackupAt == null}
        />
        {ap.admin && (
          <Row
            to="/profile/approval"
            icon={<UserCheck className="size-5" />}
            title={t('Schvaľovanie registrácií')}
            hint={ap.pending > 0 ? ap.pending + ' ' + plural(ap.pending, 'čaká na schválenie', 'čakajú na schválenie', 'čaká na schválenie') : ap.requireApproval ? t('Nikto nečaká') : t('Schvaľovanie je vypnuté')}
            warn={ap.pending > 0}
          />
        )}
        <Row to="/profile/import" icon={<Upload className="size-5" />} title={t('Import')} hint={coach ? t('Tréningy z CSV, viac klientov naraz') : t('Tréningy z CSV')} />
      </ul>

      {coach && <CoachNumbers />}
      </div>

      <MyTraining coach={coach} />
      </div>
    </Page>
  )
}
