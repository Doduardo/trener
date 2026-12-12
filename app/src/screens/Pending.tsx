import { useEffect } from 'react'
import { Button } from '../ui/Button'
import { LogoLoader } from '../ui/Logo'
import { t } from '../i18n'
import type { Access } from '../sync/approval'

/** Shown instead of the app while the admin has not approved the account (or after they said no). */
export function Pending({ access, email, recheck, signOut }: { access: Exclude<Access, 'approved'>; email: string; recheck: () => void; signOut: () => void }) {
  // the admin may approve at any moment: look again now and then, and when the person comes back to the app
  useEffect(() => {
    if (access !== 'pending') return
    const wake = () => {
      if (document.visibilityState === 'visible') recheck()
    }
    const id = setInterval(wake, 10_000)
    document.addEventListener('visibilitychange', wake)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [access, recheck])

  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col items-stretch justify-center gap-4 px-6 py-10">
      {access === 'pending' && <LogoLoader className="mx-auto mb-2 size-20" />}
      <h1 className="text-center text-2xl font-bold">{access === 'pending' ? t('Čaká sa na schválenie') : t('Registrácia zamietnutá')}</h1>
      <p role="status" className="text-center text-muted">
        {access === 'pending'
          ? t('Účet {email} musí najprv schváliť administrátor. Keď to urobí, appka sa otvorí sama.', { email })
          : t('Administrátor tento účet neschválil. Ak si myslíš, že ide o omyl, ozvi sa mu.')}
      </p>
      {access === 'pending' && <Button onClick={recheck}>{t('Skontrolovať teraz')}</Button>}
      <Button variant="secondary" onClick={signOut}>{t('Odhlásiť sa')}</Button>
    </main>
  )
}
