import { Helmets } from './ui/icons'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from './ui/Button'
import { BottomSheet, ClientSwitcher, EmptyState, WorkoutDock } from './ui/Chrome'
import { Field, SegmentedControl, useDraft } from './ui/Inputs'
import { LineChart } from './ui/LineChart'
import { Logo, LogoMark } from './ui/Logo'
import { GalleryRow, SculpturePanel } from './ui/Sculpture'
import type { Theme as SculptureTheme } from './lib/sculpture'
import medalConsistency from './assets/sculptures/medal-consistency.webp'
import medalProgress from './assets/sculptures/medal-progress.webp'
import medalStrength from './assets/sculptures/medal-strength.webp'
import { Badge, ExerciseCard, RestTimerBar, RpePicker, SetRow } from './ui/Workout'
import type { SetType } from './ui/Workout'

type Theme = 'system' | 'light' | 'dark'

const KINDS: [SculptureTheme, string][] = [['push', 'Push'], ['pull', 'Pull'], ['legs', 'Nohy'], ['full', 'Celé telo'], ['strength', 'Sila'], ['core', 'Core'], ['recovery', 'Regenerácia']]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="meta slash mb-3">{title}</h2>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  )
}

function DemoSet({ position, type, w, r, previous, done: initial, pr }: { position: number; type?: SetType; w: string; r: string; previous?: string; done?: boolean; pr?: boolean }) {
  const [done, setDone] = useState(initial ?? false)
  const weight = useDraft(w, () => {})
  const reps = useDraft(r, () => {})
  return (
    <SetRow
      position={position}
      type={type ?? 'normal'}
      previous={previous}
      usesWeight
      unit="kg"
      weight={weight}
      reps={reps}
      done={done}
      pr={pr}
      onToggle={() => setDone(!done)}
    />
  )
}

/** The design system check page: every primitive, in every state that matters. Open it at #/design. */
export function DesignPage() {
  const [theme, setTheme] = useState<Theme>('system')
  const [sheet, setSheet] = useState(false)
  const [rpe, setRpe] = useState<number | undefined>(8)
  const [restEnds, setRestEnds] = useState<number | null>(Date.now() + 87_000)

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
  }, [theme])

  return (
    <main className="pt-4">
      <header className="mb-6 flex items-center justify-between gap-2">
        <ClientSwitcher name="Klient A" onOpen={() => setSheet(true)} />
        <SegmentedControl
          label="Téma"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'system', label: 'Auto' },
            { value: 'light', label: 'Svetlá' },
            { value: 'dark', label: 'Tmavá' },
          ]}
        />
      </header>

      <Section title="Značka">
        <div className="flex items-center gap-6">
          <LogoMark className="size-16" />
          <LogoMark mono className="size-8" />
          <Logo size="lg" />
        </div>
        <p lang="en" className="editorial text-2xl">The philosophy of strength.</p>
      </Section>

      <Section title="Galéria">
        <div className="obsidian overflow-hidden rounded-lg px-4 pb-6"><GalleryRow /></div>
        {KINDS.map(([kind, name]) => (
          <SculpturePanel key={kind} theme={kind} className="flex min-h-[176px] items-end p-4">
            <p className="page-title font-heading">{name}</p>
          </SculpturePanel>
        ))}
        {/* the medals of consistency and progress wait for the achievements of a later phase (docs/pantheon.md) */}
        <div className="flex gap-4">
          {[medalConsistency, medalStrength, medalProgress].map((m) => <img key={m} src={m} alt="" width={320} height={320} className="size-24" />)}
        </div>
      </Section>

      <Section title="Pruh prebiehajúceho tréningu a prepínač klienta">
        <WorkoutDock info={{ exercise: 'Drep s činkou', set: 2, sets: 3, done: 4, total: 9 }} client="Klient A" startedAt={Date.now() - 1421000} restEndsAt={Date.now() + 72000} onOpen={() => {}} />
        <div className="flex flex-wrap items-center gap-4 rounded-lg bg-surface p-3 shadow-card">
          <ClientSwitcher name="Ja" single onOpen={() => {}} />
          <ClientSwitcher name="Klient A" locked onOpen={() => {}} />
        </div>
      </Section>

      <Section title="Karta cviku a riadky sérií">
        <ExerciseCard name="Tlak na rovnej lavičke" usesWeight unit="kg" note="Pauza 1 s na hrudníku.">
          <DemoSet position={1} type="warm_up" w="40" r="10" done />
          <DemoSet position={1} w="80" r="8" previous="77.5×8" done pr />
          <DemoSet position={2} w="80" r="" previous="77.5×7" />
          <DemoSet position={3} type="failure" w="" r="" />
        </ExerciseCard>
        <RestTimerBar endsAt={restEnds} onAdd={(s) => setRestEnds((e) => (e ?? Date.now()) + s * 1000)} onSkip={() => setRestEnds(null)} />
        {restEnds == null && <Button variant="secondary" onClick={() => setRestEnds(Date.now() + 90_000)}>Spustiť oddych 90 s</Button>}
      </Section>

      <Section title="Tlačidlá">
        <div className="flex flex-wrap gap-2">
          <Button>Primárne</Button>
          <Button variant="secondary">Sekundárne</Button>
          <Button variant="ghost">Textové</Button>
          <Button variant="danger">Zmazať</Button>
          <Button disabled>Vypnuté</Button>
          <Button loading>Ukladám</Button>
        </div>
        <Button size="lg" className="w-full">Dokončiť tréning</Button>
      </Section>

      <Section title="Polia">
        <Field label="Názov cviku" placeholder="Napríklad rumunský mŕtvy ťah" />
        <Field label="Meno klienta" defaultValue="" error="Zadaj meno klienta." />
        <Field label="Poznámky" helper="Vidíš ich len ty." />
      </Section>

      <Section title="Štítky">
        <div className="flex flex-wrap gap-2">
          <Badge tone="pr">PR</Badge>
          <Badge tone="accent">Aktívny</Badge>
          <Badge tone="muted">Neaktívny</Badge>
          <Badge tone="neutral">Vlastný</Badge>
          <Badge tone="success">Hotovo</Badge>
        </div>
      </Section>

      <Section title="Graf (SVG, v tlači ostrý)">
        <div className="rounded-lg bg-surface p-3 shadow-card">
          <h3 className="mb-1 text-base font-semibold">Tlak na lavičke, najlepšia váha</h3>
          <LineChart
            unit="kg"
            summary="Najlepšia váha v tlaku na lavičke stúpla zo 70 kg na 82,5 kg, rekord 1. 12."
            points={[
              { label: '3. 11.', value: 70 },
              { label: '10. 11.', value: 72.5 },
              { label: '17. 11.', value: 75 },
              { label: '24. 11.', value: 77.5 },
              { label: '1. 12.', value: 82.5, pr: true },
            ]}
          />
        </div>
        <div className="rounded-lg bg-surface p-3 shadow-card">
          <LineChart points={[]} unit="kg" summary="" />
        </div>
      </Section>

      <Section title="Prázdny stav">
        <EmptyState icon={<Helmets className="size-10" />} text="Pridaj prvého klienta a sleduj jeho tréningy." action={<Button>Pridať klienta</Button>} />
      </Section>

      <Button variant="secondary" onClick={() => setSheet(true)}>Otvoriť výber RPE</Button>
      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="RPE">
        <RpePicker value={rpe} onPick={(v) => { setRpe(v); setSheet(false) }} />
      </BottomSheet>
    </main>
  )
}
