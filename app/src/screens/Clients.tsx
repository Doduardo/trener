import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, LayoutDashboard, Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { coachOverview } from '../data/overview'
import { createClient, getActivity, getCredit, listArchivedClients, listClients } from '../data/clients'
import { QUIET_DAYS } from '../data/overview'
import { fmtAgo, plural } from '../lib/format'
import { Button } from '../ui/Button'
import { BottomSheet, EmptyState } from '../ui/Chrome'
import { ClientForm } from '../ui/ClientForm'
import { CreditBadge } from '../ui/Credit'

/** A client who has trained before but not for two weeks. */
const quiet = (lastAt: number | null) => lastAt != null && Math.floor((Date.now() - lastAt) / 86_400_000) > QUIET_DAYS

/** S15: every client with the sessions they have left. */
export function Clients() {
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const rows = useLiveQuery(async () => {
    const clients = await listClients()
    return Promise.all(clients.map(async (client) => ({ client, credit: await getCredit(client.id), activity: await getActivity(client.id) })))
  }, [])
  const overview = useLiveQuery(() => coachOverview(), [])
  const archived = useLiveQuery(() => listArchivedClients(), [])

  const others = rows?.filter((r) => !r.client.is_self) ?? []

  return (
    <main className="pt-4">
      <header className="mb-4 flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Klienti</h1>
        <Button size="md" onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden /> Pridať
        </Button>
      </header>

      {overview && others.length > 0 && (
        <Link to="/overview" className="mb-4 flex min-h-14 items-center gap-3 rounded-lg bg-surface p-3 shadow-card">
          <LayoutDashboard className="size-5 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold">Prehľad trénera</span>
            <span className="block text-sm text-muted">
              Dnes {overview.today.length} {plural(overview.today.length, 'tréning', 'tréningy', 'tréningov')} · pozor: {overview.attention.length}
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
        </Link>
      )}

      {rows === undefined && <p className="text-muted">Načítavam…</p>}

      {rows && others.length === 0 && (
        <EmptyState
          icon={<Users className="size-10" />}
          text="Zatiaľ nemáš žiadneho klienta. Pridaj prvého, nastav mu cenu tréningu a zapisuj mu platby."
          action={<Button onClick={() => setAdding(true)}>Pridať klienta</Button>}
        />
      )}

      {rows && rows.length > 0 && (
        <ul className="flex flex-col gap-2">
          {rows.map(({ client, credit, activity }) => (
            <li key={client.id}>
              <Link to={'/clients/' + client.id} className="flex min-h-14 items-center justify-between gap-3 rounded-lg bg-surface p-3 shadow-card">
                <span className="min-w-0">
                  <span className="block truncate text-base font-semibold">
                    {client.name}
                    {client.is_self && <span className="ml-2 text-sm font-normal text-muted">(tvoj tréning)</span>}
                  </span>
                  <span className={['block text-sm', quiet(activity.lastAt) ? 'font-medium text-warning' : 'text-muted'].join(' ')}>
                    {activity.lastAt == null
                      ? 'Zatiaľ bez tréningu'
                      : 'Naposledy ' + fmtAgo(activity.lastAt) + ' · ' + activity.last7 + ' ' + plural(activity.last7, 'tréning', 'tréningy', 'tréningov') + ' za 7 dní'}
                  </span>
                </span>
                {!client.is_self && <CreditBadge credit={credit} />}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {archived && archived.length > 0 && (
        <section className="mt-8" aria-labelledby="arch-title">
          <h2 id="arch-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
            Archivovaní ({archived.length})
          </h2>
          <ul className="flex flex-col gap-2">
            {archived.map((c) => (
              <li key={c.id}>
                <Link to={'/clients/' + c.id} className="flex min-h-12 items-center rounded-lg bg-surface-2 p-3 text-muted">
                  <span className="truncate">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <BottomSheet open={adding} onClose={() => setAdding(false)} title="Nový klient">
        {adding && (
          <ClientForm
            submitLabel="Pridať klienta"
            onSubmit={async (v) => {
              const id = await createClient(v)
              setAdding(false)
              navigate('/clients/' + id)
            }}
          />
        )}
      </BottomSheet>
    </main>
  )
}
