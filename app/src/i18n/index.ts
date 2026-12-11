import { useSyncExternalStore } from 'react'
import { EN, EN_PLURALS } from './en'

/**
 * Two languages. The Slovak text IS the key: write `t('Začať tréning')` and English is looked up in src/i18n/en/*.ts,
 * Slovak (or any text with no English entry) is shown as it is. Placeholders are `{name}`: `t('Zostáva {n}', { n: 3 })`.
 */
export type Lang = 'sk' | 'en'

const KEY = 'seria-language'

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'sk' || saved === 'en') return saved
  } catch {
    // private mode: fall through to the phone's language
  }
  return /^(sk|cs)\b/i.test(typeof navigator === 'undefined' ? 'sk' : navigator.language) ? 'sk' : 'en'
}

let lang: Lang = detect()
const listeners = new Set<() => void>()
if (typeof document !== 'undefined') document.documentElement.lang = lang

export const getLang = (): Lang => lang

export function setLang(next: Lang): void {
  if (next === lang) return
  lang = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // the choice lasts until the page closes
  }
  if (typeof document !== 'undefined') document.documentElement.lang = next
  listeners.forEach((f) => f())
}

const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => void listeners.delete(f)
}

/** The language in use; a component that calls it draws again when the language changes. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, getLang)
}

/** Locale for Intl: Slovak, or British English (24-hour clock, day before month). */
export const locale = (): string => (lang === 'sk' ? 'sk-SK' : 'en-GB')

export function t(sk: string, params?: Record<string, string | number>): string {
  const text = lang === 'en' ? (EN[sk] ?? sk) : sk
  return params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : text
}

/** English singular and plural for a Slovak "one" form used with `plural()`, or undefined. */
export const englishPlural = (one: string): [string, string] | undefined => EN_PLURALS[one]

const cache = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>()

/** A date formatter in the language in use; made once per language and option set. */
export function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = 'd' + locale() + JSON.stringify(options)
  let f = cache.get(key)
  if (!f) cache.set(key, (f = new Intl.DateTimeFormat(locale(), options)))
  return f as Intl.DateTimeFormat
}

export function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = 'n' + locale() + JSON.stringify(options)
  let f = cache.get(key)
  if (!f) cache.set(key, (f = new Intl.NumberFormat(locale(), options)))
  return f as Intl.NumberFormat
}

/** Compare names in the order of the language in use. */
export const collate = (a: string, b: string): number => a.localeCompare(b, lang === 'sk' ? 'sk' : 'en')

/** A date formatter that can sit at the top of a file: it looks the language up each time it formats. */
export const lazyDate = (options: Intl.DateTimeFormatOptions) => ({
  format: (date: number | Date) => dateFormat(options).format(date),
})

/** The mark between whole and decimal part when showing a number: "82,5" in Slovak, "82.5" in English. */
export const decimalMark = (): string => (lang === 'sk' ? ',' : '.')
