import type { Reason } from '../data/overview'
import { reasonText, reasonTone } from '../lib/when'

/** Why a client needs a look, as one line of words; the colour only backs them. */
export function Reasons({ reasons, className = '' }: { reasons: Reason[]; className?: string }) {
  return (
    <span className={['nums block text-sm font-medium', className].join(' ')}>
      {reasons.map((r, i) => (
        <span key={r.kind}>
          {i > 0 && <span className="text-muted" aria-hidden> · </span>}
          <span className={reasonTone(r)}>{reasonText(r)}</span>
        </span>
      ))}
    </span>
  )
}
