import { useEffect, useRef, useState } from 'react'
import { db } from '../data/db'
import { resolveConflict } from '../sync/engine'
import { supabase } from '../sync/supabase'
import { Button } from '../ui/Button'
import { LogoLoader } from '../ui/Logo'
import { RadioList } from '../ui/Inputs'
import { plural } from '../lib/format'
import { t } from '../i18n'

/** A full-screen message before the app is ready. */
export function Splash({ text, retry, signOut }: { text: string; retry?: () => void; signOut?: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col items-stretch justify-center gap-4 px-6 py-10">
      {/* waiting (no way out offered): the mark moves; with a retry button something went wrong, so it stays still */}
      {!retry && !signOut && <LogoLoader className="mx-auto mb-2 size-20" />}
      <p role="status" className={'text-base' + (!retry && !signOut ? ' text-center text-muted' : '')}>
        {text}
      </p>
      {retry && <Button onClick={retry}>{t('Skúsiť znova')}</Button>}
      {signOut && (
        <Button variant="secondary" onClick={signOut}>{t('Odhlásiť sa')}</Button>
      )}
    </main>
  )
}

type Side = 'server' | 'device'

/**
 * The first meeting of this phone and the server, when both already hold data (or the
 * phone holds another account's). Nothing is deleted until the person confirms.
 */
export function ChooseSide({ kind, userId, email, onDone }: { kind: 'conflict' | 'foreign'; userId: string; email: string; onDone: () => void }) {
  const [side, setSide] = useState<Side>('server')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [mine, setMine] = useState<{ clients: number; workouts: number } | null>(null)
  const latch = useRef(false)

  useEffect(() => {
    void (async () => {
      const clients = (await db.clients.toArray()).filter((c) => !c.is_self).length
      setMine({ clients, workouts: await db.workouts.count() })
    })()
  }, [])

  async function go(keep: Side) {
    if (latch.current) return
    latch.current = true
    setBusy(true)
    setError(undefined)
    try {
      await resolveConflict(db, userId, keep)
      onDone()
    } catch {
      latch.current = false
      setBusy(false)
      setError(t('Nepodarilo sa. Skús to znova.'))
    }
  }

  const summary = mine ? mine.clients + ' ' + plural(mine.clients, 'klient', 'klienti', 'klientov') + ', ' + mine.workouts + ' ' + plural(mine.workouts, 'tréning', 'tréningy', 'tréningov') : ''

  if (kind === 'foreign')
    return (
      <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center gap-4 px-6 py-10">
        <h1 className="text-xl font-bold">{t('Dáta iného účtu')}</h1>
        <p>{t('Toto zariadenie obsahuje dáta, ktoré patria inému účtu ({p0}). S účtom {email} sa nedajú zmiešať.', { p0: summary || '…', email })}</p>
        <p className="text-muted">{t('Dáta v tomto zariadení zmažem a načítam dáta tohto účtu zo servera. Zmazanie sa nedá vrátiť.')}</p>
        {error && <p role="alert" className="text-danger-text">{error}</p>}
        <Button variant="danger" loading={busy} onClick={() => void go('server')}>{t('Zmazať dáta v zariadení a pokračovať')}</Button>
        <Button variant="secondary" disabled={busy} onClick={() => void supabase().auth.signOut({ scope: 'local' })}>{t('Odhlásiť sa')}</Button>
      </main>
    )

  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center gap-4 px-6 py-10">
      <h1 className="text-xl font-bold">{t('Dáta sú na dvoch miestach')}</h1>
      <p>{t('Na serveri aj v tomto zariadení ({p0}) už sú dáta. Dajú sa zachovať len jedny, vyber ktoré.', { p0: summary || '…' })}</p>
      <RadioList<Side>
        label={t('Ktoré dáta zachovať')}
        value={side}
        onChange={setSide}
        disabled={busy}
        options={[
          { value: 'server', label: t('Dáta zo servera'), hint: t('Dáta v tomto zariadení sa zmažú.') },
          { value: 'device', label: t('Dáta z tohto zariadenia'), hint: t('Dáta na serveri sa prepíšu.') },
        ]}
      />
      <p className="text-sm text-muted">{t('Druhá strana sa zmaže a nedá sa vrátiť. Ak váhaš, najprv v pôvodnom zariadení urob zálohu.')}</p>
      {error && <p role="alert" className="text-danger-text">{error}</p>}
      <Button variant="danger" loading={busy} onClick={() => void go(side)}>{t('Pokračovať')}</Button>
      <Button variant="secondary" disabled={busy} onClick={() => void supabase().auth.signOut({ scope: 'local' })}>{t('Odhlásiť sa')}</Button>
    </main>
  )
}
