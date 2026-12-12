import { useCoachOverview } from '../hooks'
import { fmtMoney } from '../lib/format'
import { t } from '../i18n'

/** One cell of a grouped stat card. `accent` marks the one number that matters most. */
export function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="bg-surface p-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={['tnum text-2xl font-bold', accent ? 'text-accent-text' : ''].join(' ')}>{value}</dd>
    </div>
  )
}

/** The week and the month in four numbers. Shown on the profile; nothing while there are no clients. */
export function CoachNumbers() {
  const overview = useCoachOverview()
  if (!overview || overview.activeClients === 0) return null
  return (
    <section className="mb-6" aria-labelledby="numbers-title">
      <h2 id="numbers-title" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t('Čísla')}</h2>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-border shadow-card">
        <Stat label={t('Tréningov za 7 dní')} value={String(overview.sessions7)} />
        <Stat label={t('Tréningov za 30 dní')} value={String(overview.sessions30)} />
        <Stat label={t('Prijaté za 30 dní')} value={fmtMoney(overview.paid30Cents)} accent />
        <Stat label={overview.owedCents > 0 ? t('Dlhy spolu') : t('Klientov')} value={overview.owedCents > 0 ? fmtMoney(overview.owedCents) : String(overview.activeClients)} />
      </dl>
    </section>
  )
}
