import { t } from '../i18n'

/** The start of the app: the F draws itself and fills, the word comes in under it; `leaving` fades it over the app. */
export function Splash({ leaving = false }: { leaving?: boolean }) {
  return (
    <div role="status" className={['splash fixed inset-0 z-50 grid place-items-center bg-bg', leaving ? 'splash-out pointer-events-none' : ''].join(' ')}>
      <span className="sr-only">{t('Načítavam…')}</span>
      <div className="flex flex-col items-center gap-3" aria-hidden>
        <svg viewBox="20 24 170 164" className="size-24" focusable="false">
          <path pathLength={1} d="M64 30 L182 30 L173 58 L104 58 L98 84 L52 84 Z" />
          <path pathLength={1} d="M50.8 90 L166 90 L158 116 L91.1 116 L28 182 Z" />
        </svg>
        <span className="splash-word font-brand text-3xl font-extrabold uppercase tracking-[0.12em]">Forge</span>
      </div>
    </div>
  )
}
