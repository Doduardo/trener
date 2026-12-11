import { toDisplay, toUnit } from '../data/core'
import type { Unit } from '../data/core'

/** Slovak plural: 1 cvik, 2 to 4 cviky, 0 and 5 or more cvikov. */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one
  if (n >= 2 && n <= 4) return few
  return many
}

const dateFmt = new Intl.DateTimeFormat('sk-SK', { weekday: 'short', day: 'numeric', month: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('sk-SK', { hour: '2-digit', minute: '2-digit' })
const monthFmt = new Intl.DateTimeFormat('sk-SK', { month: 'long', year: 'numeric' })
const intFmt = new Intl.NumberFormat('sk-SK', { maximumFractionDigits: 0 })

export const fmtDate = (ms: number) => dateFmt.format(ms)
export const fmtTime = (ms: number) => timeFmt.format(ms)
export const fmtMonth = (ms: number) => monthFmt.format(ms)

export function fmtDuration(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000))
  if (min < 60) return min + ' min'
  return Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0') + ' min'
}

/** Volume in the display unit, no decimals, with a thin space for thousands. */
export function fmtVolume(kg: number, unit: Unit): string {
  return intFmt.format(toUnit(kg, unit)) + ' ' + unit
}

/** Seconds as m:ss, or h:mm:ss from an hour on: 45 → "0:45", 90 → "1:30". */
export function fmtSetTime(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? h + ':' + String(m).padStart(2, '0') + ':' + sec : m + ':' + sec
}

/** What was typed into a time field: "1:30" is 90 s, a bare "45" is 45 s. null for nothing or zero. */
export function parseSetTime(text: string): number | null {
  const t = text.trim()
  if (!/^\d+(:\d{1,2})?$/.test(t)) return null
  const [a, b] = t.split(':')
  const s = b === undefined ? Number(a) : Number(a) * 60 + Number(b)
  return s > 0 ? s : null
}

/** One set as short text: "80×8", "12" or "1:30", by what the exercise records. */
export function fmtSet(
  s: { weight_kg: number | null; reps: number | null; duration_s: number | null },
  unit: Unit,
  f: { weight: boolean; reps: boolean; duration: boolean },
): string {
  if (f.duration) return s.duration_s == null ? '' : fmtSetTime(s.duration_s)
  if (s.reps == null) return ''
  return f.weight && s.weight_kg != null ? toDisplay(s.weight_kg, unit) + '×' + s.reps : String(s.reps)
}

/** Default title for a workout that has none, by time of day. */
export function suggestedTitle(ms: number): string {
  const h = new Date(ms).getHours()
  if (h < 11) return 'Ranný tréning'
  if (h < 17) return 'Popoludňajší tréning'
  return 'Večerný tréning'
}

const eurWhole = new Intl.NumberFormat('sk-SK', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const eurCents = new Intl.NumberFormat('sk-SK', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Euro amount from cents: "25 €", "22,50 €", "-10 €". Whole amounts have no decimals. */
export function fmtMoney(cents: number): string {
  return (cents % 100 === 0 ? eurWhole : eurCents).format(cents / 100)
}

/** Cents as the text a money field edits: "25" or "22,5". */
export function moneyToInput(cents: number | null): string {
  return cents == null ? '' : String(cents / 100).replace('.', ',')
}

export function fmtSessions(n: number): string {
  return n + ' ' + plural(n, 'tréning', 'tréningy', 'tréningov')
}

/** yyyy-mm-dd in local time, as a date field wants it. */
export function toDateInput(ms: number): string {
  const d = new Date(ms)
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}

/** A date from a date field. Today keeps the current time, another day counts from noon. */
export function fromDateInput(text: string, nowMs: number): number {
  if (!text || text === toDateInput(nowMs)) return nowMs
  const [y, m, d] = text.split('-').map(Number)
  return new Date(y, m - 1, d, 12).getTime()
}

const MIN_REST = 10
const MAX_REST = 600

/** The default rest as typed ("90" or "1:30") in seconds, or null outside 10 s to 10 min. */
export function parseRest(text: string): number | null {
  const s = parseSetTime(text)
  return s != null && s >= MIN_REST && s <= MAX_REST ? s : null
}

/** How long ago, in words: "dnes", "včera", "pred 5 dňami", "pred 3 týždňami", "pred 2 mesiacmi". */
export function fmtAgo(ms: number, nowMs = Date.now()): string {
  const days = Math.floor((nowMs - ms) / 86_400_000)
  if (days <= 0) return 'dnes'
  if (days === 1) return 'včera'
  if (days < 14) return 'pred ' + days + ' dňami'
  if (days < 60) return 'pred ' + Math.floor(days / 7) + ' týždňami'
  return 'pred ' + Math.floor(days / 30) + ' mesiacmi'
}

export const WEEKDAY_SHORT = ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne']
export const WEEKDAY_LONG = ['Pondelok', 'Utorok', 'Streda', 'Štvrtok', 'Piatok', 'Sobota', 'Nedeľa']
const dayFmt = new Intl.DateTimeFormat('sk-SK', { day: 'numeric', month: 'numeric', timeZone: 'UTC' })
/** "7. 12." for a calendar day number (days since 1970-01-01). */
export const fmtDayMonth = (day: number) => dayFmt.format(day * 86_400_000)
