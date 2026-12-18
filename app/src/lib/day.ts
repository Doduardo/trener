import { useSyncExternalStore } from 'react'
import { dayOfDate } from '../data/plans'

/** Milliseconds from `now` to the next local midnight (23 or 25 hours on a daylight-saving day are handled by Date). */
export function msToNextDay(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()
}

// One shared "today" for every screen: a timer for midnight, and a fresh look whenever the app comes back, because a
// locked phone or a tab in the background runs no timers and can wake up days later.
let today = dayOfDate(new Date())
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined

function check() {
  const now = new Date()
  const day = dayOfDate(now)
  if (day !== today) {
    today = day
    for (const l of listeners) l()
  }
  clearTimeout(timer)
  timer = setTimeout(check, msToNextDay(now) + 1000)
}

function onVisible() {
  if (document.visibilityState === 'visible') check()
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    check()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', check)
    window.addEventListener('pageshow', check)
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', check)
      window.removeEventListener('pageshow', check)
    }
  }
}

/** Today as a calendar day number (see dayOfDate). It changes at midnight, also while a screen stays open. */
export function useDay(): number {
  return useSyncExternalStore(subscribe, () => today)
}
