import { ChevronRight, ClipboardPlus, Plus, Settings2 } from 'lucide-react'
import { Halter } from '../ui/icons'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ClientError, setCurrentClient } from '../data/clients'
import type { Client } from '../data/types'
import { useActiveWorkout, useStartFor, useUpcoming, useVisibleClients } from '../hooks'
import { clientName } from '../i18n/clientName'
import { Button, IconLink } from '../ui/Button'
import { ClientChoiceSheet } from '../ui/ClientChoiceSheet'
import { ALL_CLIENTS, ClientFilter, TRAINING_FILTER, useClientFilter } from '../ui/ClientFilter'
import { ClientRoutines } from '../ui/ClientRoutines'
import { useDay } from '../lib/day'
import { useRoomForAside } from '../lib/media'
import { useIsCoach } from '../lib/role'
import { dayLabel } from '../lib/when'
import { AsideBlock, Page } from '../ui/Page'
import { t } from '../i18n'

type Asking = 'empty' | 'routine' | null

/** S01: where a workout starts: empty, or from a routine. The routines of everyone, or of the client chosen above them. */
export function Training() {
  const navigate = useNavigate()
  const active = useActiveWorkout()
  const clients = useVisibleClients()
  const [filter, setFilter] = useClientFilter(TRAINING_FILTER, clients)
  const starter = useStartFor()
  const [asking, setAsking] = useState<Asking>(null)
  const [note, setNote] = useState<string | null>(null)
  const coach = useIsCoach()
  const today = useDay()
  const upcoming = useUpcoming()
  const room = useRoomForAside()
  // what the panel is about: the chosen client's next sessions, or everyone's
  const ahead = upcoming?.filter((x) => filter === ALL_CLIENTS || x.client.id === filter).slice(0, 6) ?? []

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
    <Page
      className="pt-4"
      aside={
        <>
          <AsideBlock title={t('Naplánované')}>
            {ahead.length === 0 ? (
              <p className="text-sm text-muted">{t('Na najbližšie dni nič.')}</p>
            ) : (
              <ul className="ledger">
                {ahead.map(({ client, session }) => (
                  <li key={session.plan_id + session.day + session.routine_id}>
                    <Link to={'/routines/' + session.routine_id} className="row-link block py-2.5 text-sm">
                      <span className="block font-semibold">{session.routine_name}</span>
                      <span className="nums block text-muted">
                        {dayLabel(session.day, today)}{session.time ? ' ' + session.time : ''}{coach && ' · ' + clientName(client)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </AsideBlock>
          <AsideBlock title={t('Cviky')}>
            <p className="text-sm text-muted">{t('Knižnica a vlastné cviky')}</p>
            <Link to="/exercises" className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-accent-text">
              <Halter className="size-4" aria-hidden /> {t('Otvoriť knižnicu')}
            </Link>
          </AsideBlock>
        </>
      }
    >
      <h1 className="rule-top mb-6 screen-title">{t('Tréning')}</h1>

      {/* a running workout is in the strip above the tab bar; another can't start until it ends */}
      {!active && (
        <Button variant="primary" size="lg" className="w-full gap-3 lg:w-auto" onClick={() => ask('empty')} loading={starter.busy} disabled={!clients}>
          <Plus className="size-5" aria-hidden />{' '}{t('Začať prázdny tréning')}</Button>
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
            <div className="-mr-2 flex items-center">
              <IconLink plain to="/routines/manage" label={t('Spravovať')}>
                <Settings2 className="size-5" aria-hidden />
              </IconLink>
              <Button variant="ghost" size="icon" aria-label={t('Nová rutina')} onClick={() => ask('routine')}>
                <ClipboardPlus className="size-5" aria-hidden />
              </Button>
            </div>
          </div>
          <div className="lg:max-w-[360px]"><ClientFilter clients={clients} value={filter} onChange={setFilter} label={t('Čie rutiny zobraziť')} /></div>
          <ClientRoutines clientId={filter === ALL_CLIENTS ? null : filter} onNew={() => ask('routine')} />
        </section>
      )}

      {!room && <Link to="/exercises" className="row-link mt-6 flex min-h-16 items-center gap-3 py-3">
        <span className="flex size-6 shrink-0 items-center justify-center text-accent-text" aria-hidden>
          <Halter className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="item-title block">{t('Cviky')}</span>
          <span className="block truncate text-sm text-muted">{t('Knižnica a vlastné cviky')}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
      </Link>}

      <ClientChoiceSheet
        open={asking != null}
        onClose={() => setAsking(null)}
        title={asking === 'routine' ? t('Pre koho je rutina?') : t('Pre koho trénuješ?')}
        onPick={(c) => asking && void forClient(c, asking)}
      />
    </Page>
  )
}
