import { useState } from 'react'
import { setRole } from '../lib/role'
import type { Role } from '../lib/role'
import { Logo } from '../ui/Logo'
import { RoleOptions } from '../ui/RoleOptions'
import { t } from '../i18n'

/** Shown once, for a new account that has not said how it will be used (for example one made with Google). */
export function RoleChoice() {
  const [busy, setBusy] = useState(false)
  async function choose(r: Role) {
    if (busy) return
    setBusy(true)
    await setRole(r)
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center px-6 py-10">
      <h1 className="mb-6">
        <Logo size="md" />
      </h1>
      <h2 className="mb-1 font-heading text-xl font-bold">{t('Ako budeš appku používať?')}</h2>
      <p className="mb-5 text-sm text-muted">{t('Dá sa to neskôr zmeniť v Nastaveniach.')}</p>
      <RoleOptions value={null} onChange={(r) => void choose(r)} label={t('Typ účtu')} />
    </main>
  )
}
