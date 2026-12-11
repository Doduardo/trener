import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { getSetting, setSetting } from '../data/core'
import type { Unit } from '../data/core'
import { useRestSeconds, useUnit } from '../hooks'
import { fmtSetTime, parseRest } from '../lib/format'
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
      label="Oddych medzi sériami"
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
      error={invalid ? 'Zadaj čas od 0:10 do 10:00, napríklad 1:30 alebo 90.' : undefined}
      helper="Po odškrtnutí série sa spustí odpočet. Čas môžeš zadať ako 1:30 alebo 90 sekúnd."
    />
  )
}

function CoachField() {
  const saved = useLiveQuery(async () => (await getSetting('coach_name')) ?? '', [], '')
  const [text, setText] = useState<string | null>(null)
  return (
    <Field
      label="Tvoje meno na reportoch"
      value={text ?? saved}
      maxLength={60}
      autoComplete="off"
      onChange={(e) => {
        setText(e.target.value)
        void setSetting('coach_name', e.target.value.trim())
      }}
      onBlur={() => setText(null)}
      helper="Nepovinné. Zobrazí sa v hlavičke reportu klienta."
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
        <ChevronLeft className="size-4" aria-hidden /> Profil
      </Link>
      <h1 className="mb-4 text-[28px] font-bold leading-9">{title}</h1>
      {children}
    </main>
  )
}

/** Units, the default rest and the name on reports. */
export function ProfileSettings() {
  const unit = useUnit()
  const rest = useRestSeconds()
  return (
    <SubPage title="Jednotky a tréning">
      <section className="mb-6" aria-labelledby="units-title">
        <h2 id="units-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
          Jednotky
        </h2>
        <div className="rounded-lg bg-surface p-3 shadow-card">
          <p className="mb-2 text-sm font-medium">Váha</p>
          <SegmentedControl<Unit>
            label="Jednotka váhy"
            value={unit}
            onChange={(u) => void setSetting('unit', u)}
            options={[
              { value: 'kg', label: 'Kilogramy (kg)' },
              { value: 'lb', label: 'Libry (lb)' },
            ]}
          />
          <p className="mt-2 text-sm text-muted">Váhy sa ukladajú v kilogramoch, takže prepnutie nič nepokazí. Mení sa len zobrazenie.</p>
        </div>
      </section>

      <section aria-labelledby="rest-title">
        <h2 id="rest-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
          Tréning
        </h2>
        <div className="rounded-lg bg-surface p-3 shadow-card">
          <RestField seconds={rest} />
          <div className="mt-3">
            <CoachField />
            <GymField setting="gym_name" label="Názov fitka" autoComplete="off" helper="Nepovinné, napríklad ZAUKO GYM. Pridá sa ako miesto v Google Kalendári, pred adresu." />
            <GymField setting="gym_address" label="Adresa fitka" autoComplete="street-address" helper="Nepovinné. Názov a adresa spolu tvoria miesto udalosti v Google Kalendári." />
          </div>
        </div>
      </section>
    </SubPage>
  )
}

export function ProfileBackup() {
  return (
    <SubPage title="Záloha a export">
      <BackupSection />
    </SubPage>
  )
}

export function ProfileImport() {
  return (
    <SubPage title="Import">
      <div className="flex flex-col gap-3">
        <WorkoutImportSection />
        <BulkClientsSection />
      </div>
    </SubPage>
  )
}
