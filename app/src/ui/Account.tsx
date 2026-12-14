import { useLiveQuery } from 'dexie-react-hooks'
import { Cloud, CloudOff, LogOut, RefreshCw } from 'lucide-react'
import { useRef, useState } from 'react'
import { db } from '../data/db'
import { plural } from '../lib/format'
import { getSyncStatus } from '../sync/engine'
import { useSync } from '../sync/SyncProvider'
import { Button } from './Button'
import { BottomSheet } from './Chrome'
import { t } from '../i18n'

function ago(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000))
  if (s < 60) return t('pred chvíľou')
  const m = Math.round(s / 60)
  if (m < 60) return t('pred {n} min', { n: m })
  const h = Math.round(m / 60)
  if (h < 24) return t('pred {n} h', { n: h })
  return t('pred {n} dňami', { n: Math.round(h / 24) })
}

/** Profile header: sync now and sign out as icon buttons. Hidden when the build has no server. */
export function AccountActions() {
  const sync = useSync()
  const [sheet, setSheet] = useState(false)
  const [wipe, setWipe] = useState(true)
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState(false)
  const latch = useRef(false)
  if (!sync) return null

  async function out() {
    if (latch.current) return
    latch.current = true
    setBusy(true)
    setRefused(false)
    try {
      const ok = await sync!.signOut(wipe)
      if (!ok) setRefused(true)
    } finally {
      latch.current = false
      setBusy(false)
    }
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('Synchronizovať')}
          aria-busy={sync.syncing || undefined}
          disabled={sync.syncing}
          onClick={() => void sync.syncNow()}
        >
          <RefreshCw className={['size-5', sync.syncing ? 'animate-spin' : ''].join(' ')} aria-hidden />
        </Button>
        <Button variant="ghost" size="icon" className="text-muted!" aria-label={t('Odhlásiť sa')} onClick={() => setSheet(true)}>
          <LogOut className="size-5" aria-hidden />
        </Button>
      </div>

      <BottomSheet open={sheet} onClose={() => setSheet(false)} title={t('Odhlásiť sa')}>
        <p className="mb-3 text-sm text-muted">{t('Po odhlásení sa treba prihlásiť znova, aby sa appka otvorila.')}</p>
        <label className="mb-3 flex items-start gap-3 text-base">
          <input type="checkbox" className="mt-1 size-5" checked={wipe} onChange={(e) => setWipe(e.target.checked)} />
          <span>{t('Zmazať dáta z tohto zariadenia')}{' '}<span className="block text-sm text-muted">{t('Dáta zostanú na serveri. Zmaže sa len kópia v tomto telefóne, a to až keď je všetko odoslané.')}</span>
          </span>
        </label>
        {refused && (
          <p role="alert" className="mb-3 text-sm text-danger-text">{t('Niečo sa ešte neodoslalo (asi chýba internet), preto sa dáta nezmazali ani sa nikto neodhlásil. Skús to, keď budeš online.')}</p>
        )}
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => setSheet(false)}>{t('Zrušiť')}</Button>
          <Button variant="danger" className="flex-1" loading={busy} onClick={() => void out()}>{t('Odhlásiť sa')}</Button>
        </div>
      </BottomSheet>
    </>
  )
}

/** Profile: who is signed in and whether the data is on the server. Hidden when the build has no server. */
export function AccountSection() {
  const sync = useSync()
  const status = useLiveQuery(() => getSyncStatus(db), [])
  if (!sync) return null

  const pending = status?.pending ?? 0
  let text: string
  if (sync.error) text = sync.error
  else if (sync.syncing) text = t('Synchronizujem…')
  else if (sync.offline) text = t('Bez internetu.') + ' ' + (pending > 0 ? t('{n} {changes} sa odošle, keď sa pripojíš.', { n: pending, changes: plural(pending, 'zmena', 'zmeny', 'zmien') }) : t('Zmeny sa odošlú, keď sa pripojíš.'))
  else if (pending > 0) text = t('Čaká na odoslanie: {n} {changes}.', { n: pending, changes: plural(pending, 'zmena', 'zmeny', 'zmien') })
  else if (status?.lastSyncAt) text = t('Všetko je na serveri. Naposledy {when}.', { when: ago(status.lastSyncAt) })
  else text = t('Ešte sa nesynchronizovalo.')

  return (
    <section className="mb-6" aria-labelledby="account-title">
      <h2 id="account-title" className="sr-only">{t('Účet a synchronizácia')}</h2>
      <div className="rounded-lg bg-surface p-4">
        <div className="mb-3 flex items-center gap-3">
          <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-pill bg-accent-soft font-heading text-xl font-bold uppercase text-accent-text">
            {(sync.email ?? '?').charAt(0)}
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted">{t('Prihlásený ako')}</p>
            <p className="break-all text-base font-semibold">{sync.email}</p>
          </div>
        </div>
        <p
          role="status"
          className={['flex items-start gap-2 rounded-md bg-surface-2 px-3 py-2 text-sm', sync.error ? 'text-danger-text' : 'text-muted'].join(' ')}
        >
          {sync.offline ? <CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Cloud className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span>{text}</span>
        </p>
      </div>
    </section>
  )
}
