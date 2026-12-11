import { ChevronRight, Dumbbell } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { getSetting, setSetting } from '../data/core'
import type { Unit } from '../data/core'
import { useRestSeconds, useUnit } from '../hooks'
import { fmtSetTime, parseRest } from '../lib/format'
import { AccountSection } from '../ui/Account'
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

/** S13: units and the default rest. */
export function Profile() {
  const unit = useUnit()
  const rest = useRestSeconds()
  return (
    <main className="pt-4">
      <h1 className="mb-4 text-xl font-bold">Profil</h1>

      <AccountSection />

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

      <section className="mb-6" aria-labelledby="rest-title">
        <h2 id="rest-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
          Tréning
        </h2>
        <div className="rounded-lg bg-surface p-3 shadow-card">
          <RestField seconds={rest} />
          <div className="mt-3">
            <CoachField />
          </div>
        </div>
      </section>

      <section className="mb-6" aria-labelledby="lib-title">
        <h2 id="lib-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
          Knižnica
        </h2>
        <Link to="/exercises" className="flex min-h-14 items-center gap-3 rounded-lg bg-surface p-3 shadow-card">
          <Dumbbell className="size-5 text-muted" aria-hidden />
          <span className="flex-1 text-base font-medium">Cviky a vlastné cviky</span>
          <ChevronRight className="size-5 text-muted" aria-hidden />
        </Link>
      </section>

      <section aria-labelledby="data-title">
        <h2 id="data-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
          Záloha a export
        </h2>
        <BackupSection />
      </section>

      <section className="mt-6" aria-labelledby="import-title">
        <h2 id="import-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
          Import
        </h2>
        <div className="flex flex-col gap-3">
          <BulkClientsSection />
          <WorkoutImportSection />
        </div>
      </section>
    </main>
  )
}
