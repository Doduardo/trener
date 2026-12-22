import { t } from '../i18n'
import { Logo, LogoMark } from './Logo'

/** The start of the app: the letter is carved out, the name comes in under it; `leaving` fades it over the app. */
export function Splash({ leaving = false }: { leaving?: boolean }) {
  return (
    <div role="status" className={['splash fixed inset-0 z-50 grid place-items-center bg-bg', leaving ? 'splash-out pointer-events-none' : ''].join(' ')}>
      <span className="sr-only">{t('Načítavam…')}</span>
      <div className="flex flex-col items-center gap-6" aria-hidden>
        <LogoMark className="splash-mark size-24" />
        <span className="splash-word">
          <Logo size="md" />
        </span>
      </div>
    </div>
  )
}
