import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { getSetting, setSetting } from '../data/core'
import type { Unit } from '../data/core'
import { useRestSeconds, useUnit } from '../hooks'
import { fmtSetTime, parseRest } from '../lib/format'
import { setLang, t, useLang } from '../i18n'
import type { Lang } from '../i18n'
import { BackupSection } from '../ui/Backup'
import { Field, SegmentedControl } from '../ui/Inputs'
import { BulkClientsSection } from '../ui/BulkClients'
import { WorkoutImportSection } from '../ui/WorkoutImport'

function RestField({ seconds }: { seconds: number }) {
  const [text, setText] = useState<string | null>(null)
  const shown = text ?? fmtSetTime(seconds)
  const invalid = text != null && parseRest(text) == null
  return (
    <Field
      label={t('Oddych medzi sériami')}
      value={shown}
      inputMode="numeric"
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const v = e.target.value.replace(/[^\d:]/g, '')
        setText(v)
        const s = parseRest(v)
        if (s != null) void setSetting('default_rest_seconds', String(s))
      }}
      onBlur={() => setText(null)}
      error={invalid ? t('Zadaj čas od 0:10 do 10:00, napríklad 1:30 alebo 90.') : undefined}
      helper={t('Po odškrtnutí série sa spustí odpočet. Čas môžeš zadať ako 1:30 alebo 90 sekúnd.')}
    />
  )
}

function CoachField() {
  const saved = useLiveQuery(async () => (await getSetting('coach_name')) ?? '', [], '')
  const [text, setText] = useState<string | null>(null)
  return (
    <Field
      label={t('Tvoje meno na reportoch')}
      value={text ?? saved}
      maxLength={60}
      autoComplete="off"
      onChange={(e) => {
        setText(e.target.value)
        void setSetting('coach_name', e.target.value.trim())
      }}
      onBlur={() => setText(null)}
      helper={t('Nepovinné. Zobrazí sa v hlavičke reportu klienta.')}
    />
  )
}

function GymField({ setting, label, helper, autoComplete }: { setting: string; label: string; helper: string; autoComplete: string }) {
  const saved = useLiveQuery(async () => (await getSetting(setting)) ?? '', [setting], '')
  const [text, setText] = useState<string | null>(null)
  return (
    <Field
      label={label}
      value={text ?? saved}
      maxLength={200}
      autoComplete={autoComplete}
      onChange={(e) => {
        setText(e.target.value)
        void setSetting(setting, e.target.value.trim())
      }}
      onBlur={() => setText(null)}
      helper={helper}
    />
  )
}

function SubPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="pt-2">
      <Link to="/profile" className="inline-flex min-h-11 items-center gap-1 text-accent">
        <ChevronLeft className="size-4" aria-hidden />{' '}{t('Profil')}</Link>
      <h1 className="mb-4 text-[28px] font-bold leading-9">{title}</h1>
      {children}
    </main>
  )
}

/** Units, the default rest and the name on reports. */
export function ProfileSettings() {
  const unit = useUnit()
  const rest = useRestSeconds()
  const lang = useLang()
  return (
    <SubPage title={t('Jednotky a tréning')}>
      <section className="mb-6" aria-labelledby="lang-title">
        <h2 id="lang-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{t('Jazyk')}</h2>
        <div className="rounded-lg bg-surface p-3 shadow-card">
          <SegmentedControl<Lang>
            label={t('Jazyk aplikácie')}
            value={lang}
            onChange={setLang}
            options={[
              { value: 'sk', label: 'Slovensky' },
              { value: 'en', label: 'English' },
            ]}
          />
          <p className="mt-2 text-sm text-muted">{t('Mení sa jazyk rozhrania, dátumov a názvov základných cvikov. Tvoje vlastné cviky, klienti a rutiny ostanú tak, ako si ich pomenoval.')}</p>
        </div>
      </section>

      <section className="mb-6" aria-labelledby="units-title">
        <h2 id="units-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{t('Jednotky')}</h2>
        <div className="rounded-lg bg-surface p-3 shadow-card">
          <p className="mb-2 text-sm font-medium">{t('Váha')}</p>
          <SegmentedControl<Unit>
            label={t('Jednotka váhy')}
            value={unit}
            onChange={(u) => void setSetting('unit', u)}
            options={[
              { value: 'kg', label: t('Kilogramy (kg)') },
              { value: 'lb', label: t('Libry (lb)') },
            ]}
          />
          <p className="mt-2 text-sm text-muted">{t('Váhy sa ukladajú v kilogramoch, takže prepnutie nič nepokazí. Mení sa len zobrazenie.')}</p>
        </div>
      </section>

      <section aria-labelledby="rest-title">
        <h2 id="rest-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{t('Tréning')}</h2>
        <div className="rounded-lg bg-surface p-3 shadow-card">
          <RestField seconds={rest} />
          <div className="mt-3">
            <CoachField />
            <GymField setting="gym_name" label={t('Názov fitka')} autoComplete="off" helper={t('Nepovinné, napríklad ZAUKO GYM. Pridá sa ako miesto v Google Kalendári, pred adresu.')} />
            <GymField setting="gym_address" label={t('Adresa fitka')} autoComplete="street-address" helper={t('Nepovinné. Názov a adresa spolu tvoria miesto udalosti v Google Kalendári.')} />
          </div>
        </div>
      </section>
    </SubPage>
  )
}

export function ProfileBackup() {
  return (
    <SubPage title={t('Záloha a export')}>
      <BackupSection />
    </SubPage>
  )
}

export function ProfileImport() {
  return (
    <SubPage title={t('Import')}>
      <div className="flex flex-col gap-3">
        <WorkoutImportSection />
        <BulkClientsSection />
      </div>
    </SubPage>
  )
}
