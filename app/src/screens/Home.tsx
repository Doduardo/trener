import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarPlus, Check, ChevronRight, ClipboardList, Play, Plus, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { setCurrentClient } from '../data/clients'
import { listWorkouts, startWorkout } from '../data/workouts'
import { useActiveWorkout, useCredit, useCurrentClient, useRecentClients, useStartFor, useToday, useUnit, useUpcoming } from '../hooks'
import { dayOfDate, weekdayOfDay } from '../data/plans'
import { fmtDate, fmtDayMonth, fmtDuration, fmtTime, fmtVolume, plural, WEEKDAY_SHORT } from '../lib/format'
import { Button } from '../ui/Button'
import { ClientPicker } from '../ui/ClientPicker'
import { ScheduleSheet } from '../ui/ScheduleSheet'
import type { ScheduledEdit } from '../ui/ScheduleSheet'
import { Toast } from '../ui/Chrome'
import { ClientRoutines } from '../ui/ClientRoutines'
import { CreditRow } from '../ui/Credit'
import { formatClock, useTick } from '../ui/Workout'

/** S01: start a workout, or carry on with the one in progress. */
export function Home() {
  const navigate = useNavigate()
  const client = useCurrentClient()
  const active = useActiveWorkout()
  const unit = useUnit()
  const credit = useCredit(client?.id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const last = useLiveQuery(async () => (client ? (await listWorkouts(client.id, 1))[0] : undefined), [client?.id])
  const starter = useStartFor()
  const upcoming = useUpcoming()
  const [scheduling, setScheduling] = useState<{ editing?: ScheduledEdit } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [todayDay] = useState(() => dayOfDate(new Date()))
  const today = useToday()
  const recent = useRecentClients()
  useTick(1000, active != null)

  async function switchTo(id: string) {
    try {
      await setCurrentClient(id)
    } catch {
      // a workout is in progress: the chips are disabled then, nothing to do
    }
  }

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
        <h1 className="text-[34px] font-bold leading-10">Tréning</h1>
        <ClientPicker />
      </header>

      {!active && recent && recent.length >= 2 && (
        <div role="group" aria-label="Nedávni klienti" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {recent.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === client?.id}
              onClick={() => void switchTo(c.id)}
              className={['min-h-10 shrink-0 rounded-pill px-4 text-sm font-semibold', c.id === client?.id ? 'bg-accent text-on-accent' : 'bg-surface-2 text-text'].join(' ')}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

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
        <Button variant="secondary" className="w-full justify-start gap-3" onClick={start} loading={busy} disabled={!client}>
          <Plus className="size-5" aria-hidden /> Začať prázdny tréning
        </Button>
      )}
      {client && !client.is_self && credit && !active && (credit.balanceCents !== 0 || credit.remainingSessions != null) && (
        <div className="mt-3">
          <CreditRow credit={credit} />
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}

      {starter.error && (
        <p role="alert" className="mt-3 rounded-md bg-danger-soft p-3 text-sm text-danger" onClick={starter.clearError}>
          {starter.error}
        </p>
      )}

      {!active && today && (
        <section className="mt-8" aria-labelledby="plan-title">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 id="plan-title" className="text-lg font-bold">
              Dnes
            </h2>
            <button type="button" onClick={() => setScheduling({})} className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-surface-2 px-4 text-sm font-semibold">
              <CalendarPlus className="size-4" aria-hidden /> Naplánovať
            </button>
          </div>
          {today.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {today.map(({ client: c, session: sn }) => (
                <li key={c.id + sn.plan_id + sn.routine_id}>
                  <Link to={'/routines/' + sn.routine_id} className="flex min-h-16 w-full items-center justify-between gap-3 rounded-lg bg-accent-soft p-3 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-accent">{c.is_self ? c.name + ' (tvoj tréning)' : c.name}</span>
                      <span className="block break-words text-base font-semibold">{sn.routine_name}</span>
                      <span className="block text-sm text-muted">
                        {sn.single ? (sn.time ? sn.time + ' · ' : '') + 'Naplánovaný tréning' : sn.plan_name + ', týždeň ' + sn.week}
                        {sn.done && ' · hotovo'}
                      </span>
                    </span>
                    {sn.done ? <Check className="size-5 shrink-0 text-accent" aria-label="Dnes už odtrénované" /> : <ChevronRight className="size-5 shrink-0 text-accent" aria-hidden />}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg bg-surface p-3 text-sm text-muted shadow-card">Dnes nie je nič naplánované.</p>
          )}

          {upcoming && upcoming.length > 0 && (
            <div className="mt-5">
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Naplánované</h3>
              <ul className="flex flex-col gap-2">
                {upcoming.slice(0, 3).map(({ client: c, session: sn }) => {
                  const label = sn.day - todayDay === 1 ? 'Zajtra' : WEEKDAY_SHORT[weekdayOfDay(sn.day) - 1] + ' ' + fmtDayMonth(sn.day)
                  const body = (
                    <>
                      <span className="w-20 shrink-0 text-sm font-semibold text-accent">
                        {label}
                        {sn.time && <span className="block text-sm font-normal text-muted">{sn.time}</span>}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-base font-semibold">{sn.routine_name}</span>
                        <span className="block truncate text-sm text-muted">{c.is_self ? c.name + ' (tvoj tréning)' : c.name}</span>
                      </span>
                    </>
                  )
                  const row = 'flex min-h-14 w-full items-center gap-3 rounded-lg bg-surface p-3 text-left shadow-card'
                  return (
                    <li key={sn.plan_id + sn.day + sn.routine_id}>
                      {sn.single ? (
                        <button
                          type="button"
                          className={row}
                          onClick={() => setScheduling({ editing: { planId: sn.plan_id, clientId: c.id, routineId: sn.routine_id, date: new Date(sn.day * 86_400_000).toISOString().slice(0, 10), time: sn.time ?? '' } })}
                        >
                          {body}
                        </button>
                      ) : (
                        <Link to={'/plans/' + sn.plan_id} className={row}>
                          {body}
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ul>
              {upcoming.length > 3 && <p className="mt-2 text-sm text-muted">a ďalších {upcoming.length - 3}</p>}
            </div>
          )}
        </section>
      )}

      {!active && (
        <section className="mt-8" aria-labelledby="routines-title">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="routines-title" className="text-lg font-bold">
              Rutiny
            </h2>
            <div className="flex items-center gap-2">
              <Link to="/routines" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-accent">
                Spravovať
              </Link>
              <Link to="/routines/new" className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-surface-2 px-4 text-sm font-semibold">
                <ClipboardList className="size-4" aria-hidden /> Nová rutina
              </Link>
            </div>
          </div>
          <ClientRoutines currentId={client?.id} />
        </section>
      )}

      {!active && last && (
        <section className="mt-8" aria-labelledby="last-title">
          <h2 id="last-title" className="mb-2 text-lg font-bold">
            Posledný tréning
          </h2>
          <div className="flex items-center gap-2 rounded-lg bg-surface p-3 shadow-card">
            <Link to={'/history/' + last.workout.id} className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold">{last.workout.title || 'Tréning'}</p>
              <p className="tnum text-sm text-muted">
                {fmtDate(last.workout.started_at)} · {fmtTime(last.workout.started_at)} · {fmtDuration((last.workout.ended_at ?? last.workout.started_at) - last.workout.started_at)}
              </p>
              <p className="tnum text-sm">
                {last.exercises.length} {plural(last.exercises.length, 'cvik', 'cviky', 'cvikov')} · {last.setCount} {plural(last.setCount, 'séria', 'série', 'sérií')}
                {last.volumeKg > 0 && ' · ' + fmtVolume(last.volumeKg, unit)}
              </p>
            </Link>
            {client && last.exercises.length > 0 && (
              <button
                type="button"
                aria-label="Zopakovať tento tréning"
                disabled={starter.busy}
                onClick={() => void starter.repeat(client.id, last.workout.id)}
                className="flex min-h-12 shrink-0 items-center gap-2 rounded-md bg-surface-2 px-4 text-sm font-semibold disabled:opacity-50"
              >
                <RotateCcw className="size-4" aria-hidden /> Zopakovať
              </button>
            )}
          </div>
        </section>
      )}

      <ScheduleSheet
        open={scheduling != null}
        onClose={() => setScheduling(null)}
        editing={scheduling?.editing}
        onDone={(m) => {
          setToast(m)
          setTimeout(() => setToast(null), 3000)
        }}
      />
      <Toast message={toast} />
    </main>
  )
}
