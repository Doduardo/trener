import shield from '../assets/sculptures/shield.webp'
import { t } from '../i18n'
import { Logo, Motto } from './Logo'

/** The start of the app: a Spartan shield is raised, the name comes in under it; `leaving` fades it over the app. */
export function Splash({ leaving = false }: { leaving?: boolean }) {
  return (
    <div role="status" className={['splash fixed inset-0 z-50 grid place-items-center bg-bg', leaving ? 'splash-out pointer-events-none' : ''].join(' ')}>
      <span className="sr-only">{t('Načítavam…')}</span>
      <div className="flex flex-col items-center gap-6" aria-hidden>
        <img src={shield} width={640} height={640} alt="" fetchPriority="high" className="splash-shield size-52 lg:size-60" />
        <span className="splash-word flex flex-col items-center gap-4">
          <Logo size="md" />
          <Motto className="h-2.5 text-muted" />
        </span>
      </div>
    </div>
  )
}
