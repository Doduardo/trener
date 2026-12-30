import { describe, expect, it } from 'vitest'
import { pinShift } from './pinBars'

describe('pinShift', () => {
  it('is 0 on a healthy page', () => expect(pinShift({ offsetTop: 0, height: 800, scale: 1 }, 800)).toBe(0))
  it('is the shift left after the keyboard', () => expect(pinShift({ offsetTop: 24, height: 800, scale: 1 }, 800)).toBe(24))
  it('covers a page left at the height it had with the keyboard', () => expect(pinShift({ offsetTop: 0, height: 800, scale: 1 }, 500)).toBe(300))
  it('is 0 while the keyboard is open', () => expect(pinShift({ offsetTop: 100, height: 460, scale: 1 }, 800)).toBe(0))
  it('is 0 when zoomed in, and for a gap too big to be this bug', () => {
    expect(pinShift({ offsetTop: 500, height: 400, scale: 2 }, 800)).toBe(0)
    expect(pinShift({ offsetTop: 0, height: 800, scale: 1 }, 10)).toBe(0)
  })
})
