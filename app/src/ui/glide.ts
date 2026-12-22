import { useState } from 'react'
import type { CSSProperties } from 'react'

/**
 * How far a selection moved on its last change (0 before any change), and whether it has moved at all, for an
 * indicator that glides like the tab bar's pill: it must not slide in on first paint, and stretches more over a
 * longer way.
 */
export function useHops(index: number): { hops: number; moved: boolean } {
  const [state, setState] = useState({ index, hops: 0, moved: false })
  if (state.index !== index) {
    // the React way to remember the previous value: set state during render, React renders again at once
    const next = { index, hops: Math.abs(index - state.index), moved: true }
    setState(next)
    return next
  }
  return state
}

/** The stretch of the liquid keyframe (arete-liquid): a little more for every option passed, up to three. */
export const stretch = (hops: number, per = 0.18): CSSProperties => ({ '--stretch': String(1 + Math.min(hops, 3) * per) }) as CSSProperties
