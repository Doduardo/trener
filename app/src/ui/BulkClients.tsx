import { Users } from 'lucide-react'
import { useState } from 'react'
import { createClients, parseNameList } from '../data/clients'
import { plural } from '../lib/format'
import { Button } from './Button'
import { TextArea } from './Inputs'
import { t } from '../i18n'

/** Add several clients in one go from a list of names, one per line. */
export function BulkClientsSection() {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [done, setDone] = useState<{ created: number; existing: number } | null>(null)
  const names = parseNameList(text)

  async function run() {
    if (busy || names.length === 0) return
    setBusy(true)
    setError(undefined)
    try {
      const r = await createClients(names)
      setDone({ created: r.created.length, existing: r.existing.length })
      setText('')
    } catch {
      setError(t('Klientov sa nepodarilo pridať, nič sa neuložilo.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-lg bg-surface p-3 shadow-card">
      <h3 className="mb-1 text-base font-semibold">{t('Pridať viac klientov naraz')}</h3>
      <p className="mb-3 text-sm text-muted">{t('Vlož mená, každé na samostatný riadok. Klient, ktorý už v appke je, sa preskočí.')}</p>
      <TextArea label={t('Mená klientov')} rows={5} value={text} onChange={(e) => { setText(e.target.value); setDone(null) }} />
      {names.length > 0 && (
        <p className="mt-2 text-sm text-muted">{t('Pridá sa {length} {plural}.', { length: names.length, plural: plural(names.length, 'meno', 'mená', 'mien') })}</p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger-text">
          {error}
        </p>
      )}
      {done && (
        <p role="status" className="mt-2 text-sm font-medium">{t('Pridaných {created} {plural}{extra}.', { created: done.created, plural: plural(done.created, 'klient', 'klienti', 'klientov'), extra: done.existing > 0 ? t(', {n} už v appke bolo', { n: done.existing }) : '' })}</p>
      )}
      <Button variant="secondary" size="lg" className="mt-3 w-full" loading={busy} disabled={names.length === 0} onClick={() => void run()}>
        <Users className="size-5" aria-hidden />{t('Pridať klientov')}</Button>
    </div>
  )
}
