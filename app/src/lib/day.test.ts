import { describe, expect, it } from 'vitest'
import { msToNextDay } from './day'

describe('msToNextDay', () => {
  it('counts to the next local midnight', () => {
    expect(msToNextDay(new Date(2027, 0, 13, 23, 50))).toBe(10 * 60_000)
    expect(msToNextDay(new Date(2027, 0, 13, 0, 0))).toBe(24 * 3_600_000)
  })
  it('lands on midnight on a daylight-saving day too', () => {
    const now = new Date(2027, 2, 28, 1, 0)
    const at = new Date(now.getTime() + msToNextDay(now))
    expect([at.getDate(), at.getHours(), at.getMinutes()]).toEqual([29, 0, 0])
  })
})
