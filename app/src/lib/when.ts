import type { Reason } from '../data/overview'
import { dayOfDate, weekdayOfDay } from '../data/plans'
import { fmtDate, fmtDayMonth, fmtMoney, plural, weekdayShort } from './format'
import { t } from '../i18n'

/** "Dnes", "Zajtra", or the weekday and date, for a calendar day counted from today. */
export function dayLabel(day: number, today: number): string {
  if (day === today) return t('Dnes')
  if (day === today + 1) return t('Zajtra')
  return weekdayShort()[weekdayOfDay(day) - 1] + ' ' + fmtDayMonth(day)
}

/** "Dnes", "Včera", or the weekday and date, for something that already happened. */
export function pastLabel(ms: number, today: number): string {
  const day = dayOfDate(new Date(ms))
  if (day === today) return t('Dnes')
  if (day === today - 1) return t('Včera')
  return fmtDate(ms)
}

/** One short phrase for each reason a client needs a look. The words carry the meaning, the colour only backs it. */
export function reasonText(r: Reason): string {
  switch (r.kind) {
    case 'owes':
      return t('Dlh {amount}', { amount: fmtMoney(r.cents) })
    case 'no_credit':
      return t('Bez kreditu')
    case 'low':
      return t('Kredit na 1 tréning')
    case 'quiet':
      return t('Bez tréningu {n} {days}', { n: r.days, days: plural(r.days, 'deň', 'dni', 'dní') })
    case 'missed':
      return t('Vynechal {n} {workouts} z plánu', { n: r.count, workouts: plural(r.count, 'tréning', 'tréningy', 'tréningov') })
  }
}

export const reasonTone = (r: Reason) =>
  r.kind === 'owes' ? 'text-danger-text' : r.kind === 'low' || r.kind === 'no_credit' ? 'text-warning' : 'text-muted'
