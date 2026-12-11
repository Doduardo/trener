import { useRef, useState } from 'react'
import { signInWithGoogle, supabase } from '../sync/supabase'
import { Button } from '../ui/Button'
import { Field } from '../ui/Inputs'
import { Logo } from '../ui/Logo'
import { t } from '../i18n'

/** What to say about a failed sign-in, in words a person can act on. */
function why(error: { message: string; status?: number }): string {
  if (/fetch|network|load failed|timeout/i.test(error.message)) return t('Bez internetu sa prihlásiť nedá.')
  if (error.status === 429 || /rate limit/i.test(error.message)) return t('Príliš veľa pokusov. Skús to o chvíľu.')
  if (error.status === 400 || /invalid login|credentials/i.test(error.message)) return t('E-mail alebo heslo nesedí.')
  return t('Prihlásenie sa nepodarilo. Skús to znova.')
}

/** The only way in: an account made by the owner. There is no sign-up here. */
export function Login({ problem }: { problem?: string | null } = {}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [googleError, setGoogleError] = useState<string | undefined>(
    problem === 'no_access'
      ? t('Pre tento Google účet nie je vytvorený prístup. Požiadaj správcu o pridanie.')
      : problem === 'offline'
        ? t('Bez internetu sa prihlásiť nedá.')
        : problem
          ? t('Prihlásenie cez Google sa nepodarilo. Skús to znova.')
          : undefined,
  )
  const latch = useRef(false)

  async function google() {
    setGoogleBusy(true)
    setGoogleError(undefined)
    try {
      const err = await signInWithGoogle()
      if (err) {
        setGoogleError(t('Prihlásenie cez Google sa nepodarilo. Skús to znova.'))
        setGoogleBusy(false)
      }
      // otherwise the browser is already on its way to Google
    } catch {
      setGoogleError(t('Bez internetu sa prihlásiť nedá.'))
      setGoogleBusy(false)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (latch.current) return
    latch.current = true
    setBusy(true)
    setError(undefined)
    try {
      const { error: err } = await supabase().auth.signInWithPassword({ email: email.trim(), password })
      if (err) setError(why(err))
    } catch {
      setError(t('Bez internetu sa prihlásiť nedá.'))
    } finally {
      latch.current = false
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center px-6 py-10">
      <h1 className="mb-2">
        <Logo size="lg" />
      </h1>
      <p className="mb-1 font-brand text-sm italic tracking-widest text-accent">Where progress is built.</p>
      <p className="mb-8 text-sm text-muted">{t('Systém pre tréningy, plánovanie a sledovanie výsledkov.')}</p>
      <h2 className="mb-4 text-lg font-semibold">{t('Prihlás sa do svojho účtu.')}</h2>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label={t('E-mail')} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Field
          label={t('Heslo')}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={error}
          required
        />
        <Button type="submit" size="lg" loading={busy} disabled={!email.trim() || !password}>{t('Prihlásiť sa')}</Button>
      </form>
      <div className="my-5 flex items-center gap-3 text-sm text-muted" aria-hidden>
        <span className="h-px flex-1 bg-border" />
        {t('alebo')}
        <span className="h-px flex-1 bg-border" />
      </div>
      <Button type="button" variant="secondary" size="lg" loading={googleBusy} onClick={() => void google()}>{t('Pokračovať cez Google')}</Button>
      {googleError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {googleError}
        </p>
      )}
      <p className="mt-6 text-sm text-muted">{t('Účet sa nedá vytvoriť v appke. Ak si zabudol heslo, zmeníš ho v správe projektu.')}</p>
    </main>
  )
}
