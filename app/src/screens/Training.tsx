import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, ClipboardPlus, Dumbbell, Play, Plus, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ClientError, listClients, setCurrentClient } from '../data/clients'
import type { Client } from '../data/types'
import { useActiveWorkout, useStartFor } from '../hooks'
import { plural } from '../lib/format'
import { Button } from '../ui/Button'
import { ClientChoiceSheet } from '../ui/ClientChoiceSheet'
import { ALL_CLIENTS, ClientFilter, TRAINING_FILTER, useClientFilter } from '../ui/ClientFilter'
import { ClientRoutines } from '../ui/ClientRoutines'
import { formatClock, useTick } from '../ui/Workout'
import { t } from '../i18n'

type Asking = 'empty' | 'routine' | null

/** S01: where a workout starts: empty, or from a routine. The routines of everyone, or of the client chosen above them. */
export function Training() {
  const navigate = useNavigate()
  const active = useActiveWorkout()
  const clients = useLiveQuery(() => listClients(), [])
  const [filter, setFilter] = useClientFilter(TRAINING_FILTER, clients)
  const starter = useStartFor()
  const [asking, setAsking] = useState<Asking>(null)
  const [note, setNote] = useState<string | null>(null)
  useTick(1000, active != null)

  async function forClient(c: Client, what: Exclude<Asking, null>) {
    setAsking(null)
    if (what === 'empty') return void starter.empty(c.id)
    try {
      await setCurrentClient(c.id) // the routine editor follows the open client
      navigate('/routines/new')
    } catch (e) {
      setNote(e instanceof ClientError && e.code === 'workout_active' ? t('Najprv dokonči alebo zahoď prebiehajúci tréning.') : t('Nepodarilo sa otvoriť editor.'))
    }
  }

  /** With a client chosen above, or only one client, nobody needs to be asked. */
  function ask(what: Exclude<Asking, null>) {
    setNote(null)
    const only = filter !== ALL_CLIENTS ? clients?.find((c) => c.id === filter) : clients?.length === 1 ? clients[0] : undefined
    if (only) void forClient(only, what)
    else setAsking(what)
  }

  return (
    <main className="pt-4">
      <h1 className="rule-top mb-4 text-[48px] font-bold leading-[48px]">{t('Tréning')}</h1>

      {active ? (
        <section className="border-l-2 border-accent pl-4" aria-label={t('Prebiehajúci tréning')}>
          <p className="meta !text-accent-text">{t('Tréning prebieha')}</p>
          <p className="tnum mb-3 text-[40px] font-bold leading-10">
            {formatClock((Date.now() - active.workout.started_at) / 1000)} · {active.exercises.length} {plural(active.exercises.length, 'cvik', 'cviky', 'cvikov')}
          </p>
          <Link to="/workout" className="cut inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-md bg-accent px-6 font-semibold text-on-accent">
            <Play className="size-4" aria-hidden />{' '}{t('Pokračovať v tréningu')}</Link>
        </section>
      ) : (
        <Button variant="primary" size="lg" className="w-full justify-start gap-3 text-lg" onClick={() => ask('empty')} loading={starter.busy} disabled={!clients}>
          <Plus className="size-6" aria-hidden />{' '}{t('Začať prázdny tréning')}</Button>
      )}

      {(starter.error || note) && (
        <p role="alert" className="mt-3 rounded-md bg-danger-soft p-3 text-sm text-danger-text" onClick={() => (starter.clearError(), setNote(null))}>
          {starter.error ?? note}
        </p>
      )}

      {!active && (
        <section className="mt-8" aria-labelledby="routines-title">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="routines-title" className="meta slash">{t('Rutiny')}</h2>
            <div className="flex items-center gap-1">
              <Link to="/routines/manage" aria-label={t('Spravovať')} className="inline-flex size-11 items-center justify-center rounded-md text-accent-text transition duration-150 active:scale-[0.97]">
                <Settings2 className="size-5" aria-hidden />
              </Link>
              <button type="button" aria-label={t('Nová rutina')} onClick={() => ask('routine')} className="inline-flex size-11 items-center justify-center rounded-md border border-border-input transition duration-150 active:scale-[0.97]">
                <ClipboardPlus className="size-5" aria-hidden />
              </button>
            </div>
          </div>
          <ClientFilter clients={clients} value={filter} onChange={setFilter} label={t('Čie rutiny zobraziť')} />
          <ClientRoutines clientId={filter === ALL_CLIENTS ? null : filter} />
        </section>
      )}

      <Link to="/exercises" className="mt-8 flex min-h-16 items-center gap-3 rounded-lg bg-surface px-4 py-3">
        <span className="flex size-6 shrink-0 items-center justify-center text-accent-text" aria-hidden>
          <Dumbbell className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[26px] font-bold uppercase leading-7">{t('Cviky')}</span>
          <span className="block truncate text-sm text-muted">{t('Knižnica a vlastné cviky')}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
      </Link>

      <ClientChoiceSheet
        open={asking != null}
        onClose={() => setAsking(null)}
        title={asking === 'routine' ? t('Pre koho je rutina?') : t('Pre koho trénuješ?')}
        onPick={(c) => asking && void forClient(c, asking)}
      />
    </main>
  )
}
