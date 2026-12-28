import type { CSSProperties, MouseEvent } from 'react'
import { flushSync } from 'react-dom'

// A workout "flies" between the history list and its detail: the browser's view transition moves its title and date
// from where they were to where they land, and fades the rest. Where the browser has no view transitions (iOS before
// 18, older Androids) or motion is reduced, it is the usual screen change.

let flying = false

/** True once after a navigation made by fly(): the screen then skips its own slide-in, the flight is the animation. */
export function takeFlight(): boolean {
  const f = flying
  flying = false
  return f
}

const canFly = () => typeof document.startViewTransition === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches

/** The page stands still while the transition waits for the new screen, so it never waits longer than this. */
const LAND_MS = 200

/**
 * Make the navigation `go` a view transition, which waits (briefly) until `landed` finds the new screen drawn.
 * The wait must be a timer: the browser draws no frames until this callback is done, so requestAnimationFrame never
 * comes in here and the page froze until the browser gave up (4 s in Chrome).
 */
export function fly(go: () => void, landed: () => boolean) {
  if (!canFly()) return go()
  flying = true
  const flight = document.startViewTransition(async () => {
    flushSync(go)
    const t0 = performance.now()
    while (!landed() && performance.now() - t0 < LAND_MS) await new Promise((r) => setTimeout(r, 8))
  })
  // skipped by the browser (the app went to the background, another flight began): the screen has changed all the same
  flight.ready.catch(() => {})
}

/** The parts of one workout that fly, by name: its title and its date line. */
export const flightStyle = (workoutId: string, part: 'title' | 'when'): CSSProperties => ({ viewTransitionName: 'w' + part + '-' + workoutId })

/** Find a flying part of a workout on the screen. */
export const flightFound = (workoutId: string, tag: string) => document.querySelector(tag + '[data-flight="' + workoutId + '"]') != null

/** A click on a link to a workout: a plain click flies, one with a modifier key (new tab) is left to the browser. */
export function flyClick(e: MouseEvent, go: () => void, landed: () => boolean) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  fly(go, landed)
}

// The workout just saved on the finish screen: the history opens a place for it at the top and lights it for a moment.
let fresh: { id: string; at: number } | null = null
const FRESH_MS = 2500

/** Remember the workout that was just saved, for the history to greet it. */
export function markFresh(id: string) {
  fresh = { id, at: Date.now() }
}

/** Was this workout saved a moment ago? Read while the history first draws it. */
export function isFresh(id: string): boolean {
  return fresh != null && fresh.id === id && Date.now() - fresh.at < FRESH_MS && !matchMedia('(prefers-reduced-motion: reduce)').matches
}
