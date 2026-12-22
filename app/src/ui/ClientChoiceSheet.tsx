import { useLiveQuery } from 'dexie-react-hooks'
import { getCredit } from '../data/clients'
import { useVisibleClients } from '../hooks'
import type { Client } from '../data/types'
import { BottomSheet } from './Chrome'
import { CreditBadge } from './Credit'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'

/** "For whom?": every client with what is left on their credit. Picking one calls back, nothing else happens here. */
export function ClientChoiceSheet({ open, onClose, title, onPick }: { open: boolean; onClose: () => void; title: string; onPick: (client: Client) => void }) {
  const clients = useVisibleClients()
  const choices = useLiveQuery(async () => {
    return Promise.all((clients ?? []).map(async (c) => ({ client: c, credit: await getCredit(c.id) })))
  }, [clients])
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      <ul className="flex flex-col gap-2">
        {choices?.map(({ client: c, credit }) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onPick(c)}
              className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg bg-surface-2 p-3 text-left"
            >
              <span className="min-w-0 break-words text-base font-semibold">{c.is_self ? clientName(c) + t(' (tvoj tréning)') : c.name}</span>
              {!c.is_self && <CreditBadge credit={credit} />}
            </button>
          </li>
        ))}
      </ul>
    </BottomSheet>
  )
}
