import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Play } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getCredit, listClients, setCurrentClient } from '../data/clients'
import { listWorkouts, startWorkout } from '../data/workouts'
import { useActiveWorkout, useAgenda, useCredit, useCurrentClient, useRoutines, useStartRoutine, useUnit } from '../hooks'
import { fmtDate, fmtDayMonth, fmtDuration, fmtTime, fmtVolume, plural, WEEKDAY_SHORT } from '../lib/format'
import { Button } from '../ui/Button'
import { BottomSheet, ClientSwitcher } from '../ui/Chrome'
import { CreditBadge, CreditCard } from '../ui/Credit'
import { formatClock, useTick } from '../ui/Workout'

/** S01: start a workout, or carry on with the one in progress. */
export function Home() {
  const navigate = useNavigate()
  const client = useCurrentClient()
  const active = useActiveWorkout()
  const unit = useUnit()
  const credit = useCredit(client?.id)
  const [picking, setPicking] = useState(false)
  const choices = useLiveQuery(async () => {
    const clients = await listClients()
    return Promise.all(clients.map(async (c) => ({ client: c, credit: await getCredit(c.id) })))
  }, [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const last = useLiveQuery(async () => (client ? (await listWorkouts(client.id, 1))[0] : undefined), [client?.id])
  const routines = useRoutines(client?.id)?.routines ?? []
  const routineStart = useStartRoutine(client?.id)
  const agenda = useAgenda(client?.id)
  useTick(1000, active != null)

  async function start() {
    if (!client || busy) return
    setBusy(true)
    setError(null)
    try {
      await startWorkout(client.id)
      navigate('/workout')
    } catch {
      setError('Tréning sa nepodarilo spustiť. Skús to znova.')
      setBusy(false)
    }
  }

  return (
    <main className="pt-4">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-bold">Tréning</h1>
        <ClientSwitcher
          name={client?.name ?? ''}
          single={choices != null && choices.length < 2}
          locked={active != null}
          onOpen={() => setPicking(true)}
        />
      </header>

      {active ? (
        <section className="rounded-lg bg-accent-soft p-4 text-accent" aria-label="Prebiehajúci tréning">
          <p className="text-lg font-semibold">Tréning prebieha</p>
          <p className="tnum mb-3 text-sm">
            {formatClock((Date.now() - active.workout.started_at) / 1000)} · {active.exercises.length}{' '}
            {plural(active.exercises.length, 'cvik', 'cviky', 'cvikov')}
          </p>
          <Link
            to="/workout"
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-md bg-accent px-6 font-semibold text-on-accent"
          >
            <Play className="size-4" aria-hidden /> Pokračovať v tréningu
          </Link>
        </section>
      ) : (
        <Button size="lg" className="w-full" onClick={start} loading={busy} disabled={!client}>
          <Play className="size-4" aria-hidden /> Začať prázdny tréning
        </Button>
      )}
      {client && !client.is_self && credit && !active && (
        <div className="mt-4">
          <CreditCard credit={credit} />
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}

      {!active && agenda && (agenda.today.length > 0 || agenda.next) && (
        <section className="mt-8" aria-labelledby="plan-title">
          <h2 id="plan-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
            Podľa plánu
          </h2>
          {routineStart.error && agenda.today.length > 0 && (
            <p role="alert" className="mb-2 text-sm text-danger">
              {routineStart.error}
            </p>
          )}
          {agenda.today.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {agenda.today.map((s) => (
                <li key={s.plan_id + s.routine_id}>
                  <button
                    type="button"
                    disabled={routineStart.busy || !client}
                    onClick={() => void routineStart.start(s.routine_id)}
                    className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg bg-accent-soft p-3 text-left disabled:opacity-50"
                  >
                    <span className="min-w-0">
                      <span className="block break-words text-base font-semibold text-accent">{s.routine_name}</span>
                      <span className="block text-sm text-muted">
                        Dnes · {s.plan_name}, týždeň {s.week}
                        {s.done && ' · hotovo'}
                      </span>
                    </span>
                    {s.done ? <Check className="size-5 shrink-0 text-accent" aria-label="Dnes už odtrénované" /> : <Play className="size-5 shrink-0 text-accent" aria-label="Začať rutinu" />}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg bg-surface p-3 text-sm text-muted shadow-card">Dnes je podľa plánu voľno.</p>
          )}
          {agenda.next && (
            <p className="mt-2 text-sm text-muted">
              Ďalší: {WEEKDAY_SHORT[((((agenda.next.day + 3) % 7) + 7) % 7)].toLowerCase()} {fmtDayMonth(agenda.next.day)} · {agenda.next.sessions.map((s) => s.routine_name).join(', ')}
            </p>
          )}
        </section>
      )}

      {!active && (
        <section className="mt-8" aria-labelledby="routines-title">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="routines-title" className="text-sm font-semibold uppercase tracking-wide text-muted">
              Rutiny
            </h2>
            <Link to="/routines" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent">
              {routines.length > 0 ? 'Všetky rutiny' : 'Vytvoriť rutinu'}
            </Link>
          </div>
          {routineStart.error && (
            <p role="alert" className="mb-2 text-sm text-danger">
              {routineStart.error}
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {routines.slice(0, 3).map(({ routine, exerciseCount }) => (
              <li key={routine.id}>
                <button
                  type="button"
                  disabled={routineStart.busy || !client}
                  onClick={() => void routineStart.start(routine.id)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg bg-surface p-3 text-left shadow-card disabled:opacity-50"
                >
                  <span className="min-w-0">
                    <span className="block break-words text-base font-semibold">{routine.name}</span>
                    <span className="block text-sm text-muted">
                      {exerciseCount} {plural(exerciseCount, 'cvik', 'cviky', 'cvikov')}
                    </span>
                  </span>
                  <Play className="size-5 shrink-0 text-accent" aria-label="Začať rutinu" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {last && (
        <section className="mt-8" aria-labelledby="last-title">
          <h2 id="last-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
            Posledný tréning
          </h2>
          <Link to={'/history/' + last.workout.id} className="block rounded-lg bg-surface p-4 shadow-card">
            <p className="text-base font-semibold">{last.workout.title || 'Tréning'}</p>
            <p className="tnum text-sm text-muted">
              {fmtDate(last.workout.started_at)} · {fmtTime(last.workout.started_at)} ·{' '}
              {fmtDuration((last.workout.ended_at ?? last.workout.started_at) - last.workout.started_at)}
            </p>
            <p className="tnum mt-1 text-sm">
              {last.exercises.length} {plural(last.exercises.length, 'cvik', 'cviky', 'cvikov')} · {last.setCount}{' '}
              {plural(last.setCount, 'séria', 'série', 'sérií')}
              {last.volumeKg > 0 && ' · ' + fmtVolume(last.volumeKg, unit)}
            </p>
          </Link>
        </section>
      )}
      <BottomSheet open={picking} onClose={() => setPicking(false)} title="Pre koho trénuješ?">
        <ul className="flex flex-col gap-2">
          {choices?.map(({ client: c, credit: cr }) => (
            <li key={c.id}>
              <button
                type="button"
                aria-current={c.id === client?.id ? 'true' : undefined}
                onClick={async () => {
                  await setCurrentClient(c.id)
                  setPicking(false)
                }}
                className={[
                  'flex min-h-14 w-full items-center justify-between gap-3 rounded-lg p-3 text-left',
                  c.id === client?.id ? 'bg-accent-soft text-accent' : 'bg-surface-2',
                ].join(' ')}
              >
                <span className="min-w-0 truncate text-base font-semibold">{c.is_self ? c.name + ' (tvoj tréning)' : c.name}</span>
                {!c.is_self && <CreditBadge credit={cr} />}
              </button>
            </li>
          ))}
        </ul>
      </BottomSheet>
    </main>
  )
}
