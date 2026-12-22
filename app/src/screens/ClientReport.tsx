import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, Printer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { getSetting, toUnit } from '../data/core'
import type { Unit } from '../data/core'
import { db } from '../data/db'
import { clientReport, endOfDay, firstWorkoutAt, startOfDay } from '../data/report'
import type { ExerciseProgress, Report } from '../data/report'
import { useUnit } from '../hooks'
import { fmtDuration, fmtSetTime, fmtVolume, plural } from '../lib/format'
import { Button } from '../ui/Button'
import { BarChart, LineChart } from '../ui/Charts'
import { Field, SelectField } from '../ui/Inputs'
import { decimalMark, lazyDate, t } from '../i18n'
import { exName } from '../i18n/exercises'

type Preset = '30' | '90' | 'year' | 'all' | 'custom'

const longDate = lazyDate({ day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = lazyDate({ day: 'numeric', month: 'numeric' })
const dayMonthYear = lazyDate({ day: 'numeric', month: 'numeric', year: '2-digit' })
const monthYear = lazyDate({ month: 'short', year: '2-digit' })

const DAY = 86_400_000

const parseDay = (text: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : null
}
const toInput = (ms: number) => {
  const d = new Date(ms)
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}

/** A weight with at most one decimal and a decimal comma: "82,5". */
const w1 = (kg: number, unit: Unit) => String(Math.round(toUnit(kg, unit) * 10) / 10).replace('.', decimalMark())

function pct(n: number): string {
  const r = Math.round(n)
  return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r) + ' %'
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-surface-2 p-3">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="tnum text-xl font-bold">{value}</dd>
    </div>
  )
}

function metricText(p: ExerciseProgress, v: number, unit: Unit): string {
  return p.metric === 'weight' ? w1(v, unit) + ' ' + unit : p.metric === 'reps' ? v + ' ' + t('opak.') : fmtSetTime(v)
}

function Progress({ p, unit }: { p: ExerciseProgress; unit: Unit }) {
  const n = p.sessions.length
  const first = p.sessions[0]
  const last = p.sessions[n - 1]
  const delta =
    p.metric === 'weight'
      ? (p.change > 0 ? '+' : p.change < 0 ? '−' : '') + w1(Math.abs(p.change), unit) + ' ' + unit
      : p.metric === 'reps'
        ? (p.change > 0 ? '+' : p.change < 0 ? '−' : '') + Math.abs(p.change) + ' ' + t('opak.')
        : (p.change > 0 ? '+' : p.change < 0 ? '−' : '') + fmtSetTime(Math.abs(p.change))
  const rows = p.sessions.slice(-10).reverse()
  const heading = p.metric === 'weight' ? t('Najvyššia váha') : p.metric === 'reps' ? t('Najviac opakovaní') : t('Najdlhší čas')
  return (
    <article className="avoid-break rounded-lg border border-border p-3">
      <h3 className="break-words text-base font-semibold">{exName(p.exercise.name)}</h3>
      <p className="tnum text-sm text-muted">
        {n} {plural(n, 'tréning', 'tréningy', 'tréningov')}
        {p.records > 0 && ' · ' + p.records + ' ' + plural(p.records, 'rekord', 'rekordy', 'rekordov')}
      </p>
      {n > 1 ? (
        <p className="tnum mt-1 text-sm">
          {metricText(p, p.first, unit)} → <strong>{metricText(p, p.last, unit)}</strong>{' '}
          <span className={p.change > 0 ? 'text-success' : p.change < 0 ? 'text-danger-text' : 'text-muted'}>
            ({delta}
            {p.changePct != null && ', ' + pct(p.changePct)})
            {p.changePct == null && ')'}
          </span>
        </p>
      ) : (
        <p className="tnum mt-1 text-sm">{metricText(p, p.last, unit)}</p>
      )}
      <div className="mt-2">
        <LineChart
          points={p.sessions.map((s, i) => ({ at: s.at, value: p.values[i] }))}
          format={(v) => (p.metric === 'weight' ? w1(v, unit) : p.metric === 'duration' ? fmtSetTime(v) : String(v))}
          formatDate={(ms) => shortDate.format(ms)}
          unit={p.metric === 'weight' ? unit : undefined}
          label={t('Graf: {name}, od {from} do {to} za {n} {workouts}', { name: exName(p.exercise.name), from: metricText(p, p.first, unit), to: metricText(p, p.last, unit), n, workouts: plural(n, 'tréning', 'tréningy', 'tréningov') })}
        />
      </div>
      {p.metric === 'weight' && p.bestE1rmKg != null && (
        <p className="tnum text-sm text-muted">{t('Odhad jedného opakovania (1RM): {w1} {unit}', { w1: w1(p.bestE1rmKg, unit), unit })}</p>
      )}
      <table className="tnum mt-2 w-full text-sm">
        <caption className="sr-only">{t('Tréningy s cvikom {name}', { name: exName(p.exercise.name) })}</caption>
        <thead>
          <tr className="text-left text-muted">
            <th scope="col" className="py-1 font-medium">{t('Dátum')}</th>
            <th scope="col" className="py-1 text-right font-medium">{heading}</th>
            <th scope="col" className="py-1 text-right font-medium">{t('Série')}</th>
            {p.metric === 'weight' && <th scope="col" className="py-1 text-right font-medium">{t('Objem')}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const v = p.values[p.sessions.indexOf(s)]
            return (
              <tr key={s.workoutId} className="border-t border-border">
                <th scope="row" className="py-1 text-left font-normal">{dayMonthYear.format(s.at)}</th>
                <td className="py-1 text-right">{metricText(p, v, unit)}</td>
                <td className="py-1 text-right">{s.sets}</td>
                {p.metric === 'weight' && <td className="py-1 text-right">{fmtVolume(s.volumeKg, unit)}</td>}
              </tr>
            )
          })}
        </tbody>
      </table>
      {n > rows.length && <p className="text-xs text-muted">{t('V tabuľke je posledných {length} z {n} tréningov.', { length: rows.length, n })}</p>}
      <p className="sr-only">{t('Prvý tréning {p0}, posledný {p1}.', { p0: dayMonthYear.format(first.at), p1: dayMonthYear.format(last.at) })}</p>
    </article>
  )
}

function Paper({ report, unit, coach, sections }: { report: Report; unit: Unit; coach: string; sections: { attendance: boolean; progress: boolean } }) {
  const a = report.attendance
  const bars = a.buckets.map((b) => ({ start: b.start, label: a.bucket === 'week' ? shortDate.format(b.start) : monthYear.format(b.start), sessions: b.sessions, volume: b.volumeKg }))
  return (
    <div className="paper rounded-lg p-4 shadow-card" aria-label={t('Náhľad výkazu')}>
      <header className="mb-4 border-b border-border pb-3">
        <p className="meta slash">{t('Výkaz tréningov')}</p>
        <h2 className="break-words font-heading text-2xl font-semibold">{report.client.is_self ? t('Môj tréning') : report.client.name}</h2>
        <p className="tnum text-sm">
          {longDate.format(report.from)} – {longDate.format(report.to)}
        </p>
        <p className="text-xs text-muted">{coach ? t('Tréner: {coach} · Vytvorené {date}', { coach, date: longDate.format(report.generatedAt) }) : t('Vytvorené {date}', { date: longDate.format(report.generatedAt) })}</p>
      </header>

      {report.empty ? (
        <p className="py-6 text-center text-muted">{t('V tomto období nie je žiadny odcvičený tréning. Skús dlhšie obdobie.')}</p>
      ) : (
        <div className="flex flex-col gap-6">
          {sections.attendance && (
            <section aria-labelledby="att-title">
              <h2 id="att-title" className="mb-2 text-lg font-bold">{t('Dochádzka a objem')}</h2>
              <dl className="grid grid-cols-2 gap-2">
                <Stat label={t('Tréningy')} value={String(a.sessions)} />
                <Stat label={t('Priemer za týždeň')} value={String(a.perWeek).replace('.', decimalMark()) + '×'} />
                <Stat label={t('Odcvičené série')} value={String(a.totalSets)} />
                <Stat label={t('Celkový objem')} value={fmtVolume(a.volumeKg, unit)} />
                <Stat label={t('Priemerná dĺžka')} value={a.avgDurationMs != null ? fmtDuration(a.avgDurationMs) : '–'} />
                <Stat label={t('Najdlhšia pauza')} value={a.longestGapDays != null ? a.longestGapDays + ' ' + plural(a.longestGapDays, 'deň', 'dni', 'dní') : '–'} />
              </dl>
              <h3 className="mb-1 mt-4 text-sm font-semibold">{t('Tréningy podľa {p0}', { p0: a.bucket === 'week' ? t('týždňov') : t('mesiacov') })}</h3>
              <BarChart bars={bars.map((b) => ({ label: b.label, value: b.sessions }))} format={(v) => String(v)} label={t('Graf: počet tréningov, spolu ') + a.sessions} />
              <h3 className="mb-1 mt-3 text-sm font-semibold">{t('Objem podľa {p0} ({unit})', { p0: a.bucket === 'week' ? t('týždňov') : t('mesiacov'), unit })}</h3>
              <BarChart bars={bars.map((b) => ({ label: b.label, value: toUnit(b.volume, unit) }))} format={(v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')} label={t('Graf: objem tréningov, spolu ') + fmtVolume(a.volumeKg, unit)} />
            </section>
          )}
          {sections.progress && (
            <section aria-labelledby="prog-title">
              <h2 id="prog-title" className="mb-2 text-lg font-bold">{t('Progres cvikov')}</h2>
              {report.exercises.length === 0 ? (
                <p className="text-muted">{t('V tomto období nie sú zapísané žiadne odcvičené série.')}</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {report.exercises.map((p) => (
                    <Progress key={p.exercise.id} p={p} unit={unit} />
                  ))}
                </div>
              )}
              <p className="mt-3 text-xs text-muted">{t('Rekord je tréning, v ktorom bola hodnota vyššia ako vo všetkých predchádzajúcich, aj pred týmto obdobím. Zahrievacie série sa nepočítajú.')}</p>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

/** S18: a report for one client over a period, on screen and as a printed page or PDF. */
export function ClientReport() {
  const { id = '' } = useParams()
  const unit = useUnit()
  const client = useLiveQuery(async () => (await db.clients.get(id)) ?? null, [id])
  const coach = useLiveQuery(async () => (await getSetting('coach_name')) ?? '', [], '')
  const firstAt = useLiveQuery(() => firstWorkoutAt(id), [id])
  const [preset, setPreset] = useState<Preset>('30')
  const [fromText, setFromText] = useState(() => toInput(Date.now() - 29 * DAY))
  const [toText, setToText] = useState(() => toInput(Date.now()))
  const [sections, setSections] = useState({ attendance: true, progress: true })

  const range = useMemo(() => {
    const now = Date.now()
    if (preset === '30') return { from: startOfDay(now - 29 * DAY), to: endOfDay(now) }
    if (preset === '90') return { from: startOfDay(now - 89 * DAY), to: endOfDay(now) }
    if (preset === 'year') return { from: new Date(new Date(now).getFullYear(), 0, 1).getTime(), to: endOfDay(now) }
    if (preset === 'all') return { from: startOfDay(firstAt ?? now), to: endOfDay(now) }
    const f = parseDay(fromText)
    const t = parseDay(toText)
    return f != null && t != null && f <= t ? { from: f, to: endOfDay(t) } : null
  }, [preset, fromText, toText, firstAt])

  const report = useLiveQuery(() => (range ? clientReport(id, range.from, range.to) : undefined), [id, range?.from, range?.to])

  if (client === undefined) return <p className="pt-4 text-muted">{t('Načítavam…')}</p>
  if (client === null) return <Navigate to="/clients" replace />

  const nothingChosen = !sections.attendance && !sections.progress
  const customInvalid = preset === 'custom' && range == null

  return (
    <main className="pt-2">
      <div className="no-print">
        <Link to={'/clients/' + id} className="inline-flex min-h-11 items-center max-w-full gap-1 text-accent-text">
          <ChevronLeft className="size-4 shrink-0" aria-hidden /> <span className="truncate">{client.is_self ? t('Môj profil') : client.name}</span>
        </Link>
        <h1 className="mb-3 text-xl font-bold">{t('Výkaz')}</h1>

        <div className="mb-4 flex flex-col gap-3 border-t border-border pt-4">
          <SelectField
            label={t('Obdobie')}
            value={preset}
            onChange={(e) => setPreset(e.target.value as Preset)}
            options={[
              { value: '30', label: t('Posledných 30 dní') },
              { value: '90', label: t('Posledných 90 dní') },
              { value: 'year', label: t('Tento rok') },
              { value: 'all', label: t('Celá história') },
              { value: 'custom', label: t('Vlastné obdobie') },
            ]}
          />
          {preset === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              <Field label={t('Od')} type="date" value={fromText} max={toText} onChange={(e) => setFromText(e.target.value)} />
              <Field label={t('Do')} type="date" value={toText} min={fromText} max={toInput(Date.now())} onChange={(e) => setToText(e.target.value)} />
            </div>
          )}
          {customInvalid && (
            <p role="alert" className="text-sm text-danger-text">{t('Zadaj obe dátumy, „Od“ nesmie byť neskôr ako „Do“.')}</p>
          )}
          <fieldset>
            <legend className="mb-1 text-sm font-medium">{t('Čo zahrnúť')}</legend>
            {([
              ['attendance', t('Dochádzka a objem')],
              ['progress', t('Progres cvikov')],
            ] as const).map(([k, text]) => (
              <label key={k} className="flex min-h-11 items-center gap-3">
                <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={sections[k]} onChange={(e) => setSections({ ...sections, [k]: e.target.checked })} />
                <span>{text}</span>
              </label>
            ))}
          </fieldset>
          {nothingChosen && (
            <p role="alert" className="text-sm text-danger-text">{t('Vyber aspoň jednu časť.')}</p>
          )}
          <Button size="lg" disabled={!report || report.empty || nothingChosen || customInvalid} onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden />{' '}{t('Tlačiť alebo uložiť ako PDF')}</Button>
          <p className="text-sm text-muted">{t('V okne tlače zvoľ „Uložiť ako PDF“ a súbor pošli klientovi. Meno trénera na výkaze nastavíš v Nastaveniach.')}</p>
        </div>
      </div>

      {report === undefined ? (
        customInvalid ? null : <p className="text-muted">{t('Pripravujem výkaz…')}</p>
      ) : (
        <Paper report={report} unit={unit} coach={coach} sections={sections} />
      )}
    </main>
  )
}
