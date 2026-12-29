import '@fontsource/gelasio/latin-400.css'
import '@fontsource/gelasio/latin-700.css'
import '@fontsource/gelasio/latin-ext-400.css'
import '@fontsource/gelasio/latin-ext-700.css'
import './reportPaper.css'
import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { toUnit } from '../data/core'
import type { Unit } from '../data/core'
import { cardPages, compareWeight } from '../data/progressReport'
import type { ProgressCard, ProgressReport, TopSet } from '../data/progressReport'
import { dateFormat, decimalMark, getLang, lazyDate, numberFormat, t } from '../i18n'
import { exName } from '../i18n/exercises'
import { fmtVolume, plural } from '../lib/format'

const PAGE_W = 794

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'máj', 'jún', 'júl', 'aug', 'sep', 'okt', 'nov', 'dec']
/** "13. okt 2026": the browser's own short Slovak date has the month as a number. */
function longDate(ms: number): string {
  if (getLang() !== 'sk') return dateFormat({ day: 'numeric', month: 'short', year: 'numeric' }).format(ms)
  const d = new Date(ms)
  return d.getDate() + '. ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear()
}
const shortDate = lazyDate({ day: 'numeric', month: 'numeric' })

const weight = (kg: number, unit: Unit) => String(Math.round(toUnit(kg, unit) * 10) / 10).replace('.', decimalMark()) + ' ' + unit
const setText = (s: TopSet, unit: Unit) => weight(s.kg, unit) + (s.reps ? ' × ' + s.reps : '')

function pct(n: number): string {
  const r = Math.round(Math.abs(n))
  return (r === 0 ? '' : n > 0 ? '+' : '−') + r + ' %'
}

/** Tonnes from a thousand kilograms up: "64 t", "2,4 t". */
function total(kg: number, unit: Unit): string {
  if (unit !== 'kg' || kg < 1000) return fmtVolume(kg, unit)
  return numberFormat({ maximumFractionDigits: kg < 10_000 ? 1 : 0 }).format(kg / 1000) + ' t'
}

function Chart({ card, unit, height }: { card: ProgressCard; unit: Unit; height: number }) {
  const { points, peak } = card
  const x0 = 68
  const x1 = 253
  const top = 12
  const base = top + height
  const kgs = points.map((p) => p.kg)
  const lo = Math.min(...kgs)
  const hi = Math.max(...kgs)
  const x = (i: number) => x0 + ((x1 - x0) * i) / (points.length - 1)
  const y = (kg: number) => (hi > lo ? top + (height - 4) * (1 - (kg - lo) / (hi - lo)) : top + height / 2)
  const last = points.length - 1
  const line = points.map((p, i) => x(i).toFixed(1) + ',' + y(p.kg).toFixed(1)).join(' ')
  return (
    <svg
      width="322"
      height={base + 16}
      role="img"
      aria-label={t('Graf: {name}, od {from} do {to} za {n} {workouts}', {
        name: exName(card.exercise.name),
        from: weight(kgs[0], unit),
        to: weight(kgs[last], unit),
        n: points.length,
        workouts: plural(points.length, 'tréning', 'tréningy', 'tréningov'),
      })}
    >
      <polygon points={`${x0},${base} ${line} ${x1},${base}`} fill="#ecebe5" />
      <line x1={x0} x2={x1} y1={base} y2={base} stroke="#d6d5ce" />
      <polyline points={line} fill="none" stroke="#1a1a1a" strokeWidth="1.8" strokeLinejoin="round" />
      {points.map((p, i) => {
        const full = i === 0 || i === last || i === peak
        return <circle key={i} cx={x(i)} cy={y(p.kg)} r={full ? 4 : 2.5} fill={full ? '#1a1a1a' : '#fff'} stroke="#1a1a1a" strokeWidth={full ? 0 : 1.4} />
      })}
      <text className="rp-value" x={x0 - 9} y={y(kgs[0]) + 4} textAnchor="end">{weight(kgs[0], unit)}</text>
      <text className="rp-value" x={x1 + 9} y={y(kgs[last]) + 4}>{weight(kgs[last], unit)}</text>
      {peak != null && <text className="rp-value" x={x(peak)} y={y(kgs[peak]) - 8} textAnchor="middle">{weight(kgs[peak], unit)}</text>}
      <text className="rp-date" x={x0} y={base + 12}>{shortDate.format(points[0].at)}</text>
      <text className="rp-date" x={x1} y={base + 12} textAnchor="end">{shortDate.format(points[last].at)}</text>
    </svg>
  )
}

function Card({ card, unit, low }: { card: ProgressCard; unit: Unit; low: boolean }) {
  const { points, peak } = card
  const last = points[points.length - 1]
  return (
    <article className="rp-card">
      <div className="rp-card-head">
        <div>
          <h3>{exName(card.exercise.name)}</h3>
          {card.stale && <p className="rp-last">{t('naposledy {date}', { date: longDate(last.at) })}</p>}
        </div>
        <p className="rp-pct">{pct(card.changePct)}</p>
      </div>
      <p className="rp-line">
        {t('Začiatok:')} {setText(points[0], unit)}, {t('teraz:')} <b>{setText(last, unit)}</b>
      </p>
      {peak != null && (
        <p className="rp-line">
          {t('Najvyššia váha:')} <b>{setText(points[peak], unit)}</b> ({shortDate.format(points[peak].at)})
        </p>
      )}
      {/* a lower card with a line more has less room for the chart */}
      <Chart card={card} unit={unit} height={low ? (peak != null ? 40 : 52) : 71} />
    </article>
  )
}

function Comparison({ kg }: { kg: number }) {
  const { elephants, planes, cars } = compareWeight(kg)
  if (cars < 1) return null
  const carText = t('približne {n} {cars} Škoda Octavia', { n: cars, cars: plural(cars, 'auto', 'autá', 'áut') })
  if (elephants < 1) {
    return (
      <div className="rp-total-like">
        <p>{t('To je {what}.', { what: carText })}</p>
      </div>
    )
  }
  const planeText = planes < 1 ? '' : planes === 1 ? t('viac než jedno prázdne lietadlo Boeing 737-800') : t('viac než {n} {planes} Boeing 737-800', { n: planes, planes: plural(planes, 'prázdne lietadlo', 'prázdne lietadlá', 'prázdnych lietadiel') })
  return (
    <div className="rp-total-like">
      <p>
        {t('To je viac než')} <b>{elephants} {plural(elephants, 'africký slon', 'africké slony', 'afrických slonov')}</b>.
      </p>
      <p>
        {planeText ? t('Alebo {a}, alebo {b}.', { a: planeText, b: carText }) : t('Alebo {b}.', { b: carText })} {t('Slony sme na tréning radšej nepozvali, na Leg Press by sa nezmestili.')}
      </p>
    </div>
  )
}

export interface PaperProps {
  report: ProgressReport
  unit: Unit
  coach: string
  gym: string
  /** Data URL of the gym's logo, or empty: the gym's name is written instead. */
  logo: string
  noteTitle: string
  note: string
}

function Pages({ report, unit, coach, gym, logo, noteTitle, note }: PaperProps) {
  if (!report.span) return null
  const name = report.client.is_self ? t('Môj tréning') : report.client.name
  const span = t('{from} až {to}', { from: longDate(report.span.from), to: longDate(report.span.to) })
  const paragraphs = note.split(/\n+/).map((p) => p.trim()).filter(Boolean)

  const page = (key: string, body: ReactNode) => (
    <section className="rp-page" key={key}>
      <div className="rp-head">
        {logo ? <img className="rp-logo" src={logo} alt={gym || t('Logo fitka')} /> : gym && <p className="rp-gym">{gym}</p>}
        <p className="rp-who">{name}<br />{t('Prehľad progresu')}</p>
      </div>
      {body}
      <div className="rp-foot">
        <span>{coach && t('Tréner: {coach}', { coach })}</span>
        <span>{gym}</span>
      </div>
    </section>
  )

  const parts = report.sections.flatMap((s) => cardPages(s.cards).map((cards, i, all) => ({ s, cards, i, of: all.length })))
  return (
    <>
      {parts.map(({ s, cards, i, of }, at) => {
        const low = cards.length > 6
        return page(
          s.title + i,
          <>
            <h2 className="rp-title">{(s.title || t('Tréning')) + (of > 1 ? ' (' + (i + 1) + '/' + of + ')' : '')}</h2>
            <p className="rp-sub">{at === 0 ? name + '. ' : ''}{span}. {t('Graf pod každým cvikom ukazuje najvyššiu váhu v jednotlivých tréningoch.')}</p>
            <dl className="rp-stats">
              <div><dt>{t('Celkovo zdvihnuté')}</dt><dd>{total(s.volumeKg, unit)}</dd></div>
              <div><dt>{t('Typický nárast váhy (medián)')}</dt><dd>{pct(s.medianPct)}</dd></div>
            </dl>
            <div className={low ? 'rp-cards rp-low' : 'rp-cards'}>
              {cards.map((c) => <Card key={c.exercise.id} card={c} unit={unit} low={low} />)}
            </div>
            {at === parts.length - 1 && (
              <p className="rp-small rp-rules">{t('Pri jednoručkách je uvedená váha jednej činky. Nárast je počítaný z najvyššej váhy v prvom a v poslednom tréningu daného cviku, nie z odhadu maxima, takže pri vyššej váhe môže byť opakovaní menej. Začiatok je prvý tréning s pridanou váhou v tomto období. V grafoch sú len cviky s váhou, ktoré boli aspoň na troch tréningoch.')}</p>
            )}
          </>,
        )
      })}
      {page(
        'total',
        <>
          <h2 className="rp-title">{t('Celkový výkon')}</h2>
          <p className="rp-sub">{span}. {t('Všetky tréningy dokopy.')}</p>
          <div className="rp-total">
            <p className="rp-total-kg">
              <strong>{total(report.volumeKg, unit)}</strong>
              <span>{t('Celkovo zdvihnuté')}</span>
              <span>{t('za {n} {workouts}', { n: report.sessions, workouts: plural(report.sessions, 'tréning', 'tréningy', 'tréningov') })}</span>
            </p>
            <Comparison kg={report.volumeKg} />
          </div>
          {compareWeight(report.volumeKg).cars > 0 && <p className="rp-small">{t('Orientačné hmotnosti: dospelý samec slona afrického asi 6 t, prázdny Boeing 737-800 asi 41 t, Škoda Octavia asi 1,4 t.')}</p>}
          {(noteTitle || paragraphs.length > 0) && (
            <>
              <h3 className="rp-note-title">{t('Poznámky trénera')}</h3>
              <div className="rp-note">
                {noteTitle && <h4>{noteTitle}</h4>}
                {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
              </div>
            </>
          )}
        </>,
      )}
    </>
  )
}

/** The pages at their printed size, drawn smaller when the screen is narrower than the paper. */
export function ReportPaper(props: PaperProps) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ scale: 1, height: 0 })
  const [noteCut, setNoteCut] = useState(false)
  useLayoutEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return
      const scale = Math.min(1, outer.current.clientWidth / PAGE_W)
      const height = Math.round(inner.current.offsetHeight * scale)
      setFit((f) => (f.scale === scale && f.height === height ? f : { scale, height }))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(outer.current!)
    watch.observe(inner.current!)
    return () => watch.disconnect()
  }, [])
  // The sheet has a fixed height, so a long note would be cut off in print: say so while it is being written
  useLayoutEffect(() => {
    const check = () => {
      const box = inner.current?.querySelector<HTMLElement>('.rp-note')
      const foot = box?.closest('.rp-page')?.querySelector<HTMLElement>('.rp-foot')
      setNoteCut(box != null && foot != null && box.offsetTop + box.offsetHeight > foot.offsetTop - 8)
    }
    check()
    let live = true
    void document.fonts.ready.then(() => { if (live) check() })
    return () => { live = false }
  }, [props.note, props.noteTitle, props.report])
  return (
    <>
    {noteCut && <p role="alert" className="no-print mb-3 text-sm text-danger-text">{t('Poznámka sa nezmestí na stranu a v tlači by bola odrezaná. Skráť ju alebo spoj odseky.')}</p>}
    <div ref={outer} className="rp-fit mx-auto max-w-[794px] overflow-hidden" style={{ height: fit.height }} role="region" aria-label={t('Náhľad výkazu')}>
      <div ref={inner} className="rp" style={{ transform: 'scale(' + fit.scale + ')' }}>
        <Pages {...props} />
      </div>
    </div>
    </>
  )
}
