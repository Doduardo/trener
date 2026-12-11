import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronDown, ChevronRight, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { listClients, setCurrentClient } from '../data/clients'
import { listRoutines } from '../data/routines'
import type { RoutineSummary } from '../data/routines'
import { startWorkout, WorkoutError } from '../data/workouts'
import { plural } from '../lib/format'
import { Button } from './Button'

const KEY = 'routines-open'
const readOpen = (): Record<string, boolean> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, boolean>
  } catch {
    return {}
  }
}

function preview(s: RoutineSummary): string {
  const shown = s.exerciseNames.slice(0, 3).join(', ')
  const more = s.exerciseCount - Math.min(3, s.exerciseNames.length)
  return more > 0 ? shown + ' a ' + more + ' ďalšie' : shown
}

/**
 * The routines of every client, one folder per client, like a coach would keep them: the client you are
 * training now is open, the rest are closed until you open them. "Začať rutinu" trains that client.
 */
export function ClientRoutines({ currentId }: { currentId: string | undefined }) {
  const navigate = useNavigate()
  const groups = useLiveQuery(async () => {
    const clients = await listClients()
    const all = await Promise.all(clients.map(async (c) => ({ client: c, routines: (await listRoutines(c.id)).routines })))
    // the current client first, then the rest as the client list has them
    return all.filter((g) => g.routines.length > 0).sort((a, b) => Number(b.client.id === currentId) - Number(a.client.id === currentId))
  }, [currentId])
  const [openMap, setOpenMap] = useState<Record<string, boolean>>(readOpen)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // the folder of the client you are training is open until you choose otherwise; the choice is remembered
  const isOpen = (id: string) => openMap[id] ?? id === currentId
  function toggle(id: string) {
    const next = { ...openMap, [id]: !isOpen(id) }
    setOpenMap(next)
    localStorage.setItem(KEY, JSON.stringify(next))
  }

  async function start(clientId: string, routineId: string) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await setCurrentClient(clientId)
      await startWorkout(clientId, routineId)
      navigate('/workout')
    } catch (e) {
      setBusy(false)
      setError(e instanceof WorkoutError && e.code === 'already_active' ? 'Už prebieha iný tréning. Dokonči ho alebo ho zahoď.' : 'Tréning sa nepodarilo spustiť. Skús to znova.')
    }
  }

  async function newRoutine(clientId: string) {
    await setCurrentClient(clientId)
    navigate('/routines/new')
  }

  if (groups === undefined) return null
  if (groups.length === 0)
    return (
      <p className="rounded-lg bg-surface p-4 text-muted shadow-card">
        Zatiaľ žiadna rutina. Vytvor ju v časti <Link to="/routines" className="font-semibold text-accent">Rutiny</Link> alebo importuj tréningy v Profile.
      </p>
    )

  return (
    <div className="flex flex-col gap-1">
      {error && (
        <p role="alert" className="mb-2 rounded-md bg-danger-soft p-3 text-sm text-danger" onClick={() => setError(null)}>
          {error}
        </p>
      )}
      {groups.map(({ client, routines }) => {
        const open = isOpen(client.id)
        return (
          <section key={client.id} aria-label={'Rutiny: ' + client.name}>
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => toggle(client.id)}
                className="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-left text-base text-muted"
              >
                {open ? <ChevronDown className="size-5 shrink-0" aria-hidden /> : <ChevronRight className="size-5 shrink-0" aria-hidden />}
                <span className="min-w-0 truncate">
                  {client.is_self ? client.name + ' (tvoj tréning)' : client.name} ({routines.length})
                </span>
              </button>
              <button
                type="button"
                aria-label={'Nová rutina pre ' + client.name}
                onClick={() => void newRoutine(client.id)}
                className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted"
              >
                <Plus className="size-5" aria-hidden />
              </button>
            </div>
            {open && (
              <div className="mb-3 flex flex-col gap-2">
                {routines.map((r) => (
                  <article key={r.routine.id} className="rounded-lg bg-surface p-3 shadow-card">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={'/routines/' + r.routine.id} className="min-w-0 flex-1 py-1">
                        <h3 className="break-words text-lg font-bold">{r.routine.name}</h3>
                        <p className="text-base text-muted">
                          {r.exerciseCount} {plural(r.exerciseCount, 'cvik', 'cviky', 'cvikov')}
                          {r.exerciseCount > 0 && ' · ' + preview(r)}
                        </p>
                      </Link>
                      <Link to={'/routines/' + r.routine.id} aria-label={'Upraviť rutinu ' + r.routine.name} className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted">
                        <Pencil className="size-5" aria-hidden />
                      </Link>
                    </div>
                    <Button size="lg" className="mt-3 w-full" disabled={busy} onClick={() => void start(client.id, r.routine.id)}>
                      Začať rutinu
                    </Button>
                  </article>
                ))}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
