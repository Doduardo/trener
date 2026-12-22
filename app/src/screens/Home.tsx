import { useDay } from '../lib/day'
import { CalendarPlus, Check, ChevronRight, RotateCcw } from 'lucide-react'
import { useKeptQuery } from '../lib/kept'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listClients } from '../data/clients'
import { weekdayOfDay } from '../data/plans'
import { listAllWorkouts } from '../data/workouts'
import { useActiveWorkout, useCoachOverview, useStartFor, useToday, useUnit, useUpcoming, useWeek, useWorkoutNumbers } from '../hooks'
import { WeekCard } from '../ui/WeekCard'
import { fmtDate, fmtDayMonth, fmtDuration, fmtNo, fmtTime, fmtVolume, plural, weekdayShort } from '../lib/format'
import { reasonText, reasonTone } from '../lib/when'
import { Toast } from '../ui/Chrome'
import { Logo } from '../ui/Logo'
import { NextWorkout } from '../ui/NextWorkout'
import { ScheduleSheet } from '../ui/ScheduleSheet'
import type { ScheduledEdit } from '../ui/ScheduleSheet'
import { useIsCoach } from '../lib/role'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'

/** S01: the coach's first look. Today first (who trains and what is coming), then the week, who needs attention, the latest workouts. */
export function Home() {
  const coach = useIsCoach()
  const active = useActiveWorkout()
  const unit = useUnit()
  const starter = useStartFor()
  const upcoming = useUpcoming()
  const overview = useCoachOverview()
  const today = useToday()
  const latest = useKeptQuery('home-latest', () => listAllWorkouts(3), [])
  const names = useKeptQuery('client-names-all', async () => new Map((await listClients(true)).map((c) => [c.id, clientName(c)])), [])
  const numbers = useWorkoutNumbers()
  const week = useWeek()
  const [scheduling, setScheduling] = useState<{ editing?: ScheduledEdit } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const todayDay = useDay()
  const newest = latest?.[0]
  // the workout to do next stands on its own above the lists: today's first one still ahead
  const next = today?.find((x) => !x.session.done)
  const restOfToday = today?.filter((x) => x !== next) ?? []

  return (
    <main className="pt-4">
      <div className="mb-5 lg:hidden">
        <Logo size="sm" />
      </div>
      <h1 className="rule-top mb-4 screen-title">{t('Prehľad')}</h1>

      {starter.error && (
        <p role="alert" className="mb-3 rounded-md bg-danger-soft p-3 text-sm text-danger-text" onClick={starter.clearError}>
          {starter.error}
        </p>
      )}

      {next && (
        <NextWorkout
          client={next.client}
          session={next.session}
          coach={coach}
          busy={starter.busy}
          onStart={active ? undefined : () => void starter.routine(next.client.id, next.session.routine_id)}
        />
      )}

      {today && (
        <section aria-labelledby="plan-title">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 id="plan-title" className="meta slash">{t('Dnes')}</h2>
            <button type="button" onClick={() => setScheduling({})} className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-accent-text">
              <CalendarPlus className="size-4" aria-hidden />{' '}{t('Naplánovať')}</button>
          </div>
          {restOfToday.length > 0 ? (
            <ul className="ledger flex flex-col">
              {restOfToday.map(({ client: c, session: sn }) => (
                <li key={c.id + sn.plan_id + sn.routine_id}>
                  <Link to={'/routines/' + sn.routine_id} className="flex min-h-16 w-full items-center justify-between gap-3 py-3 text-left">
                    <span className="min-w-0">
                      {coach && <span className="block truncate text-sm font-medium text-muted">{c.is_self ? clientName(c) + t(' (tvoj tréning)') : c.name}</span>}
                      <span className="item-title block break-words">{sn.routine_name}</span>
                      <span className="block text-sm text-muted">
                        {sn.single ? (sn.time ? sn.time + ' · ' : '') + t('Naplánovaný tréning') : sn.plan_name + t(', týždeň ') + sn.week}
                        {sn.done && t(' · hotovo')}
                      </span>
                    </span>
                    {sn.done ? <Check className="size-5 shrink-0 text-accent-text" aria-label={t('Dnes už odtrénované')} /> : <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            !next && <p className="border-y border-border py-3 text-sm text-muted">{t('Dnes nie je nič naplánované.')}</p>
          )}

          {upcoming && upcoming.length > 0 && (
            <div className="mt-5">
              <h3 className="meta mb-2">{t('Naplánované')}</h3>
              <ul className="ledger flex flex-col">
                {upcoming.slice(0, 3).map(({ client: c, session: sn }) => {
                  const label = sn.day - todayDay === 1 ? t('Zajtra') : weekdayShort()[weekdayOfDay(sn.day) - 1] + ' ' + fmtDayMonth(sn.day)
                  const body = (
                    <>
                      <span className="w-20 shrink-0 text-sm font-semibold">
                        {label}
                        {sn.time && <span className="block text-sm font-normal text-muted">{sn.time}</span>}
                      </span>
                      <span className="min-w-0">
                        <span className="item-title block truncate">{sn.routine_name}</span>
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

      {week && <WeekCard week={week.week} who={coach ? clientName(week.client) : undefined} client={week.client} unit={unit} />}

      {overview && overview.attention.length > 0 && (
        <section className="mt-8" aria-labelledby="attention-title">
          <h2 id="attention-title" className="meta slash mb-3">{t('Dať pozor')}</h2>
          <ul className="ledger flex flex-col">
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
          <ul className="ledger flex flex-col">
            {latest.map((it) => {
              const w = it.workout
              const mine = coach ? names?.get(w.client_id) : undefined
              return (
                <li key={w.id} className="flex items-center gap-2 py-3">
                  <Link to={'/history/' + w.id} className="min-w-0 flex-1">
                    <p className="nums flex items-baseline gap-2 truncate">{numbers.get(w.id) != null && <span className="meta tnum">{fmtNo(numbers.get(w.id)!)}</span>}{mine && <span className="truncate text-base font-semibold">{mine}</span>}</p>
                    <p className="item-title truncate">{w.title || t('Tréning')}</p>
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
                      className="flex size-12 shrink-0 items-center justify-center rounded-md border border-border-input disabled:opacity-50"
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
      <Toast message={toast} done />
    </main>
  )
}
