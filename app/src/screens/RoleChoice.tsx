import { useState } from 'react'
import { setRole } from '../lib/role'
import type { Role } from '../lib/role'
import { AuthShell } from '../ui/AuthShell'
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
    <AuthShell>
      <h2 className="mb-1 text-lg font-semibold">{t('Ako budeš appku používať?')}</h2>
      <p className="mb-5 text-sm text-muted">{t('Dá sa to neskôr zmeniť v Nastaveniach.')}</p>
      <RoleOptions value={null} onChange={(r) => void choose(r)} label={t('Typ účtu')} />
    </AuthShell>
  )
}
