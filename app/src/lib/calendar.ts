/** Where "add to calendar" goes. The event is made in the user's own Google Calendar; nothing is sent anywhere until they tap the link. */

export interface CalendarEvent {
  title: string
  /** yyyy-mm-dd, the local day */
  date: string
  /** "HH:MM" local, or empty for an all-day event */
  time: string
  minutes?: number
  details?: string
  /** Where it takes place, for example the gym's address. */
  location?: string
  /** Invited guests. */
  emails?: string[]
}

const pad = (n: number) => String(n).padStart(2, '0')
const stamp = (d: Date) => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate())
const stampTime = (d: Date) => stamp(d) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00'

/** A link that opens Google Calendar's "new event" form already filled in, or null for a date that is not one. */
export function googleCalendarUrl(e: CalendarEvent): string | null {
  const [y, m, d] = e.date.split('-').map(Number)
  if (!y || !m || !d) return null
  let dates: string
  if (/^\d{2}:\d{2}$/.test(e.time)) {
    const [hh, mm] = e.time.split(':').map(Number)
    const start = new Date(y, m - 1, d, hh, mm)
    const end = new Date(start.getTime() + (e.minutes ?? 60) * 60_000)
    dates = stampTime(start) + '/' + stampTime(end)
  } else {
    const day = new Date(y, m - 1, d)
    const next = new Date(y, m - 1, d + 1)
    dates = stamp(day) + '/' + stamp(next)
  }
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates })
  if (e.details) q.set('details', e.details)
  if (e.location?.trim()) q.set('location', e.location.trim())
  const guests = (e.emails ?? []).filter(Boolean)
  if (guests.length > 0) q.set('add', guests.join(','))
  return 'https://calendar.google.com/calendar/render?' + q.toString()
}
