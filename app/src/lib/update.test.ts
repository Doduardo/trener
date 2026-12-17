import { describe, expect, it } from 'vitest'
import { canUpdateNow, FRESH_MS } from './update'

describe('when a waiting new version may reload the app', () => {
  it('never while a workout is running', () => {
    expect(canUpdateNow({ workoutActive: true, hidden: true, sinceOpenMs: 0 })).toBe(false)
  })
  it('right after the app opened, or while it is in the background', () => {
    expect(canUpdateNow({ workoutActive: false, hidden: false, sinceOpenMs: 500 })).toBe(true)
    expect(canUpdateNow({ workoutActive: false, hidden: true, sinceOpenMs: 3_600_000 })).toBe(true)
  })
  it('not while the person is using it', () => {
    expect(canUpdateNow({ workoutActive: false, hidden: false, sinceOpenMs: FRESH_MS + 1 })).toBe(false)
  })
})
