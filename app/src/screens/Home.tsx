import { CalendarPlus, Check, ChevronRight, Play, RotateCcw } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listClients } from '../data/clients'
import { dayOfDate, weekdayOfDay } from '../data/plans'
import { listAllWorkouts } from '../data/workouts'
import { useActiveWorkout, useCoachOverview, useStartFor, useToday, useUnit, useUpcoming, useWorkoutNumbers } from '../hooks'
import { fmtDate, fmtDayMonth, fmtDuration, fmtNo, fmtTime, fmtVolume, plural, weekdayShort } from '../lib/format'
import { reasonText, reasonTone } from '../lib/when'
import { Toast } from '../ui/Chrome'
import { Logo } from '../ui/Logo'
import { ScheduleSheet } from '../ui/ScheduleSheet'
import type { ScheduledEdit } from '../ui/ScheduleSheet'
import { formatClock, useTick } from '../ui/Workout'
import { useIsCoach } from '../lib/role'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'

/** S01: the coach's first look. Who trains today and what is coming, who needs attention, the latest workouts. */
export function Home() {
  const coach = useIsCoach()
  const active = useActiveWorkout()
  const unit = useUnit()
  const starter = useStartFor()
  const upcoming = useUpcoming()
  const overview = useCoachOverview()
  const today = useToday()
  const latest = useLiveQuery(() => listAllWorkouts(3), [])
  const names = useLiveQuery(async () => new Map((await listClients(true)).map((c) => [c.id, clientName(c)])), [])
  const numbers = useWorkoutNumbers()
  const [scheduling, setScheduling] = useState<{ editing?: ScheduledEdit } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [todayDay] = useState(() => dayOfDate(new Date()))
  useTick(1000, active != null)
  const newest = latest?.[0]

  return (
    <main className="pt-4">
      <div className="mb-3 lg:hidden">
        <Logo size="sm" />
      </div>
      <h1 className="rule-top mb-4 text-[48px] font-bold leading-[48px]">{t('Prehľad')}</h1>

      {active && (
        <section className="mb-8 border-l-2 border-accent pl-4" aria-label={t('Prebiehajúci tréning')}>
          <p className="meta !text-accent-text">{t('Tréning prebieha')}</p>
          <p className="tnum mb-3 text-[40px] font-bold leading-10">
            {formatClock((Date.now() - active.workout.started_at) / 1000)} · {active.exercises.length} {plural(active.exercises.length, 'cvik', 'cviky', 'cvikov')}
          </p>
          <Link to="/workout" className="cut inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-md bg-accent px-6 font-semibold text-on-accent">
            <Play className="size-4" aria-hidden />{' '}{t('Pokračovať v tréningu')}</Link>
        </section>
      )}

      {starter.error && (
        <p role="alert" className="mb-3 rounded-md bg-danger-soft p-3 text-sm text-danger-text" onClick={starter.clearError}>
          {starter.error}
        </p>
      )}

      {today && (
        <section aria-labelledby="plan-title">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 id="plan-title" className="meta slash">{t('Dnes')}</h2>
            <button type="button" onClick={() => setScheduling({})} className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-accent-text">
              <CalendarPlus className="size-4" aria-hidden />{' '}{t('Naplánovať')}</button>
          </div>
          {today.length > 0 ? (
            <ul className="flex flex-col divide-y divide-border rounded-lg bg-surface px-4">
              {today.map(({ client: c, session: sn }) => (
                <li key={c.id + sn.plan_id + sn.routine_id}>
                  <Link to={'/routines/' + sn.routine_id} className="flex min-h-16 w-full items-center justify-between gap-3 border-l-2 border-accent py-3 pl-3 text-left">
                    <span className="min-w-0">
                      {coach && <span className="block truncate text-sm font-semibold text-accent-text">{c.is_self ? clientName(c) + t(' (tvoj tréning)') : c.name}</span>}
                      <span className="block break-words text-base font-semibold">{sn.routine_name}</span>
                      <span className="block text-sm text-muted">
                        {sn.single ? (sn.time ? sn.time + ' · ' : '') + t('Naplánovaný tréning') : sn.plan_name + t(', týždeň ') + sn.week}
                        {sn.done && t(' · hotovo')}
                      </span>
                    </span>
                    {sn.done ? <Check className="size-5 shrink-0 text-accent-text" aria-label={t('Dnes už odtrénované')} /> : <ChevronRight className="size-5 shrink-0 text-accent-text" aria-hidden />}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg bg-surface px-4 py-3 text-sm text-muted">{t('Dnes nie je nič naplánované.')}</p>
          )}

          {upcoming && upcoming.length > 0 && (
            <div className="mt-5">
              <h3 className="meta mb-2">{t('Naplánované')}</h3>
              <ul className="flex flex-col divide-y divide-border rounded-lg bg-surface px-4">
                {upcoming.slice(0, 3).map(({ client: c, session: sn }) => {
                  const label = sn.day - todayDay === 1 ? t('Zajtra') : weekdayShort()[weekdayOfDay(sn.day) - 1] + ' ' + fmtDayMonth(sn.day)
                  const body = (
                    <>
                      <span className="w-20 shrink-0 text-sm font-semibold text-accent-text">
                        {label}
                        {sn.time && <span className="block text-sm font-normal text-muted">{sn.time}</span>}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-base font-semibold">{sn.routine_name}</span>
                        {coach && <span className="block truncate text-sm text-muted">{c.is_self ? clientName(c) + t(' (tvoj tréning)') : c.name}</span>}
                      </span>
                    </>
                  )
                  const row = 'flex min-h-14 w-full items-center gap-3 py-3 text-left'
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
              {upcoming.length > 3 && <p className="mt-2 text-sm text-muted">{t('a ďalších {p0}', { p0: upcoming.length - 3 })}</p>}
            </div>
          )}
        </section>
      )}

      {overview && overview.attention.length > 0 && (
        <section className="mt-8" aria-labelledby="attention-title">
          <h2 id="attention-title" className="meta slash mb-3">{t('Dať pozor')}</h2>
          <ul className="flex flex-col divide-y divide-border rounded-lg bg-surface px-4">
            {overview.attention.slice(0, 4).map(({ client, reasons }) => (
              <li key={client.id}>
                <Link to={'/clients/' + client.id} className="block py-3">
                  <span className="block truncate text-base font-semibold">{client.name}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {reasons.map((r) => (
                      <span key={r.kind} className={['rounded-sm px-3 py-1 text-sm font-medium', reasonTone(r)].join(' ')}>
                        {reasonText(r)}
                      </span>
                    ))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {overview.attention.length > 4 && <p className="mt-2 text-sm text-muted">{t('a ďalších {p0} v časti Klienti', { p0: overview.attention.length - 4 })}</p>}
        </section>
      )}

      {latest && latest.length > 0 && (
        <section className="mt-8" aria-labelledby="latest-title">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 id="latest-title" className="meta slash">{t('Posledné tréningy')}</h2>
            <Link to="/history" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-accent-text">{t('Celá história')}</Link>
          </div>
          <ul className="flex flex-col divide-y divide-border rounded-lg bg-surface px-4">
            {latest.map((it) => {
              const w = it.workout
              const mine = coach ? names?.get(w.client_id) : undefined
              return (
                <li key={w.id} className="flex items-center gap-2 py-3">
                  <Link to={'/history/' + w.id} className="min-w-0 flex-1">
                    <p className="nums flex items-baseline gap-2 truncate">{numbers.get(w.id) != null && <span className="meta tnum text-accent-text">{fmtNo(numbers.get(w.id)!)}</span>}{mine && <span className="truncate text-base font-bold text-accent-text">{mine}</span>}</p>
                    <p className="truncate font-heading text-[22px] font-bold uppercase leading-6">{w.title || t('Tréning')}</p>
                    <p className="nums text-[15px] text-muted">
                      {fmtDate(w.started_at)} · {fmtTime(w.started_at)} · {fmtDuration((w.ended_at ?? w.started_at) - w.started_at)}
                    </p>
                    <p className="nums text-[15px]">
                      {it.exercises.length} {plural(it.exercises.length, 'cvik', 'cviky', 'cvikov')} · {it.setCount} {plural(it.setCount, 'séria', 'série', 'sérií')}
                      {it.volumeKg > 0 && ' · ' + fmtVolume(it.volumeKg, unit)}
                    </p>
                  </Link>
                  {it === newest && it.exercises.length > 0 && !active && (
                    <button
                      type="button"
                      aria-label={t('Zopakovať tento tréning')}
                      disabled={starter.busy}
                      onClick={() => void starter.repeat(w.client_id, w.id)}
                      title={t('Zopakovať tento tréning')}
                      className="flex size-12 shrink-0 items-center justify-center rounded-sm bg-surface-2 disabled:opacity-50"
                    >
                      <RotateCcw className="size-5" aria-hidden />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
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
