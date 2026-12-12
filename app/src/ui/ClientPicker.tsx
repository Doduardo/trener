import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { getCredit, listClients, setCurrentClient } from '../data/clients'
import { useActiveWorkout, useCurrentClient } from '../hooks'
import { BottomSheet, ClientSwitcher } from './Chrome'
import { CreditBadge } from './Credit'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'

/**
 * The one place that says whose data the screen shows and lets you change it.
 * Every screen that follows the current client carries this, so it looks and works the same everywhere.
 */
export function ClientPicker() {
  const client = useCurrentClient()
  const active = useActiveWorkout()
  const [open, setOpen] = useState(false)
  const choices = useLiveQuery(async () => {
    const clients = await listClients()
    return Promise.all(clients.map(async (c) => ({ client: c, credit: await getCredit(c.id) })))
  }, [])

  return (
    <>
      <ClientSwitcher name={client ? clientName(client) : ''} single={choices != null && choices.length < 2} locked={active != null} onOpen={() => setOpen(true)} />
      <BottomSheet open={open} onClose={() => setOpen(false)} title={t('Pre koho trénuješ?')}>
        <ul className="flex flex-col gap-2">
          {choices?.map(({ client: c, credit: cr }) => (
            <li key={c.id}>
              <button
                type="button"
                aria-current={c.id === client?.id ? 'true' : undefined}
                onClick={async () => {
                  await setCurrentClient(c.id)
                  setOpen(false)
                }}
                className={[
                  'flex min-h-14 w-full items-center justify-between gap-3 rounded-lg p-3 text-left',
                  c.id === client?.id ? 'bg-accent-soft text-accent-text' : 'bg-surface-2',
                ].join(' ')}
              >
                <span className="min-w-0 break-words text-base font-semibold">{c.is_self ? clientName(c) + t(' (tvoj tréning)') : c.name}</span>
                {!c.is_self && <CreditBadge credit={cr} />}
              </button>
            </li>
          ))}
        </ul>
      </BottomSheet>
    </>
  )
}
