import type { Reason } from '../data/overview'
import { weekdayOfDay } from '../data/plans'
import { fmtDayMonth, fmtMoney, plural, WEEKDAY_SHORT } from './format'

/** "Dnes", "Zajtra", or the weekday and date, for a calendar day counted from today. */
export function dayLabel(day: number, today: number): string {
  if (day === today) return 'Dnes'
  if (day === today + 1) return 'Zajtra'
  return WEEKDAY_SHORT[weekdayOfDay(day) - 1] + ' ' + fmtDayMonth(day)
}

/** One short phrase for each reason a client needs a look. The words carry the meaning, the colour only backs it. */
export function reasonText(r: Reason): string {
  switch (r.kind) {
    case 'owes':
      return 'Dlh ' + fmtMoney(r.cents)
    case 'no_credit':
      return 'Bez kreditu'
    case 'low':
      return 'Kredit na 1 tréning'
    case 'quiet':
      return 'Bez tréningu ' + r.days + ' ' + plural(r.days, 'deň', 'dni', 'dní')
    case 'missed':
      return 'Vynechal ' + r.count + ' ' + plural(r.count, 'tréning', 'tréningy', 'tréningov') + ' z plánu'
  }
}

export const reasonTone = (r: Reason) =>
  r.kind === 'owes' ? 'bg-danger-soft text-danger' : r.kind === 'low' || r.kind === 'no_credit' ? 'bg-warning-soft text-warning' : 'bg-surface-2 text-text'
