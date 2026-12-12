import { useRef, useState } from 'react'
import { requestPasswordReset, signInWithGoogle, signUpWithEmail, supabase, verifyRecoveryCode } from '../sync/supabase'
import type { SignUpResult } from '../sync/supabase'
import type { Role } from '../lib/role'
import { RoleOptions } from '../ui/RoleOptions'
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

const signUpProblem: Record<Exclude<SignUpResult, 'signed-in' | 'confirm'>, string> = {
  refused: 'Registrácia je vypnutá. Požiadaj správcu o účet.',
  exists: 'Na tento e-mail už účet existuje. Prihlás sa.',
  weak: 'Heslo je príliš slabé. Použi aspoň 8 znakov.',
  offline: 'Bez internetu sa účet vytvoriť nedá.',
  rate: 'Príliš veľa pokusov. Skús to o chvíľu.',
  failed: 'Účet sa nepodarilo vytvoriť. Skús to znova.',
}

const resetProblem = {
  offline: 'Bez internetu sa heslo obnoviť nedá.',
  rate: 'Príliš veľa pokusov. Skús to o chvíľu.',
  failed: 'E-mail sa nepodarilo poslať. Skús to znova.',
} as const

/** Sign in, make a new account and say what it will be used for, or get a forgotten password back. */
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
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in')
  const [asked, setAsked] = useState(false) // the reset e-mail is on its way: now the code
  const [code, setCode] = useState('')
  const [role, setRole] = useState<Role | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)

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
      if (mode === 'reset') {
        if (!asked) {
          const r = await requestPasswordReset(email.trim())
          if (r === 'ok') setAsked(true)
          else setError(t(resetProblem[r]))
        } else {
          const r = await verifyRecoveryCode(email.trim(), code.trim())
          // on success the new-password screen takes over by itself
          if (r !== 'ok') setError(t(r === 'invalid' ? 'Kód nesedí alebo mu vypršala platnosť. Pošli si nový.' : resetProblem[r]))
        }
        return
      }
      if (mode === 'up') {
        if (!role) {
          setError(t('Vyber, ako budeš appku používať.'))
          return
        }
        if (password.length < 8) {
          setError(t('Heslo je príliš slabé. Použi aspoň 8 znakov.'))
          return
        }
        const r = await signUpWithEmail(email.trim(), password, role)
        if (r === 'confirm') setSentTo(email.trim())
        else if (r !== 'signed-in') setError(t(signUpProblem[r]))
        return
      }
      const { error: err } = await supabase().auth.signInWithPassword({ email: email.trim(), password })
      if (err) setError(why(err))
    } catch {
      setError(t('Bez internetu sa prihlásiť nedá.'))
    } finally {
      latch.current = false
      setBusy(false)
    }
  }

  if (sentTo)
    return (
      <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center px-6 py-10">
        <h1 className="mb-6">
          <Logo size="lg" />
        </h1>
        <h2 className="mb-2 text-lg font-semibold">{t('Skontroluj e-mail')}</h2>
        <p role="status" className="mb-6 text-muted">{t('Poslali sme potvrdzovací odkaz na {email}. Po jeho otvorení sa appka prihlási.', { email: sentTo })}</p>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={() => {
            setSentTo(null)
            setMode('in')
          }}
        >
          {t('Späť na prihlásenie')}
        </Button>
      </main>
    )

  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center px-6 py-10">
      <h1 className="mb-2">
        <Logo size="lg" />
      </h1>
      <p className="mb-1 font-heading text-base font-semibold text-text">Forge your progress.</p>
      <p className="mb-8 text-sm text-muted">{t('Systém pre tréningy, plánovanie a sledovanie výsledkov.')}</p>
      <h2 className="mb-4 text-lg font-semibold">{mode === 'in' ? t('Prihlás sa do svojho účtu.') : mode === 'up' ? t('Vytvor si účet.') : t('Zabudnuté heslo')}</h2>
      {mode === 'reset' ? (
        <>
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <Field label={t('E-mail')} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} error={asked ? undefined : error} disabled={asked} required />
            {asked ? (
              <>
                <p role="status" className="text-sm text-muted">{t('Ak je na {email} účet, poslali sme tam e-mail s kódom. Zadaj ho, alebo otvor odkaz v e-maile.', { email: email.trim() })}</p>
                <Field label={t('Kód z e-mailu')} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} error={error} required />
                <Button type="submit" size="lg" loading={busy} disabled={!code.trim()}>{t('Overiť kód')}</Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setAsked(false)
                    setCode('')
                    setError(undefined)
                  }}
                >
                  {t('Poslať nový kód')}
                </Button>
              </>
            ) : (
              <Button type="submit" size="lg" loading={busy} disabled={!email.trim()}>{t('Poslať kód')}</Button>
            )}
          </form>
          <p className="mt-6 text-sm text-muted">
            <button
              type="button"
              className="font-semibold text-accent-text underline"
              onClick={() => {
                setMode('in')
                setAsked(false)
                setCode('')
                setError(undefined)
              }}
            >
              {t('Späť na prihlásenie')}
            </button>
          </p>
        </>
      ) : (
        <>
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <Field label={t('E-mail')} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Field
              label={t('Heslo')}
              type="password"
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={error}
              required
            />
                {mode === 'in' && (
              <button
                type="button"
                className="-mt-2 self-start text-sm font-semibold text-accent-text underline"
                onClick={() => {
                  setMode('reset')
                  setError(undefined)
                }}
              >
                {t('Zabudnuté heslo?')}
              </button>
            )}
        {mode === 'up' && <RoleOptions value={role} onChange={setRole} label={t('Typ účtu')} />}
            <Button type="submit" size="lg" loading={busy} disabled={!email.trim() || !password}>{mode === 'in' ? t('Prihlásiť sa') : t('Vytvoriť účet')}</Button>
          </form>
          <div className="my-5 flex items-center gap-3 text-sm text-muted" aria-hidden>
            <span className="h-px flex-1 bg-border" />
            {t('alebo')}
            <span className="h-px flex-1 bg-border" />
          </div>
          <Button type="button" variant="secondary" size="lg" loading={googleBusy} onClick={() => void google()}>{t('Pokračovať cez Google')}</Button>
          {googleError && (
            <p role="alert" className="mt-3 text-sm text-danger-text">
              {googleError}
            </p>
          )}
          <p className="mt-6 text-sm text-muted">
            {mode === 'in' ? t('Ešte nemáš účet?') : t('Už máš účet?')}{' '}
            <button
              type="button"
              className="font-semibold text-accent-text underline"
              onClick={() => {
                setMode(mode === 'in' ? 'up' : 'in')
                setError(undefined)
              }}
            >
              {mode === 'in' ? t('Vytvoriť účet') : t('Prihlásiť sa')}
            </button>
          </p>
        </>
      )}
    </main>
  )
}
