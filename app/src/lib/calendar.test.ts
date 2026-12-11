import { describe, expect, it } from 'vitest'
import { googleCalendarUrl } from './calendar'

const params = (url: string | null) => Object.fromEntries(new URL(url!).searchParams)

describe('googleCalendarUrl', () => {
  it('fills in title, local start and end (one hour by default), and the guests', () => {
    const url = googleCalendarUrl({ title: 'Tréning: Tlak A (Ala)', date: '2026-12-15', time: '17:35', emails: ['ala@example.com', 'ala2@example.com'] })
    expect(url).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/render\?/)
    expect(params(url)).toMatchObject({
      action: 'TEMPLATE',
      text: 'Tréning: Tlak A (Ala)',
      dates: '20261215T173500/20261215T183500',
      add: 'ala@example.com,ala2@example.com',
    })
  })

  it('puts the place in when there is one', () => {
    expect(params(googleCalendarUrl({ title: 'x', date: '2026-12-15', time: '10:00', location: '  Hlavná 1, Košice ' })).location).toBe('Hlavná 1, Košice')
    expect(params(googleCalendarUrl({ title: 'x', date: '2026-12-15', time: '10:00', location: '  ' })).location).toBeUndefined()
  })

  it('rolls over midnight and month end', () => {
    expect(params(googleCalendarUrl({ title: 'x', date: '2026-12-31', time: '23:30', minutes: 90 })).dates).toBe('20261231T233000/20270101T010000')
  })

  it('is an all-day event when there is no time, and has no guests when there are no emails', () => {
    const p = params(googleCalendarUrl({ title: 'x', date: '2026-02-28', time: '', emails: [''] }))
    expect(p.dates).toBe('20260228/20260301')
    expect(p.add).toBeUndefined()
  })

  it('refuses something that is not a date', () => {
    expect(googleCalendarUrl({ title: 'x', date: '', time: '10:00' })).toBeNull()
  })
})
