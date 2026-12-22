import { Helmet, Helmets } from './icons'
import type { Role } from '../lib/role'
import { t } from '../i18n'

const options: { value: Role; title: string; text: string; Icon: typeof Helmet }[] = [
  { value: 'coach', title: 'Som tréner', text: 'Spravujem klientov, ich plány, tréningy a platby. Svoje tréningy si môžem zapisovať tiež.', Icon: Helmets },
  { value: 'self', title: 'Trénujem sám', text: 'Zapisujem si len svoje tréningy a sledujem svoj progres.', Icon: Helmet },
]

/** Two big choices for what the account is used for. */
export function RoleOptions({ value, onChange, label }: { value: Role | null; onChange: (r: Role) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-2">
      {options.map(({ value: v, title, text, Icon }) => {
        const on = v === value
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v)}
            className={[
              'flex min-h-16 items-start gap-3 rounded-lg p-3 text-left transition-colors',
              on ? 'bg-accent-soft shadow-[0_0_0_2px_var(--accent)]' : 'bg-surface shadow-card hover:bg-surface-2',
            ].join(' ')}
          >
            <Icon className={['mt-0.5 size-5 shrink-0', on ? 'text-accent-text' : 'text-muted'].join(' ')} aria-hidden />
            <span>
              <span className="block text-base font-semibold">{t(title)}</span>
              <span className="block text-sm text-muted">{t(text)}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
