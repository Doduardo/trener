import { useRef, useState } from 'react'
import { setNewPassword } from '../sync/supabase'
import { Button } from '../ui/Button'
import { Field } from '../ui/Inputs'
import { Logo } from '../ui/Logo'
import { t } from '../i18n'

const problem = {
  weak: 'Heslo je príliš slabé. Použi aspoň 8 znakov.',
  same: 'Nové heslo musí byť iné ako to staré.',
  offline: 'Bez internetu sa heslo zmeniť nedá.',
  rate: 'Príliš veľa pokusov. Skús to o chvíľu.',
  failed: 'Heslo sa nepodarilo zmeniť. Skús to znova.',
} as const

/** After a reset code or link: choose the new password. The app opens as soon as it is saved. */
export function NewPassword() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const latch = useRef(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (latch.current) return
    if (password.length < 8) return setError(t(problem.weak))
    latch.current = true
    setBusy(true)
    setError(undefined)
    try {
      const r = await setNewPassword(password)
      if (r !== 'ok') setError(t(problem[r]))
    } finally {
      latch.current = false
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center px-6 py-10">
      <h1 className="mb-6">
        <Logo size="lg" />
      </h1>
      <h2 className="mb-1 text-lg font-semibold">{t('Nové heslo')}</h2>
      <p className="mb-4 text-sm text-muted">{t('Vyber si nové heslo. Aspoň 8 znakov.')}</p>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label={t('Nové heslo')} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error} required />
        <Button type="submit" size="lg" loading={busy} disabled={!password}>{t('Uložiť heslo')}</Button>
      </form>
    </main>
  )
}
