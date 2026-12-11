import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { chargeFor, listClients } from '../data/clients'
import { deletePlan, PlanError, rescheduleSession, scheduleSession } from '../data/plans'
import { listRoutines } from '../data/routines'
import { logPastWorkout } from '../data/workouts'
import { useCurrentClient, useGymPlace } from '../hooks'
import { googleCalendarUrl } from '../lib/calendar'
import { fmtMoney, toDateInput } from '../lib/format'
import { Button } from './Button'
import { BottomSheet } from './Chrome'
import { Field, SelectField } from './Inputs'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'

/** A scheduled workout being changed. `date` is yyyy-mm-dd. */
export interface ScheduledEdit {
  planId: string
  clientId: string
  routineId: string
  date: string
  /** "HH:MM", empty when it has none. */
  time: string
}

const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'))
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'))

/** The moment of a yyyy-mm-dd date and "HH:MM" time, local; null for something that is not a date. */
function startOf(date: string, time: string): number | null {
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return null
  const [hh, mm] = /^\d{2}:\d{2}$/.test(time) ? time.split(':').map(Number) : [12, 0]
  return new Date(y, m - 1, d, hh, mm).getTime()
}

/** The next full five minutes from now, as "HH:MM". */
function soon(): string {
  // always ahead of now, so a new workout starts out as planned, not as already done
  const d = new Date(Math.ceil((Date.now() + 60_000) / 300_000) * 300_000)
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}

function ScheduleForm({ clientId: fixedClientId, editing, onDone }: { clientId?: string; editing?: ScheduledEdit; onDone: (message: string) => void }) {
  const clients = useLiveQuery(() => listClients(), [])
  const current = useCurrentClient()
  const gym = useGymPlace()
  const [pickedClient, setPickedClient] = useState(editing?.clientId ?? fixedClientId ?? '')
  const clientId = pickedClient || current?.id || clients?.[0]?.id || ''
  const routines = useLiveQuery(async () => (clientId ? (await listRoutines(clientId)).routines : undefined), [clientId])
  const [pickedRoutine, setPickedRoutine] = useState(editing?.routineId ?? '')
  const routineId = routines?.some((r) => r.routine.id === pickedRoutine) ? pickedRoutine : (routines?.[0]?.routine.id ?? '')
  const [date, setDate] = useState(() => editing?.date ?? toDateInput(Date.now()))
  const [time, setTime] = useState(() => editing?.time || soon())
  const [hh, mm] = time.split(':')
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const fixed = editing != null || fixedClientId != null
  const noRoutines = routines != null && routines.length === 0
  const client = clients?.find((c) => c.id === clientId)
  // A date and time that are already behind us mean the workout happened: it goes into the history and is charged
  const startMs = startOf(date, time)
  const past = startMs != null && startMs < Date.now()
  const price = client ? chargeFor(client) : 0
  const routineName = routines?.find((r) => r.routine.id === routineId)?.routine.name
  const guests = client && !client.is_self && client.email ? [client.email] : []
  const calendarUrl =
    editing && client && routineName
      ? googleCalendarUrl({ title: t('Tréning: ') + routineName + (client.is_self ? '' : ' (' + client.name + ')'), date, time, emails: guests, location: gym, details: t('Rutina: ') + routineName })
      : null

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!date) {
      setError(t('Vyber dátum.'))
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      if (past && startMs != null) {
        await logPastWorkout(clientId, routineId, startMs)
        if (editing) await deletePlan(editing.planId) // it is no longer planned, it happened
        onDone(price > 0 ? t('Tréning zapísaný, kredit znížený o ') + fmtMoney(price) + '.' : t('Tréning zapísaný do histórie.'))
        return
      }
      if (editing) await rescheduleSession(editing.planId, date, routineId, time)
      else await scheduleSession(clientId, routineId, date, time)
      onDone(editing ? t('Zmena uložená.') : t('Tréning naplánovaný.'))
    } catch (err) {
      setBusy(false)
      setError(err instanceof PlanError && err.code === 'bad_date' ? t('Toto nie je dátum.') : t('Nepodarilo sa uložiť. Skús to znova.'))
    }
  }

  async function cancel() {
    if (!editing || busy) return
    setBusy(true)
    try {
      await deletePlan(editing.planId)
      onDone(t('Naplánovanie zrušené.'))
    } catch {
      setBusy(false)
      setError(t('Nepodarilo sa zrušiť. Skús to znova.'))
    }
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-3">
      {!fixed && clients && (
        <SelectField
          label={t('Klient')}
          value={clientId}
          onChange={(e) => {
            setPickedClient(e.target.value)
            setPickedRoutine('')
          }}
          options={clients.map((c) => ({ value: c.id, label: c.is_self ? clientName(c) + t(' (tvoj tréning)') : c.name }))}
        />
      )}
      {noRoutines ? (
        <p className="rounded-md bg-surface-2 p-3 text-sm text-muted">{t('Tento klient zatiaľ nemá žiadnu rutinu. Vytvor ju najprv v časti Rutiny, potom sa dá naplánovať.')}</p>
      ) : (
        <SelectField
          label={t('Rutina')}
          value={routineId}
          onChange={(e) => setPickedRoutine(e.target.value)}
          options={(routines ?? []).map((r) => ({ value: r.routine.id, label: r.routine.name }))}
        />
      )}
      <Field label={t('Dátum')} type="date" value={date} onChange={(e) => setDate(e.target.value)} error={error} />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label={t('Hodina')} value={hh} onChange={(e) => setTime(e.target.value + ':' + mm)} options={HOURS} />
        <SelectField label={t('Minúta')} value={mm} onChange={(e) => setTime(hh + ':' + e.target.value)} options={MINUTES} />
      </div>
      {past && (
        <p className="rounded-md bg-surface-2 p-3 text-sm">{t('Tento čas už uplynul, tréning sa zapíše ako odtrénovaný.')}{' '}
          {client && !client.is_self && price > 0 ? t('Z kreditu klienta sa odpočíta {amount}.', { amount: fmtMoney(price) }) : t('Zobrazí sa v histórii.')}</p>
      )}
      <Button type="submit" size="lg" loading={busy} disabled={noRoutines || !routineId}>
        {past ? t('Zapísať odtrénovaný tréning') : editing ? t('Uložiť zmenu') : t('Naplánovať')}
      </Button>
      {calendarUrl && !past && (
        <div>
          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-pill bg-surface-2 px-4 text-base font-semibold"
          >
            <CalendarPlus className="size-5" aria-hidden />{' '}{t('Pridať do Google Kalendára')}</a>
          <p className="mt-1 text-sm text-muted">
            {guests.length > 0 ? t('Ako pozvaný hosť sa predvyplní ') + guests[0] + '.' : client && !client.is_self ? t('Klient nemá vyplnený e-mail, udalosť sa vytvorí bez pozvaných hostí.') : ''}
          </p>
        </div>
      )}
      {editing && (
        <Button type="button" variant="danger" size="lg" disabled={busy} onClick={() => void cancel()}>{t('Zrušiť naplánovanie')}</Button>
      )}
    </form>
  )
}

/** Put one workout on one day, or change or cancel one that is already there. */
export function ScheduleSheet({
  open,
  onClose,
  clientId,
  editing,
  onDone,
}: {
  open: boolean
  onClose: () => void
  /** Fixes the client, for the client's own page. */
  clientId?: string
  editing?: ScheduledEdit | null
  onDone: (message: string) => void
}) {
  return (
    <BottomSheet open={open} onClose={onClose} title={editing ? t('Naplánovaný tréning') : t('Naplánovať tréning')}>
      {open && (
        <ScheduleForm
          clientId={clientId}
          editing={editing ?? undefined}
          onDone={(m) => {
            onDone(m)
            onClose()
          }}
        />
      )}
    </BottomSheet>
  )
}
