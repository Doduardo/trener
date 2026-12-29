import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, Printer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { saveReportNote } from '../data/clients'
import { getSetting } from '../data/core'
import { db } from '../data/db'
import { progressReport } from '../data/progressReport'
import { endOfDay, firstWorkoutAt, startOfDay } from '../data/report'
import type { Client } from '../data/types'
import { useUnit } from '../hooks'
import { t } from '../i18n'
import { Button } from '../ui/Button'
import { Field, SelectField, TextArea, useDraft } from '../ui/Inputs'
import { ReportPaper } from '../ui/ReportPaper'

type Preset = '30' | '90' | 'year' | 'all' | 'custom'

const DAY = 86_400_000

const parseDay = (text: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : null
}
const toInput = (ms: number) => {
  const d = new Date(ms)
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}

function NoteFields({ client }: { client: Client }) {
  const title = useDraft(client.report_title ?? '', (v) => void saveReportNote(client.id, { report_title: v }))
  const note = useDraft(client.report_note ?? '', (v) => void saveReportNote(client.id, { report_note: v }))
  return (
    <>
      <Field label={t('Nadpis poznámky (nepovinný)')} maxLength={120} autoComplete="off" value={title.value} onFocus={title.onFocus} onBlur={title.onBlur} onChange={(e) => title.onChange(e.target.value)} />
      <TextArea label={t('Poznámka trénera')} rows={5} maxLength={1800} value={note.value} onFocus={note.onFocus} onBlur={note.onBlur} onChange={(e) => note.onChange(e.target.value)} helper={t('Zapamätá sa pri klientovi. Prázdna sa nevytlačí.')} />
    </>
  )
}

/** Print once the report's typeface and logo are there, so the first PDF looks like the preview. */
async function print() {
  await document.fonts.ready
  window.print()
}

/** S18: a report for one client over a period, on screen and as a printed page or PDF. */
export function ClientReport() {
  const { id = '' } = useParams()
  const unit = useUnit()
  const client = useLiveQuery(async () => (await db.clients.get(id)) ?? null, [id])
  const brand = useLiveQuery(async () => ({ coach: (await getSetting('coach_name')) ?? '', gym: (await getSetting('gym_name')) ?? '', logo: (await getSetting('report_logo')) ?? '' }), [])
  const firstAt = useLiveQuery(() => firstWorkoutAt(id), [id])
  const [preset, setPreset] = useState<Preset>('all')
  const [fromText, setFromText] = useState(() => toInput(Date.now() - 29 * DAY))
  const [toText, setToText] = useState(() => toInput(Date.now()))
  const [withLogo, setWithLogo] = useState(true)

  const range = useMemo(() => {
    const now = Date.now()
    if (preset === '30') return { from: startOfDay(now - 29 * DAY), to: endOfDay(now) }
    if (preset === '90') return { from: startOfDay(now - 89 * DAY), to: endOfDay(now) }
    if (preset === 'year') return { from: new Date(new Date(now).getFullYear(), 0, 1).getTime(), to: endOfDay(now) }
    if (preset === 'all') return firstAt === undefined ? undefined : { from: startOfDay(firstAt ?? now), to: endOfDay(now) }
    const f = parseDay(fromText)
    const t = parseDay(toText)
    return f != null && t != null && f <= t ? { from: f, to: endOfDay(t) } : null
  }, [preset, fromText, toText, firstAt])

  const report = useLiveQuery(() => (range ? progressReport(id, range.from, range.to) : undefined), [id, range?.from, range?.to])

  if (client === undefined) return <p className="pt-4 text-muted">{t('Načítavam…')}</p>
  if (client === null) return <Navigate to="/clients" replace />

  const customInvalid = preset === 'custom' && range === null

  return (
    <main className="rp-screen pt-2">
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
          <NoteFields key={client.id} client={client} />
          {brand?.logo && (
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={withLogo} onChange={(e) => setWithLogo(e.target.checked)} />
              <span>{t('Logo fitka v hlavičke')}</span>
            </label>
          )}
          <Button size="lg" disabled={!report?.span || !brand || customInvalid} onClick={() => void print()}>
            <Printer className="size-4" aria-hidden />{' '}{t('Tlačiť alebo uložiť ako PDF')}</Button>
          <p className="text-sm text-muted">{t('V okne tlače zvoľ „Uložiť ako PDF“ a súbor pošli klientovi. Svoje meno, názov fitka a logo nastavíš v Nastaveniach.')}</p>
        </div>
      </div>

      {customInvalid ? null : !report || !brand ? (
        <p className="text-muted">{t('Pripravujem výkaz…')}</p>
      ) : !report.span ? (
        <p className="py-6 text-center text-muted">{t('V tomto období nie je žiadny odcvičený tréning. Skús dlhšie obdobie.')}</p>
      ) : (
        <>
          {report.sections.length === 0 && <p className="no-print mb-3 text-sm text-muted">{t('Grafy pribudnú, keď bude niektorý cvik s váhou aspoň na troch tréningoch.')}</p>}
          <ReportPaper report={report} unit={unit} coach={brand.coach} gym={brand.gym} logo={withLogo ? brand.logo : ''} noteTitle={(client.report_title ?? '').trim()} note={client.report_note ?? ''} />
        </>
      )}
    </main>
  )
}
