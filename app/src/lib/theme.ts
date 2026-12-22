import { useSyncExternalStore } from 'react'

/** Dark is the main SOKRATES look. "system" follows the phone's own setting. */
export type Theme = 'dark' | 'light' | 'system'

const KEY = 'seria-theme'
const listeners = new Set<() => void>()

function read(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'system' || v === 'dark') return v
  } catch {
    // storage blocked: the default
  }
  return 'dark'
}

let current: Theme = typeof localStorage === 'undefined' ? 'dark' : read()

const prefersLight = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches

/** The palette actually shown. */
export const resolvedTheme = (): 'dark' | 'light' => (current === 'system' ? (prefersLight() ? 'light' : 'dark') : current)

/** The colour of the phone's status bar: the page background of each theme. */
const BAR = { dark: '#151412', light: '#f1ece3' }

/** Put the choice on <html> (the tokens read data-theme) and colour the phone's status bar to match. */
export function applyTheme(): void {
  if (typeof document === 'undefined') return
  const shown = resolvedTheme()
  document.documentElement.dataset.theme = shown
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[shown])
}

export function setTheme(next: Theme): void {
  if (next === current) return
  current = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // the choice lasts until the page closes
  }
  applyTheme()
  listeners.forEach((f) => f())
}

/** Call once at start: shows the saved choice and follows the phone while "system" is chosen. */
export function startTheme(): void {
  applyTheme()
  if (typeof matchMedia === 'function') {
    matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      if (current === 'system') applyTheme()
    })
  }
}

const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => void listeners.delete(f)
}

export const useTheme = (): Theme => useSyncExternalStore(subscribe, () => current, () => current)
