import { CalendarPlus, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listClients } from '../data/clients'
import { useActiveWorkout, useCoachOverview, useLatestWorkouts, useMyWeek, useStartFor, useToday, useUnit, useUpcoming, useWorkoutNumbers } from '../hooks'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'
import { useDay } from '../lib/day'
import { fmtDate, fmtDuration, fmtMoney, fmtNo, fmtTime, fmtVolume, plural } from '../lib/format'
import { useKeptQuery } from '../lib/kept'
import { useIsCoach } from '../lib/role'
import { dayLabel } from '../lib/when'
import { Button } from '../ui/Button'
import { Toast } from '../ui/Chrome'
import { Logo } from '../ui/Logo'
import { NextWorkout } from '../ui/NextWorkout'
import { Page } from '../ui/Page'
import { PlannedRow } from '../ui/Planned'
import { Reasons } from '../ui/Reasons'
import { ScheduleSheet } from '../ui/ScheduleSheet'
import type { ScheduledEdit } from '../ui/ScheduleSheet'
import { WeekCard } from '../ui/WeekCard'

/**
 * S01: the first look of the day, in four parts that stand apart: what is planned (with the next workout as the main
 * action), what clients need (a coach only), your own week, and the latest workouts. A phone stacks them in this
 * order; a wide window puts them side by side.
 */
export function Home() {
  const coach = useIsCoach()
  const active = useActiveWorkout()
  const unit = useUnit()
  const starter = useStartFor()
  const upcoming = useUpcoming()
  const overview = useCoachOverview()
  const today = useToday()
  const latest = useLatestWorkouts(3)
  const names = useKeptQuery('client-names-all', async () => new Map((await listClients(true)).map((c) => [c.id, clientName(c)])), [])
  const numbers = useWorkoutNumbers()
  const week = useMyWeek()
  const [scheduling, setScheduling] = useState<{ editing?: ScheduledEdit } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const todayDay = useDay()
  const newest = latest?.[0]
  // the workout to do next stands on its own above the lists: today's first one still ahead
  const next = today?.find((x) => !x.session.done)
  const restOfToday = today?.filter((x) => x !== next) ?? []
  const clients = coach && overview && overview.activeClients > 0 ? overview : null

  return (
    <Page className="pt-4">
      <div className="mb-5 lg:hidden">
        <Logo size="sm" />
      </div>
      <h1 className="rule-top mb-6 screen-title">{t('Prehľad')}</h1>

      {starter.error && (
        <p role="alert" className="mb-3 rounded-md bg-danger-soft p-3 text-sm text-danger-text" onClick={starter.clearError}>
          {starter.error}
        </p>
      )}

      <div className={['grid items-start gap-x-10 gap-y-10 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]', clients ? '2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]' : ''].join(' ')}>
        <div className="min-w-0">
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
                <Button variant="ghost" className="!px-2 !text-sm" onClick={() => setScheduling({})}>
                  <CalendarPlus className="size-4" aria-hidden /> {t('Naplánovať')}
                </Button>
              </div>
              {restOfToday.length > 0 ? (
                <ul className="ledger">
                  {restOfToday.map(({ client: c, session: sn }) => (
                    <li key={c.id + sn.plan_id + sn.routine_id}>
                      <PlannedRow
                        to={'/routines/' + sn.routine_id}
                        when={sn.time ?? t('Dnes')}
                        name={sn.routine_name}
                        client={coach ? c : undefined}
                        note={(sn.single ? t('Naplánovaný tréning') : sn.plan_name + t(', týždeň ') + sn.week) + (sn.done ? t(' · hotovo') : '')}
                        done={sn.done}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="border-y border-border py-3 text-sm text-muted">{next ? t('Okrem ďalšieho tréningu dnes nič.') : t('Dnes nie je nič naplánované.')}</p>
              )}

              {upcoming && upcoming.length > 0 && (
                <div className="mt-6">
                  <h3 className="meta mb-2">{t('Naplánované')}</h3>
                  <ul className="ledger">
                    {upcoming.slice(0, 5).map(({ client: c, session: sn }) => (
                      <li key={sn.plan_id + sn.day + sn.routine_id}>
                        <PlannedRow
                          when={dayLabel(sn.day, todayDay)}
                          time={sn.time}
                          name={sn.routine_name}
                          client={coach ? c : undefined}
                          to={sn.single ? undefined : '/plans/' + sn.plan_id}
                          onClick={() => setScheduling({ editing: { planId: sn.plan_id, clientId: c.id, routineId: sn.routine_id, date: new Date(sn.day * 86_400_000).toISOString().slice(0, 10), time: sn.time ?? '' } })}
                        />
                      </li>
                    ))}
                  </ul>
                  {upcoming.length > 5 && <p className="mt-2 text-sm text-muted">{t('a ďalších {p0}', { p0: upcoming.length - 5 })}</p>}
                </div>
              )}
            </section>
          )}
        </div>

        {clients && (
          <section aria-labelledby="attention-title" className="min-w-0 lg:col-start-1 2xl:col-start-2 2xl:row-start-1">
            <div className="mb-2 flex min-h-11 items-center justify-between gap-3">
              <h2 id="attention-title" className="meta slash">{t('Klienti')}</h2>
              <Link to="/clients" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-accent-text">{t('Všetci klienti')}</Link>
            </div>
            <dl className="grid grid-cols-3 divide-x divide-border border-y border-border py-3">
              {[
                { label: t('Tréningy za 7 dní'), value: String(clients.sessions7) },
                { label: t('Prijaté za 30 dní'), value: fmtMoney(clients.paid30Cents) },
                { label: t('Dlhy'), value: fmtMoney(clients.owedCents), tone: clients.owedCents > 0 ? 'text-danger-text' : '' },
              ].map((x) => (
                <div key={x.label} className="flex min-w-0 flex-col-reverse justify-end px-3 first:pl-0 last:pr-0">
                  <dt className="meta">{x.label}</dt>
                  <dd className={['tnum text-lg font-semibold', x.tone ?? ''].join(' ')}>{x.value}</dd>
                </div>
              ))}
            </dl>
            <h3 className="meta mb-2 mt-6">{t('Dať pozor')}</h3>
            {clients.attention.length === 0 ? (
              <p className="border-y border-border py-3 text-sm text-muted">{t('Kredity aj termíny sú v poriadku.')}</p>
            ) : (
              <ul className="ledger">
                {clients.attention.slice(0, 5).map(({ client, reasons }) => (
                  <li key={client.id}>
                    <Link to={'/clients/' + client.id} className="row-link block min-h-16 py-3">
                      <span className="block truncate text-base font-semibold">{client.name}</span>
                      <Reasons reasons={reasons} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {clients.attention.length > 5 && <p className="mt-2 text-sm text-muted">{t('a ďalších {p0} v časti Klienti', { p0: clients.attention.length - 5 })}</p>}
          </section>
        )}

        <div className={['flex min-w-0 flex-col gap-10 lg:col-start-2 lg:row-start-1', clients ? 'lg:row-span-2 2xl:col-start-3 2xl:row-span-1' : ''].join(' ')}>
          {week && <WeekCard week={week.week} title={coach ? t('Môj týždeň') : t('Tento týždeň')} client={week.client} unit={unit} />}

          {latest && latest.length > 0 && (
            <section aria-labelledby="latest-title">
              <div className="mb-2 flex items-center justify-between gap-3">
                <h2 id="latest-title" className="meta slash">{t('Posledné tréningy')}</h2>
                <Link to="/history" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-accent-text">{t('Celá história')}</Link>
              </div>
              <ul className="ledger">
                {latest.map((it) => {
                  const w = it.workout
                  const mine = coach ? names?.get(w.client_id) : undefined
                  return (
                    <li key={w.id} className="flex items-center gap-2">
                      <Link to={'/history/' + w.id} className="row-link min-w-0 flex-1 py-3">
                        <p className="nums flex items-baseline gap-2 truncate text-sm">{numbers.get(w.id) != null && <span className="meta tnum">{fmtNo(numbers.get(w.id)!)}</span>}{mine && <span className="truncate font-semibold">{mine}</span>}</p>
                        <p className="item-title truncate">{w.title || t('Tréning')}</p>
                        <p className="nums text-sm text-muted">
                          {fmtDate(w.started_at)} · {fmtTime(w.started_at)} · {fmtDuration((w.ended_at ?? w.started_at) - w.started_at)}
                        </p>
                        <p className="nums text-sm text-muted">
                          {it.exercises.length} {plural(it.exercises.length, 'cvik', 'cviky', 'cvikov')} · {it.setCount} {plural(it.setCount, 'séria', 'série', 'sérií')}
                          {it.volumeKg > 0 && ' · ' + fmtVolume(it.volumeKg, unit)}
                        </p>
                      </Link>
                      {it === newest && it.exercises.length > 0 && !active && (
                        <Button variant="secondary" size="icon" aria-label={t('Zopakovať tento tréning')} title={t('Zopakovať tento tréning')} disabled={starter.busy} onClick={() => void starter.repeat(w.client_id, w.id)}>
                          <RotateCcw className="size-5" aria-hidden />
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
      </div>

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
    </Page>
  )
}
