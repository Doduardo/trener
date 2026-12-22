import { Check, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Client } from '../data/types'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'

/** One planned workout as a row: when, what, and for a coach whose. Today's and later ones look the same. */
export function PlannedRow({ when, time, name, client, note, done, to, onClick }: { when: string; time?: string | null; name: string; client?: Client; note?: string; done?: boolean; to?: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="nums w-[76px] shrink-0 text-sm font-semibold">
        {when}
        {time && <span className="block font-normal text-muted">{time}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="workout-name block">{name}</span>
        {(client || note) && (
          <span className="block break-words text-sm text-muted">
            {client && <span className="font-semibold text-text">{clientName(client)}</span>}
            {client && note && ' · '}
            {note}
          </span>
        )}
      </span>
      {done ? <Check className="size-5 shrink-0 text-success" aria-label={t('Dnes už odtrénované')} /> : <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />}
    </>
  )
  const row = 'row-link flex min-h-16 w-full items-center gap-3 py-3 text-left'
  return to ? <Link to={to} className={row}>{body}</Link> : <button type="button" onClick={onClick} className={row}>{body}</button>
}
