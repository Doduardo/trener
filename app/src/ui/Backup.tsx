import { useLiveQuery } from 'dexie-react-hooks'
import { forgetKept } from '../lib/kept'
import { AlertTriangle, Download, FileSpreadsheet, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { BackupError, backupFileName, buildBackup, buildCsv, getBackupStatus, importBackup, isEncrypted, markBackedUp, parseBackup, previewImport, serializeBackup } from '../data/backup'
import type { BackupFile, ImportMode, ImportPreview } from '../data/backup'
import { listClients } from '../data/clients'
import { canShareFile, downloadFile, fmtBytes, shareFile } from '../lib/files'
import { plural } from '../lib/format'
import { Button } from './Button'
import { BottomSheet } from './Chrome'
import { Field, RadioList, SelectField } from './Inputs'
import { useSync } from '../sync/SyncProvider'
import { lazyDate, t } from '../i18n'
import { clientName } from '../i18n/clientName'

const when = lazyDate({ day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function ago(ms: number): string {
  const days = Math.floor((Date.now() - ms) / 86_400_000)
  if (days <= 0) return t('dnes')
  if (days === 1) return t('včera')
  return t('pred {n} dňami', { n: days })
}

type Ready = { file: File; kind: 'backup' | 'csv' }

/** What to say about a failed read, in words a person can act on. */
function why(e: unknown): string {
  return e instanceof BackupError ? e.message : t('Súbor sa nepodarilo načítať. Skús to znova.')
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-surface p-4">
      <h3 className="mb-2 text-base font-semibold">{title}</h3>
      {children}
    </div>
  )
}

/** S13 part: back up to a file, restore from one, export a spreadsheet. */
export function BackupSection() {
  const status = useLiveQuery(() => getBackupStatus(), [])
  const clients = useLiveQuery(() => listClients(), [])

  // making a backup
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [exportError, setExportError] = useState<string | undefined>()
  const [working, setWorking] = useState(false)
  const [ready, setReady] = useState<Ready | null>(null)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)
  const [csvClient, setCsvClient] = useState('all')

  // restoring
  const picker = useRef<HTMLInputElement>(null)
  const [text, setText] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')
  const [needPass, setNeedPass] = useState(false)
  const [restorePass, setRestorePass] = useState('')
  const [parsed, setParsed] = useState<BackupFile | null>(null)
  const [mode, setMode] = useState<ImportMode>('merge')
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [restoreError, setRestoreError] = useState<string | undefined>()
  const [restoring, setRestoring] = useState(false)
  const [restored, setRestored] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)

  async function makeBackup() {
    setExportError(undefined)
    if (pass && pass.length < 6) return setExportError(t('Heslo má mať aspoň 6 znakov.'))
    if (pass !== pass2) return setExportError(t('Heslá sa nezhodujú.'))
    setWorking(true)
    try {
      const b = await buildBackup()
      const body = await serializeBackup(b, pass || undefined)
      const file = new File([body], backupFileName(b.exported_at, !!pass), { type: 'application/json' })
      setReady({ file, kind: 'backup' })
      setSaveMsg(null)
    } catch (e) {
      setExportError(e instanceof BackupError ? e.message : t('Zálohu sa nepodarilo pripraviť. Skús to znova.'))
    } finally {
      setWorking(false)
    }
  }

  async function makeCsv() {
    setWorking(true)
    setExportError(undefined)
    try {
      const body = await buildCsv(csvClient === 'all' ? null : csvClient)
      const d = new Date()
      const name = 'treningy-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.csv'
      setReady({ file: new File([body], name, { type: 'text/csv' }), kind: 'csv' })
      setSaveMsg(null)
    } catch {
      setExportError(t('Tabuľku sa nepodarilo pripraviť. Skús to znova.'))
    } finally {
      setWorking(false)
    }
  }

  async function finishSave(how: 'share' | 'download') {
    if (!ready) return
    try {
      if (how === 'share') {
        if ((await shareFile(ready.file)) === 'cancelled') return
      } else downloadFile(ready.file)
      if (ready.kind === 'backup') await markBackedUp()
      setSaveMsg(how === 'share' ? t('Hotovo, súbor je odovzdaný.') : t('Súbor sa stiahol do priečinka sťahovania.'))
    } catch {
      setSaveMsg(t('Uloženie sa nepodarilo. Skús druhú možnosť.'))
    }
  }

  async function onPick(file: File | undefined) {
    if (!file) return
    setRestoreError(undefined)
    setParsed(null)
    setPreview(null)
    setRestored(false)
    setRestorePass('')
    setMode('merge')
    setFileName(file.name)
    try {
      if (file.size > 100 * 1024 * 1024) throw new BackupError('corrupt', t('Súbor je príliš veľký na zálohu.'))
      const body = await file.text()
      setText(body)
      const enc = isEncrypted(body)
      setNeedPass(enc)
      if (!enc) await open(body)
    } catch (e) {
      setText(null)
      setRestoreError(why(e))
    }
    setSheetOpen(true)
  }

  async function open(body: string, passphrase?: string) {
    setRestoreError(undefined)
    try {
      const b = await parseBackup(body, passphrase)
      setParsed(b)
      setNeedPass(false)
      setPreview(await previewImport(b, 'merge'))
    } catch (e) {
      setRestoreError(why(e))
    }
  }

  async function chooseMode(m: ImportMode) {
    setMode(m)
    if (parsed) setPreview(await previewImport(parsed, m))
  }

  async function restore() {
    if (!parsed) return
    setRestoring(true)
    setRestoreError(undefined)
    try {
      await importBackup(parsed, mode)
      forgetKept()
      setRestored(true)
    } catch {
      setRestoreError(t('Obnova sa nepodarila a nič sa nezmenilo. Súbor môže byť poškodený.'))
    } finally {
      setRestoring(false)
    }
  }

  const closeRestore = () => {
    setSheetOpen(false)
    setText(null)
    setParsed(null)
    setPreview(null)
    setRestorePass('')
    setRestoreError(undefined)
  }

  // With an account the data is also on the server, so a missing file backup is no emergency
  const synced = useSync() != null
  const stale = !synced && status != null && (status.lastBackupAt == null || Date.now() - status.lastBackupAt > 14 * 86_400_000) && status.changedSince > 0

  return (
    <div className="flex flex-col gap-8">
      <div role={stale ? 'alert' : undefined} className={['rounded-lg p-3 text-sm', stale ? 'bg-warning-soft text-text' : 'bg-surface text-muted shadow-card'].join(' ')}>
        {status == null ? (
          t('Načítavam…')
        ) : status.lastBackupAt == null ? (
          synced ? (
            t('Údaje sa ukladajú aj na server, takže na novom telefóne stačí prihlásiť sa. Záloha do súboru je navyše, napríklad keby sa niečo zmazalo omylom.')
          ) : (
            <>
              <AlertTriangle className="mr-1 inline size-4 align-text-bottom" aria-hidden />{t('Zatiaľ si nezálohoval. Všetko je len v tomto telefóne: ak sa stratí alebo sa vymažú údaje prehliadača, história je preč.')}</>
          )
        ) : (
          <>
            {t('Posledná záloha: {when} ({ago}).', { when: when.format(status.lastBackupAt), ago: ago(status.lastBackupAt) })}{' '}
            {status.changedSince > 0
              ? t('{count} {workouts} odvtedy pribudlo alebo sa zmenilo.', { count: status.changedSince, workouts: plural(status.changedSince, 'tréning', 'tréningy', 'tréningov') })
              : t('Odvtedy sa nič nezmenilo.')}
          </>
        )}
      </div>

      <Card title={t('Uložiť zálohu')}>
        <p className="mb-3 text-sm text-muted">{t('Jeden súbor so všetkým: klienti, tréningy, rutiny, platby, vlastné cviky a nastavenia. Ulož ho mimo telefónu (Disk, e-mail, počítač).')}</p>
        <div className="flex flex-col gap-3">
          <Field label={t('Heslo (nepovinné)')} type="password" autoComplete="off" value={pass} onChange={(e) => setPass(e.target.value)} helper={t('So heslom je súbor zašifrovaný. Bez hesla sa ho nedá otvoriť, preto si ho zapamätaj.')} />
          {pass && <Field label={t('Heslo ešte raz')} type="password" autoComplete="off" value={pass2} onChange={(e) => setPass2(e.target.value)} />}
          {exportError && (
            <p role="alert" className="text-sm text-danger-text">
              {exportError}
            </p>
          )}
          <Button size="lg" loading={working} onClick={() => void makeBackup()}>
            <Download className="size-4" aria-hidden />{' '}{t('Pripraviť zálohu')}</Button>
        </div>
      </Card>

      <Card title={t('Obnoviť zo zálohy')}>
        <p className="mb-3 text-sm text-muted">{synced ? t('Po strate údajov alebo omyle. Na novom telefóne stačí prihlásiť sa. Pred zmenou uvidíš, čo sa stane.') : t('Pri novom telefóne alebo po strate údajov. Pred zmenou uvidíš, čo sa stane.')}</p>
        <input ref={picker} type="file" accept=".json,application/json" className="sr-only" aria-label={t('Vybrať súbor zálohy')} tabIndex={-1} onChange={(e) => { void onPick(e.target.files?.[0]); e.target.value = '' }} />
        <Button variant="secondary" size="lg" className="w-full" onClick={() => picker.current?.click()}>
          <Upload className="size-4" aria-hidden />{' '}{t('Vybrať súbor zálohy')}</Button>
      </Card>

      <Card title={t('Tabuľka (CSV)')}>
        <p className="mb-3 text-sm text-muted">{t('Každá odcvičená séria v jednom riadku, na otvorenie v Exceli alebo Tabuľkách. Váhy sú vždy v kilogramoch. Z tabuľky sa dáta nedajú obnoviť.')}</p>
        <div className="flex flex-col gap-3">
          <SelectField label={t('Koho tréningy')} value={csvClient} onChange={(e) => setCsvClient(e.target.value)} options={[{ value: 'all', label: t('Všetci') }, ...(clients ?? []).map((c) => ({ value: c.id, label: c.is_self ? clientName(c) + t(' (tvoj tréning)') : c.name }))]} />
          <Button variant="secondary" size="lg" loading={working} onClick={() => void makeCsv()}>
            <FileSpreadsheet className="size-4" aria-hidden />{' '}{t('Pripraviť tabuľku')}</Button>
        </div>
      </Card>

      <BottomSheet open={ready != null} onClose={() => setReady(null)} title={ready?.kind === 'csv' ? t('Tabuľka je pripravená') : t('Záloha je pripravená')}>
        {ready && (
          <div className="flex flex-col gap-3">
            <p className="break-all text-sm text-muted">
              {ready.file.name} · {fmtBytes(ready.file.size)}
              {ready.kind === 'backup' && ready.file.name.endsWith('.enc.json') && t(' · šifrovaná')}
            </p>
            {canShareFile(ready.file) && (
              <Button size="lg" onClick={() => void finishSave('share')}>{t('Uložiť alebo odoslať…')}</Button>
            )}
            <Button variant={canShareFile(ready.file) ? 'secondary' : 'primary'} size="lg" onClick={() => void finishSave('download')}>{t('Stiahnuť súbor')}</Button>
            {saveMsg && (
              <p role="status" className="text-sm">
                {saveMsg}
              </p>
            )}
            <Button variant="ghost" onClick={() => setReady(null)}>{t('Zavrieť')}</Button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={sheetOpen} onClose={closeRestore} title={restored ? t('Obnovené') : t('Obnoviť zo zálohy')}>
        <div className="flex flex-col gap-3">
          <p className="break-all text-sm text-muted">{fileName}</p>
          {restored ? (
            <>
              <p>{t('Hotovo. Údaje sú obnovené.')}</p>
              <Button size="lg" onClick={closeRestore}>{t('Zavrieť')}</Button>
            </>
          ) : (
            <>
              {needPass && text && (
                <form
                  noValidate
                  className="flex flex-col gap-3"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void open(text, restorePass)
                  }}
                >
                  <Field label={t('Heslo zálohy')} type="password" autoComplete="off" value={restorePass} onChange={(e) => setRestorePass(e.target.value)} />
                  <Button type="submit" size="lg">{t('Odomknúť')}</Button>
                </form>
              )}
              {restoreError && (
                <p role="alert" className="text-sm text-danger-text">
                  {restoreError}
                </p>
              )}
              {parsed && preview && (
                <>
                  <p className="text-sm text-muted">{t('Záloha z {p0}.', { p0: parsed.exported_at ? when.format(parsed.exported_at) : t('neznámeho dňa') })}</p>
                  <RadioList<ImportMode>
                    label={t('Ako obnoviť')}
                    value={mode}
                    onChange={(m) => void chooseMode(m)}
                    options={[
                      { value: 'merge', label: t('Pridať chýbajúce'), hint: t('Nič sa nezmaže. Pridá sa len to, čo v telefóne ešte nie je.') },
                      { value: 'replace', label: t('Nahradiť všetko'), hint: t('Telefón bude presne ako záloha. Terajšie údaje sa zmažú.') },
                    ]}
                  />
                  <table className="tnum w-full text-sm">
                    <caption className="sr-only">{t('Čo sa stane s údajmi')}</caption>
                    <thead>
                      <tr className="text-left text-muted">
                        <th scope="col" className="py-1 font-medium"></th>
                        <th scope="col" className="py-1 text-right font-medium">{t('V zálohe')}</th>
                        <th scope="col" className="py-1 text-right font-medium">{mode === 'merge' ? t('Pribudne') : t('V telefóne teraz')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.lines.map((l) => (
                        <tr key={l.label} className="border-t border-border">
                          <th scope="row" className="py-1 text-left font-normal">{l.label}</th>
                          <td className="py-1 text-right">{l.incoming}</td>
                          <td className="py-1 text-right">{mode === 'merge' ? l.added : l.local}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {mode === 'merge' && preview.skippedActive > 0 && <p className="text-sm text-muted">{t('Tréning, ktorý bol v zálohe rozpracovaný, sa neprenesie.')}</p>}
                  {mode === 'replace' && (
                    <p role="alert" className="rounded-md bg-danger-soft p-3 text-sm text-danger-text">
                      <AlertTriangle className="mr-1 inline size-4 align-text-bottom" aria-hidden />{t('Terajšie údaje v telefóne sa nenávratne zmažú a nahradia sa zálohou. Ak si nie si istý, najprv ulož novú zálohu.')}</p>
                  )}
                  <Button variant={mode === 'replace' ? 'danger' : 'primary'} size="lg" loading={restoring} onClick={() => void restore()}>
                    {mode === 'replace' ? t('Nahradiť všetky údaje') : t('Pridať do telefónu')}
                  </Button>
                </>
              )}
              <Button variant="ghost" onClick={closeRestore}>{t('Zrušiť')}</Button>
            </>
          )}
        </div>
      </BottomSheet>
    </div>
  )
}
