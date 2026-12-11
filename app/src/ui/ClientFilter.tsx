import { useState } from 'react'
import { setCurrentClient } from '../data/clients'
import type { Client } from '../data/types'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'

export const ALL_CLIENTS = 'all'
export const TRAINING_FILTER = 'training-filter'

/**
 * Open the Training tab on this client's routines. The client also becomes the open one, which new routines
 * are made for; while a workout is in progress that cannot change, and the tab still opens on the client.
 */
export async function focusTraining(clientId: string): Promise<void> {
  try {
    localStorage.setItem(TRAINING_FILTER, clientId)
  } catch {
    // private mode: the tab opens on everyone
  }
  try {
    await setCurrentClient(clientId)
  } catch {
    // a workout is in progress
  }
}

/** The chosen client of a list (or all), remembered between visits. A client that is gone falls back to everyone. */
export function useClientFilter(storageKey: string, clients: Client[] | undefined): [string, (id: string) => void] {
  const [chosen, setChosen] = useState(() => {
    try {
      return localStorage.getItem(storageKey) ?? ALL_CLIENTS
    } catch {
      return ALL_CLIENTS
    }
  })
  const filter = clients && chosen !== ALL_CLIENTS && !clients.some((c) => c.id === chosen) ? ALL_CLIENTS : chosen
  function choose(id: string) {
    setChosen(id)
    try {
      localStorage.setItem(storageKey, id)
    } catch {
      // private mode: the choice just lasts until the page closes
    }
  }
  return [filter, choose]
}

/** "Everyone" and one chip per client. Shown only when there is more than one client to choose from. */
export function ClientFilter({ clients, value, onChange, label }: { clients: Client[] | undefined; value: string; onChange: (id: string) => void; label: string }) {
  if (!clients || clients.length < 2) return null
  return (
    <div role="group" aria-label={label} className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {[{ id: ALL_CLIENTS, name: t('Všetci') }, ...clients.map((c) => ({ id: c.id, name: clientName(c) }))].map((o) => {
        const on = o.id === value
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={['min-h-10 shrink-0 rounded-pill px-4 text-sm font-semibold', on ? 'bg-accent text-on-accent' : 'bg-surface-2 text-text'].join(' ')}
          >
            {o.name}
          </button>
        )
      })}
    </div>
  )
}
