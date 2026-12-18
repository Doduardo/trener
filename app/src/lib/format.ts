import { toDisplay, toUnit } from '../data/core'
import type { Unit } from '../data/core'
import { dateFormat, englishPlural, getLang, numberFormat, t } from '../i18n'

/** Slovak plural: 1 cvik, 2 to 4 cviky, 0 and 5 or more cvikov. */
export function plural(n: number, one: string, few: string, many: string): string {
  if (getLang() === 'en') {
    const en = englishPlural(one)
    if (en) return n === 1 ? en[0] : en[1]
  }
  if (n === 1) return one
  if (n >= 2 && n <= 4) return few
  return many
}

export const fmtDate = (ms: number) => dateFormat({ weekday: 'short', day: 'numeric', month: 'numeric' }).format(ms)
export const fmtTime = (ms: number) => dateFormat({ hour: '2-digit', minute: '2-digit' }).format(ms)
export const fmtMonth = (ms: number) => dateFormat({ month: 'long', year: 'numeric' }).format(ms)

export function fmtDuration(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000))
  if (min < 60) return min + ' min'
  return Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0') + ' min'
}

/** Volume in the display unit, no decimals, with a thin space for thousands. */
export function fmtVolume(kg: number, unit: Unit): string {
  return numberFormat({ maximumFractionDigits: 0 }).format(toUnit(kg, unit)) + ' ' + unit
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
  if (f.duration) {
    const time = s.duration_s == null ? '' : fmtSetTime(s.duration_s)
    if (!f.weight) return time
    const weight = s.weight_kg == null ? '' : toDisplay(s.weight_kg, unit)
    return weight && time ? weight + ' · ' + time : weight || time
  }
  if (s.reps == null) return ''
  return f.weight && s.weight_kg != null ? toDisplay(s.weight_kg, unit) + '×' + s.reps : String(s.reps)
}

/** A record set as words: "100×5 kg", "14 opakovaní" or "1:30". */
export function fmtRecord(
  s: { weight_kg: number | null; reps: number | null; duration_s: number | null },
  unit: Unit,
  f: { weight: boolean; reps: boolean; duration: boolean },
): string {
  const text = fmtSet(s, unit, f)
  if (f.weight && s.weight_kg != null) return text + ' ' + unit
  if (!f.duration && s.reps != null) return text + ' ' + plural(s.reps, 'opakovanie', 'opakovania', 'opakovaní')
  return text
}

/** Default title for a workout that has none, by time of day. */
export function suggestedTitle(ms: number): string {
  const h = new Date(ms).getHours()
  if (h < 11) return t('Ranný tréning')
  if (h < 17) return t('Popoludňajší tréning')
  return t('Večerný tréning')
}

const eurWhole = () => numberFormat({ style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const eurCents = () => numberFormat({ style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Euro amount from cents: "25 €", "22,50 €", "-10 €". Whole amounts have no decimals. */
export function fmtMoney(cents: number): string {
  return (cents % 100 === 0 ? eurWhole() : eurCents()).format(cents / 100)
}

/** Cents as the text a money field edits: "25" or "22,5". */
export function moneyToInput(cents: number | null): string {
  return cents == null ? '' : String(cents / 100).replace('.', getLang() === 'sk' ? ',' : '.')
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
  if (days <= 0) return t('dnes')
  if (days === 1) return t('včera')
  if (days < 14) return t('pred {n} dňami', { n: days })
  if (days < 60) return t('pred {n} týždňami', { n: Math.floor(days / 7) })
  return t('pred {n} mesiacmi', { n: Math.floor(days / 30) })
}

const WEEKDAYS_SK = ['Pondelok', 'Utorok', 'Streda', 'Štvrtok', 'Piatok', 'Sobota', 'Nedeľa']
const SHORT_SK = ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne']
const WEEKDAYS_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const SHORT_EN = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
/** Weekday names, Monday first, in the language in use. Call it when drawing: the language can change. */
export const weekdayShort = (): string[] => (getLang() === 'sk' ? SHORT_SK : SHORT_EN)
export const weekdayLong = (): string[] => (getLang() === 'sk' ? WEEKDAYS_SK : WEEKDAYS_EN)
/** "7. 12." (Slovak) or "07/12" (English) for a calendar day number (days since 1970-01-01). */
export const fmtDayMonth = (day: number) => dateFormat({ day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(day * 86_400_000)

/** A workout's running number as it is shown: 14 becomes "#014". */
export const fmtNo = (n: number) => '#' + String(n).padStart(3, '0')
