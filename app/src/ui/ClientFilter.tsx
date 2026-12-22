import { Check, ChevronDown, Search } from 'lucide-react'
import { Helmets } from './icons'
import { useState } from 'react'
import { foldName, setCurrentClient } from '../data/clients'
import type { Client } from '../data/types'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'
import { BottomSheet } from './Chrome'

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

/**
 * "Everyone" or one client, as a single row that opens a list (with a search once the list is long). A row of chips
 * stops being readable with many clients. Shown only when there is more than one client to choose from.
 */
export function ClientFilter({ clients, value, onChange, label }: { clients: Client[] | undefined; value: string; onChange: (id: string) => void; label: string }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  if (!clients || clients.length < 2) return null
  const options = [{ id: ALL_CLIENTS, name: t('Všetci') }, ...clients.map((c) => ({ id: c.id, name: clientName(c) }))]
  const current = options.find((o) => o.id === value) ?? options[0]
  const needle = foldName(query)
  const shown = needle === '' ? options : options.filter((o) => foldName(o.name).includes(needle))
  function close() {
    setOpen(false)
    setQuery('')
  }
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={label + ': ' + current.name}
        onClick={() => setOpen(true)}
        className="mb-4 flex min-h-11 w-full items-center justify-between gap-3 rounded-md bg-surface-2 px-4 text-left transition duration-150 active:scale-[0.99]"
      >
        <span className="flex min-w-0 items-center gap-3">
          <Helmets className="size-5 shrink-0 text-muted" aria-hidden />
          <span className="truncate text-base font-semibold">{current.name}</span>
        </span>
        <ChevronDown className="size-5 shrink-0 text-muted" aria-hidden />
      </button>
      <BottomSheet open={open} onClose={close} title={label}>
        {clients.length >= 8 && (
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              aria-label={t('Hľadať klienta')}
              placeholder={t('Hľadať klienta')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
              className="h-11 w-full rounded-sm border border-border-input bg-surface pl-10 pr-4 text-base"
            />
          </div>
        )}
        <ul className="flex flex-col gap-2">
          {shown.map((o) => {
            const on = o.id === current.id
            return (
              <li key={o.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    onChange(o.id)
                    close()
                  }}
                  className={['flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-4 text-left text-base font-semibold', on ? 'bg-accent text-on-accent' : 'bg-surface-2 text-text'].join(' ')}
                >
                  <span className="min-w-0 break-words">{o.name}</span>
                  {on && <Check className="size-5 shrink-0" aria-hidden />}
                </button>
              </li>
            )
          })}
        </ul>
        {shown.length === 0 && <p className="py-3 text-sm text-muted">{t('Nikto sa nezhoduje s „{query}".', { query })}</p>}
      </BottomSheet>
    </>
  )
}
