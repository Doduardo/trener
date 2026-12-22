import type { Credit } from '../data/clients'
import { fmtMoney, fmtSessions } from '../lib/format'
import { t } from '../i18n'

type Tone = 'ok' | 'low' | 'owes' | 'none'

function toneOf(c: Credit): Tone {
  if (c.balanceCents < 0) return 'owes'
  if (c.remainingSessions == null) return 'none'
  return c.remainingSessions <= 1 ? 'low' : 'ok'
}

/** The small credit tag in lists: coloured words, no box. */
const textTone: Record<Tone, string> = { ok: 'text-success', low: 'text-warning', owes: 'text-danger-text', none: 'text-text' }

const toneClass: Record<Tone, string> = {
  ok: 'bg-success-soft text-success',
  low: 'bg-warning-soft text-warning',
  owes: 'bg-danger-soft text-danger-text',
  none: 'bg-surface-2 text-text',
}

/** One sentence about what the credit covers. The same words everywhere it is shown. */
export function creditSummary(c: Credit): string {
  if (c.balanceCents < 0) return t('Dlh {amount}', { amount: fmtMoney(-c.balanceCents) })
  if (c.remainingSessions == null) return t('Cena tréningu nie je nastavená')
  if (c.remainingSessions === 0) return t('Kredit nestačí na ďalší tréning')
  return t('Zostáva ') + fmtSessions(c.remainingSessions)
}

/** The balance, the sessions it covers, and the price per session. Colour backs the words, never replaces them. */
export function CreditCard({ credit, compact }: { credit: Credit; compact?: boolean }) {
  const tone = toneOf(credit)
  return (
    <section aria-label={t('Kredit')} className={['rounded-lg p-4', toneClass[tone]].join(' ')}>
      <p className="text-sm font-medium">{t('Kredit')}</p>
      <p className="figure text-4xl">{fmtMoney(credit.balanceCents)}</p>
      <p className="text-base font-semibold">{creditSummary(credit)}</p>
      {!compact && credit.priceCents > 0 && <p className="tnum text-sm">{t('Cena tréningu {fmtMoney}', { fmtMoney: fmtMoney(credit.priceCents) })}</p>}
    </section>
  )
}

/** Short version for lists: only the figure (sessions left, or the debt in money); the words are read out and shown on the client's page. */
export function CreditBadge({ credit, chip }: { credit: Credit; /** A small tinted tag that sits right after a name, instead of a bare figure at the edge. */ chip?: boolean }) {
  const tone = toneOf(credit)
  if (tone === 'none') return null
  const owes = credit.balanceCents < 0
  const sessions = credit.remainingSessions ?? 0
  const short = owes ? '−' + fmtMoney(-credit.balanceCents) : String(sessions)
  const full = owes ? t('Dlh {amount}', { amount: fmtMoney(-credit.balanceCents) }) : sessions === 0 ? t('Bez kreditu') : fmtSessions(sessions)
  return (
    <span className={chip ? ['tnum inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 text-[15px] font-bold leading-none', toneClass[tone]].join(' ') : ['tnum shrink-0 text-xl font-bold leading-6', textTone[tone]].join(' ')}>
      <span aria-hidden>{short}</span>
      <span className="sr-only">{full}</span>
    </span>
  )
}

/** The credit in a table cell: what is left, or what is owed, in words. */
export function CreditText({ credit }: { credit: Credit }) {
  const tone = toneOf(credit)
  if (tone === 'none') return <span className="text-muted">–</span>
  const text = credit.balanceCents < 0 ? t('Dlh {amount}', { amount: fmtMoney(-credit.balanceCents) }) : credit.remainingSessions === 0 ? t('Bez kreditu') : fmtSessions(credit.remainingSessions ?? 0)
  return <span className={['tnum font-semibold', tone === 'ok' ? 'text-text' : textTone[tone]].join(' ')}>{text}</span>
}

/** The credit on one line, for screens where it should not take room: the balance and what it covers. */
export function CreditRow({ credit }: { credit: Credit }) {
  const tone = toneOf(credit)
  return (
    <section aria-label={t('Kredit')} className={['flex min-h-12 items-center justify-between gap-3 rounded-lg px-4 py-2', toneClass[tone]].join(' ')}>
      <p className="tnum text-lg font-bold">{fmtMoney(credit.balanceCents)}</p>
      <p className="text-right text-sm font-semibold">{creditSummary(credit)}</p>
    </section>
  )
}
