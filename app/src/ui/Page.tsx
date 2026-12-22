import type { ReactNode } from 'react'
import { useRoomForAside } from '../lib/media'
import { t } from '../i18n'

/**
 * A main screen on a wide window: the content uses the room there is, and `aside` stands beside it with what belongs
 * to this screen only. On a phone it is just the content; the aside is not drawn at all.
 * Anything a phone needs too has its own place in the content.
 */
export function Page({ children, aside, className = '', reading = false }: { children: ReactNode; aside?: ReactNode; className?: string; /** One column of text or fields: it keeps a readable width. */ reading?: boolean }) {
  const room = useRoomForAside()
  const beside = room && aside
  // the same elements with and without the panel, so the screen keeps its state when the window or the panel changes
  return (
    <div data-page="" className={!beside ? '' : reading ? 'grid grid-cols-[minmax(0,760px)_var(--aside-w)] items-start gap-10' : 'grid grid-cols-[minmax(0,1fr)_var(--aside-w)] items-start gap-10'}>
      <main className={['page-wide min-w-0', reading ? 'lg:max-w-[760px]' : '', className].join(' ')}>{children}</main>
      {beside && <aside aria-label={t('Súvislosti')} className="no-print sticky top-4 flex max-h-[calc(100dvh-2rem)] flex-col gap-8 overflow-y-auto border-l border-border pl-6 pt-5">
        {aside}
      </aside>}
    </div>
  )
}

/** One block of the context panel. */
export function AsideBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="meta slash mb-2">{title}</h2>
      {children}
    </section>
  )
}

/** Labels with their figures, one per line. */
export function Facts({ items }: { items: { label: string; value: ReactNode; tone?: string }[] }) {
  return (
    <dl className="ledger text-sm">
      {items.map((it) => (
        <div key={it.label} className="flex items-baseline justify-between gap-3 py-2.5">
          <dt className="text-muted">{it.label}</dt>
          <dd className={['tnum text-right font-semibold', it.tone ?? ''].join(' ')}>{it.value}</dd>
        </div>
      ))}
    </dl>
  )
}
