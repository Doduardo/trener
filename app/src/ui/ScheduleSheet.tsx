import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { listClients } from '../data/clients'
import { deletePlan, PlanError, rescheduleSession, scheduleSession } from '../data/plans'
import { listRoutines } from '../data/routines'
import { useCurrentClient, useGymAddress } from '../hooks'
import { googleCalendarUrl } from '../lib/calendar'
import { toDateInput } from '../lib/format'
import { Button } from './Button'
import { BottomSheet } from './Chrome'
import { Field, SelectField } from './Inputs'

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

/** The next full five minutes from now, as "HH:MM". */
function soon(): string {
  const d = new Date(Date.now() + 4 * 60_000)
  d.setMinutes(Math.floor(d.getMinutes() / 5) * 5)
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}

function ScheduleForm({ clientId: fixedClientId, editing, onDone }: { clientId?: string; editing?: ScheduledEdit; onDone: (message: string) => void }) {
  const clients = useLiveQuery(() => listClients(), [])
  const current = useCurrentClient()
  const gym = useGymAddress()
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
  const routineName = routines?.find((r) => r.routine.id === routineId)?.routine.name
  const guests = client && !client.is_self && client.email ? [client.email] : []
  const calendarUrl =
    editing && client && routineName
      ? googleCalendarUrl({ title: 'Tréning: ' + routineName + (client.is_self ? '' : ' (' + client.name + ')'), date, time, emails: guests, location: gym, details: 'Rutina: ' + routineName })
      : null

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!date) {
      setError('Vyber dátum.')
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      if (editing) await rescheduleSession(editing.planId, date, routineId, time)
      else await scheduleSession(clientId, routineId, date, time)
      onDone(editing ? 'Zmena uložená.' : 'Tréning naplánovaný.')
    } catch (err) {
      setBusy(false)
      setError(err instanceof PlanError && err.code === 'bad_date' ? 'Toto nie je dátum.' : 'Nepodarilo sa uložiť. Skús to znova.')
    }
  }

  async function cancel() {
    if (!editing || busy) return
    setBusy(true)
    try {
      await deletePlan(editing.planId)
      onDone('Naplánovanie zrušené.')
    } catch {
      setBusy(false)
      setError('Nepodarilo sa zrušiť. Skús to znova.')
    }
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-3">
      {!fixed && clients && (
        <SelectField
          label="Klient"
          value={clientId}
          onChange={(e) => {
            setPickedClient(e.target.value)
            setPickedRoutine('')
          }}
          options={clients.map((c) => ({ value: c.id, label: c.is_self ? c.name + ' (tvoj tréning)' : c.name }))}
        />
      )}
      {noRoutines ? (
        <p className="rounded-md bg-surface-2 p-3 text-sm text-muted">Tento klient zatiaľ nemá žiadnu rutinu. Vytvor ju najprv v časti Rutiny, potom sa dá naplánovať.</p>
      ) : (
        <SelectField
          label="Rutina"
          value={routineId}
          onChange={(e) => setPickedRoutine(e.target.value)}
          options={(routines ?? []).map((r) => ({ value: r.routine.id, label: r.routine.name }))}
        />
      )}
      <Field label="Dátum" type="date" value={date} onChange={(e) => setDate(e.target.value)} min={editing ? undefined : toDateInput(Date.now())} error={error} />
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Hodina" value={hh} onChange={(e) => setTime(e.target.value + ':' + mm)} options={HOURS} />
        <SelectField label="Minúta" value={mm} onChange={(e) => setTime(hh + ':' + e.target.value)} options={MINUTES} />
      </div>
      <Button type="submit" size="lg" loading={busy} disabled={noRoutines || !routineId}>
        {editing ? 'Uložiť zmenu' : 'Naplánovať'}
      </Button>
      {calendarUrl && (
        <div>
          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-pill bg-surface-2 px-4 text-base font-semibold"
          >
            <CalendarPlus className="size-5" aria-hidden /> Pridať do Google Kalendára
          </a>
          <p className="mt-1 text-sm text-muted">
            {guests.length > 0 ? 'Ako pozvaný hosť sa predvyplní ' + guests[0] + '.' : client && !client.is_self ? 'Klient nemá vyplnený e-mail, udalosť sa vytvorí bez pozvaných hostí.' : ''}
          </p>
        </div>
      )}
      {editing && (
        <Button type="button" variant="danger" size="lg" disabled={busy} onClick={() => void cancel()}>
          Zrušiť naplánovanie
        </Button>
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
    <BottomSheet open={open} onClose={onClose} title={editing ? 'Naplánovaný tréning' : 'Naplánovať tréning'}>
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
