import { describe, expect, it } from 'vitest'
import { dayOfDate } from '../data/plans'
import { fmtDate } from './format'
import { pastLabel } from './when'

describe('pastLabel', () => {
  const now = new Date(2026, 2, 1, 0, 10) // just after midnight on the first of a month
  const today = dayOfDate(now)
  it('says today and yesterday by the calendar, not by 24 hours', () => {
    expect(pastLabel(now.getTime(), today)).toBe('Dnes')
    expect(pastLabel(new Date(2026, 1, 28, 23, 50).getTime(), today)).toBe('Včera')
    expect(pastLabel(new Date(2026, 1, 28, 0, 0).getTime(), today)).toBe('Včera')
  })
  it('gives the date before that, and for a date ahead', () => {
    for (const d of [new Date(2026, 1, 27, 12), new Date(2026, 2, 2, 12)]) expect(pastLabel(d.getTime(), today)).toBe(fmtDate(d.getTime()))
  })
})
