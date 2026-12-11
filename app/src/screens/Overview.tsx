import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronLeft, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { coachOverview } from '../data/overview'
import type { Reason } from '../data/overview'
import { fmtMoney, plural } from '../lib/format'
import { EmptyState } from '../ui/Chrome'

/** One short phrase for each reason a client needs a look. The words carry the meaning, the colour only backs it. */
export function reasonText(r: Reason): string {
  switch (r.kind) {
    case 'owes':
      return 'Dlh ' + fmtMoney(r.cents)
    case 'no_credit':
      return 'Bez kreditu'
    case 'low':
      return 'Kredit na 1 tréning'
    case 'quiet':
      return 'Bez tréningu ' + r.days + ' ' + plural(r.days, 'deň', 'dni', 'dní')
    case 'missed':
      return 'Vynechal ' + r.count + ' ' + plural(r.count, 'tréning', 'tréningy', 'tréningov') + ' z plánu'
  }
}

const tone = (r: Reason) => (r.kind === 'owes' ? 'bg-danger-soft text-danger' : r.kind === 'low' ? 'bg-warning-soft text-warning' : r.kind === 'no_credit' ? 'bg-warning-soft text-warning' : 'bg-surface-2 text-text')

/** S20: the coach's first look: who trains today, who needs attention, the week in numbers. */
export function Overview() {
  const o = useLiveQuery(() => coachOverview(), [])

  return (
    <main className="pt-2">
      <Link to="/clients" className="inline-flex min-h-11 items-center gap-1 text-accent">
        <ChevronLeft className="size-4" aria-hidden /> Klienti
      </Link>
      <h1 className="mb-4 text-xl font-bold">Prehľad trénera</h1>

      {o === undefined && <p className="text-muted">Načítavam…</p>}

      {o && o.activeClients === 0 && (
        <EmptyState icon={<Users className="size-10" />} text="Zatiaľ nemáš žiadneho klienta. Pridaj prvého v časti Klienti a prehľad sa naplní." action={<Link to="/clients" className="inline-flex min-h-[52px] items-center rounded-md bg-accent px-6 font-semibold text-on-accent">Ísť na klientov</Link>} />
      )}

      {o && o.activeClients > 0 && (
        <>
          <section aria-labelledby="today-title">
            <h2 id="today-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
              Dnes podľa plánu
            </h2>
            {o.today.length === 0 ? (
              <p className="rounded-lg bg-surface p-4 text-muted shadow-card">Dnes nemá nikto naplánovaný tréning.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {o.today.map(({ client, session }) => (
                  <li key={client.id + session.plan_id + session.routine_id}>
                    <Link to={'/clients/' + client.id} className="flex min-h-14 items-center justify-between gap-3 rounded-lg bg-surface p-3 shadow-card">
                      <span className="min-w-0">
                        <span className="block truncate text-base font-semibold">{client.name}</span>
                        <span className="block truncate text-sm text-muted">
                          {session.routine_name} · týždeň {session.week}
                        </span>
                      </span>
                      {session.done ? (
                        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-success">
                          <Check className="size-4" aria-hidden /> Hotovo
                        </span>
                      ) : (
                        <span className="shrink-0 text-sm text-muted">Čaká</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="mt-6" aria-labelledby="attention-title">
            <h2 id="attention-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
              Dať pozor
            </h2>
            {o.attention.length === 0 ? (
              <p className="rounded-lg bg-surface p-4 text-muted shadow-card">Všetko v poriadku: kredity stačia, nikto nevynechal plán ani nezmizol.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {o.attention.map(({ client, reasons }) => (
                  <li key={client.id}>
                    <Link to={'/clients/' + client.id} className="block rounded-lg bg-surface p-3 shadow-card">
                      <span className="block truncate text-base font-semibold">{client.name}</span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {reasons.map((r) => (
                          <span key={r.kind} className={['rounded-pill px-3 py-1 text-sm font-medium', tone(r)].join(' ')}>
                            {reasonText(r)}
                          </span>
                        ))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="mt-6" aria-labelledby="numbers-title">
            <h2 id="numbers-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
              Čísla
            </h2>
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Klientov" value={String(o.activeClients)} />
              <Stat label="Tréningov za 7 dní" value={String(o.sessions7)} />
              <Stat label="Tréningov za 30 dní" value={String(o.sessions30)} />
              <Stat label="Prijaté za 30 dní" value={fmtMoney(o.paid30Cents)} />
              {o.owedCents > 0 && <Stat label="Dlhy spolu" value={fmtMoney(o.owedCents)} wide />}
            </dl>
          </section>
        </>
      )}
    </main>
  )
}

function Stat({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={['rounded-lg bg-surface p-3 shadow-card', wide ? 'col-span-2' : ''].join(' ')}>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="tnum text-2xl font-bold">{value}</dd>
    </div>
  )
}
