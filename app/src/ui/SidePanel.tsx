import { t } from '../i18n'
import { Logo } from './Logo'
import { useTabs } from './Chrome'
import type { Tab } from './Chrome'

/** Desktop only (a wide window): the main tabs as a left column instead of the bar at the bottom. */
export function SideNav({ current, onChange }: { current: Tab; onChange: (t: Tab) => void }) {
  const tabs = useTabs()
  return (
    <aside
      aria-label={t('Hlavná navigácia')}
      className="no-print fixed inset-y-0 left-0 z-10 hidden w-[var(--side-w)] flex-col border-r border-border bg-sidebar px-3 py-6 lg:flex"
    >
      <div className="mb-8 px-3">
        <Logo size="md" />
      </div>
      <nav>
        <ul className="flex flex-col gap-1">
          {tabs.map(({ id, label, Icon }) => {
            const on = id === current
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-current={on ? 'page' : undefined}
                  onClick={() => onChange(id)}
                  className={[
                    'group relative flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-base transition-colors focus-visible:-outline-offset-2',
                    on ? 'bg-surface-2 font-semibold text-text' : 'font-medium text-muted hover:bg-surface hover:text-text',
                  ].join(' ')}
                >
                  <span aria-hidden className={['absolute left-0 h-5 w-0.5 bg-accent-line transition-opacity', on ? 'opacity-100' : 'opacity-0'].join(' ')} />
                  <Icon className="size-5" strokeWidth={on ? 2 : 1.75} aria-hidden />
                  {t(label)}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
      <p lang="en" className="editorial mt-auto px-3 text-lg leading-6 text-muted">The philosophy of strength.</p>
    </aside>
  )
}
