import { ChevronLeft, ClipboardList, FolderPlus, MoreHorizontal, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listClients } from '../data/clients'
import { copyRoutineToClients, createFolder, deleteFolder, deleteRoutine, duplicateRoutine, renameFolder } from '../data/routines'
import type { RoutineSummary } from '../data/routines'
import type { RoutineFolder } from '../data/types'
import { useCurrentClient, useRoutines } from '../hooks'
import { plural } from '../lib/format'
import { Button } from '../ui/Button'
import { BottomSheet, EmptyState } from '../ui/Chrome'
import { ClientPicker } from '../ui/ClientPicker'
import { Field } from '../ui/Inputs'
import { useIsCoach } from '../lib/role'
import { t } from '../i18n'
import { exName } from '../i18n/exercises'

type Sheet =
  | { kind: 'routine'; id: string }
  | { kind: 'copy'; id: string }
  | { kind: 'deleteRoutine'; id: string }
  | { kind: 'newFolder' }
  | { kind: 'folder'; id: string }
  | { kind: 'renameFolder'; id: string }
  | { kind: 'deleteFolder'; id: string }
  | null

function preview(s: RoutineSummary): string {
  const shown = s.exerciseNames.slice(0, 3).map(exName).join(', ')
  const more = s.exerciseCount - Math.min(3, s.exerciseNames.length)
  return more > 0 ? t('{shown} a {more} ďalšie', { shown, more }) : shown
}

function RoutineCard({ item, onMenu }: { item: RoutineSummary; onMenu: () => void }) {
  return (
    <article className="rounded-lg bg-surface p-3 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <Link to={'/routines/' + item.routine.id} className="min-w-0 flex-1 py-1">
          <h3 className="break-words text-base font-semibold">{item.routine.name}</h3>
          <p className="text-sm text-muted">
            {item.exerciseCount} {plural(item.exerciseCount, 'cvik', 'cviky', 'cvikov')}
            {item.exerciseCount > 0 && ' · ' + preview(item)}
          </p>
        </Link>
        <button
          type="button"
          onClick={onMenu}
          aria-label={t('Možnosti rutiny ') + item.routine.name}
          className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted"
        >
          <MoreHorizontal className="size-5" aria-hidden />
        </button>
      </div>
    </article>
  )
}

function NameForm({ initial, label, submit, onSubmit }: { initial: string; label: string; submit: string; onSubmit: (name: string) => Promise<void> }) {
  const [name, setName] = useState(initial)
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) {
          setError(t('Zadaj názov.'))
          return
        }
        setBusy(true)
        try {
          await onSubmit(name)
        } catch {
          setBusy(false)
          setError(t('Nepodarilo sa uložiť. Skús to znova.'))
        }
      }}
    >
      <Field label={label} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} error={error} autoComplete="off" />
      <Button type="submit" size="lg" loading={busy}>
        {submit}
      </Button>
    </form>
  )
}

/** Pick clients and give each a copy of the routine. */
function CopyForm({ routineId, fromClient, onDone }: { routineId: string; fromClient: string; onDone: () => void }) {
  const clients = useLiveQuery(async () => (await listClients()).filter((c) => c.id !== fromClient), [fromClient])
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [done, setDone] = useState<string[] | null>(null)
  if (clients === undefined) return <p className="text-muted">{t('Načítavam…')}</p>
  if (done)
    return (
      <div className="flex flex-col gap-3">
        <p role="status">{t('Hotovo. Rutina je skopírovaná: {p0}. Každý má vlastnú kópiu, ktorú môžeš upraviť.', { p0: done.join(', ') })}</p>
        <Button size="lg" onClick={onDone}>{t('Zavrieť')}</Button>
      </div>
    )
  if (clients.length === 0) return <p className="text-muted">{t('Nemáš žiadneho ďalšieho klienta. Najprv ho pridaj v časti Klienti.')}</p>
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{t('Klient dostane vlastnú kópiu mimo priečinkov. Neskoršia úprava jednej kópie nezmení ostatné.')}</p>
      <fieldset>
        <legend className="sr-only">{t('Komu kopírovať')}</legend>
        {clients.map((c) => (
          <label key={c.id} className="flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-[var(--accent)]"
              checked={picked.includes(c.id)}
              onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))}
            />
            <span className="min-w-0 truncate">{c.is_self ? c.name + t(' (tvoj tréning)') : c.name}</span>
          </label>
        ))}
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
      <Button
        size="lg"
        disabled={picked.length === 0}
        loading={busy}
        onClick={async () => {
          setBusy(true)
          setError(undefined)
          try {
            await copyRoutineToClients(routineId, picked)
            setDone(clients.filter((c) => picked.includes(c.id)).map((c) => c.name))
          } catch {
            setError(t('Kopírovanie sa nepodarilo a nič sa nezmenilo. Skús to znova.'))
          } finally {
            setBusy(false)
          }
        }}
      >{t('Kopírovať ({length})', { length: picked.length })}</Button>
    </div>
  )
}

function Confirm({ text, action, onConfirm, onCancel }: { text: string; action: string; onConfirm: () => Promise<void>; onCancel: () => void }) {
  return (
    <>
      <p className="mb-4 text-muted">{text}</p>
      <div className="flex flex-col gap-2">
        <Button variant="danger" size="lg" onClick={() => void onConfirm()}>
          {action}
        </Button>
        <Button variant="secondary" size="lg" onClick={onCancel}>{t('Zrušiť')}</Button>
      </div>
    </>
  )
}

/** S02: the routines of the current client, in folders. */
export function Routines() {
  const coach = useIsCoach()
  const navigate = useNavigate()
  const client = useCurrentClient()
  const data = useRoutines(client?.id)
  const [sheet, setSheet] = useState<Sheet>(null)
  const close = () => setSheet(null)

  const find = (id: string) => data?.routines.find((r) => r.routine.id === id)
  const folderOf = (id: string): RoutineFolder | undefined => data?.folders.find((f) => f.id === id)
  const loose = data?.routines.filter((r) => r.routine.folder_id == null) ?? []

  const list = (items: RoutineSummary[]) => (
    <div className="flex flex-col gap-2">
      {items.map((it) => (
        <RoutineCard key={it.routine.id} item={it} onMenu={() => setSheet({ kind: 'routine', id: it.routine.id })} />
      ))}
    </div>
  )

  return (
    <main className="pt-4">
      <header className="mb-4 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <Link to="/training" className="inline-flex min-h-11 items-center gap-1 text-accent-text">
            <ChevronLeft className="size-4" aria-hidden />{' '}{t('Tréning')}</Link>
          <h1 className="text-xl font-bold">{t('Priečinky a správa rutín')}</h1>
        </div>
        <div className="flex gap-1">
          <Button variant="secondary" size="icon" aria-label={t('Nový priečinok')} onClick={() => setSheet({ kind: 'newFolder' })}>
            <FolderPlus className="size-5" aria-hidden />
          </Button>
          <Button size="icon" aria-label={t('Nová')} title={t('Nová')} onClick={() => navigate('/routines/new')}>
            <Plus className="size-5" aria-hidden />
          </Button>
        </div>
      </header>
      <div className="mb-4">
        <ClientPicker />
      </div>

      {data === undefined ? (
        <p className="text-muted">{t('Načítavam…')}</p>
      ) : data.routines.length === 0 && data.folders.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="size-10" />}
          text={t('Zatiaľ nemáš žiadnu rutinu. Rutina je hotový plán cvikov a sérií, ktorý spustíš jedným ťuknutím.')}
          action={<Button onClick={() => navigate('/routines/new')}>{t('Vytvoriť rutinu')}</Button>}
        />
      ) : (
        <div className="flex flex-col gap-6">
          {data.folders.map((f) => {
            const items = data.routines.filter((r) => r.routine.folder_id === f.id)
            return (
              <section key={f.id} aria-labelledby={'f-' + f.id}>
                <div className="mb-2 flex items-center justify-between">
                  <h2 id={'f-' + f.id} className="min-w-0 truncate text-sm font-semibold uppercase tracking-wide text-muted">
                    {f.name} ({items.length})
                  </h2>
                  <button
                    type="button"
                    aria-label={t('Možnosti priečinka ') + f.name}
                    onClick={() => setSheet({ kind: 'folder', id: f.id })}
                    className="flex size-11 items-center justify-center rounded-md text-muted"
                  >
                    <MoreHorizontal className="size-5" aria-hidden />
                  </button>
                </div>
                {items.length === 0 ? <p className="rounded-lg bg-surface p-3 text-sm text-muted shadow-card">{t('Priečinok je prázdny. Rutinu do neho presunieš v jej úprave.')}</p> : list(items)}
              </section>
            )
          })}
          {loose.length > 0 && (
            <section aria-label={data.folders.length > 0 ? t('Rutiny bez priečinka') : t('Rutiny')}>
              {data.folders.length > 0 && <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{t('Bez priečinka')}</h2>}
              {list(loose)}
            </section>
          )}
        </div>
      )}

      <BottomSheet open={sheet?.kind === 'routine'} onClose={close} title={sheet?.kind === 'routine' ? (find(sheet.id)?.routine.name ?? '') : ''}>
        {sheet?.kind === 'routine' && (
          <div className="flex flex-col gap-2">
            <Button variant="secondary" size="lg" onClick={() => navigate('/routines/' + sheet.id + '/edit')}>{t('Upraviť')}</Button>
            {coach && <Button variant="secondary" size="lg" onClick={() => setSheet({ kind: 'copy', id: sheet.id })}>{t('Kopírovať klientom…')}</Button>}
            <Button
              variant="secondary"
              size="lg"
              onClick={async () => {
                await duplicateRoutine(sheet.id)
                close()
              }}
            >{t('Duplikovať')}</Button>
            <Button variant="danger" size="lg" onClick={() => setSheet({ kind: 'deleteRoutine', id: sheet.id })}>{t('Zmazať')}</Button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'copy'} onClose={close} title={t('Kopírovať klientom')}>
        {sheet?.kind === 'copy' && client && <CopyForm routineId={sheet.id} fromClient={client.id} onDone={close} />}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'deleteRoutine'} onClose={close} title={t('Zmazať rutinu?')}>
        {sheet?.kind === 'deleteRoutine' && (
          <Confirm
            text={t('Rutina zmizne. Tréningy, ktoré si podľa nej už odcvičil, zostanú v histórii.')}
            action={t('Zmazať rutinu')}
            onCancel={close}
            onConfirm={async () => {
              await deleteRoutine(sheet.id)
              close()
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'newFolder'} onClose={close} title={t('Nový priečinok')}>
        {sheet?.kind === 'newFolder' && client && (
          <NameForm
            initial=""
            label={t('Názov priečinka')}
            submit={t('Vytvoriť priečinok')}
            onSubmit={async (name) => {
              await createFolder(client.id, name)
              close()
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'folder'} onClose={close} title={sheet?.kind === 'folder' ? (folderOf(sheet.id)?.name ?? '') : ''}>
        {sheet?.kind === 'folder' && (
          <div className="flex flex-col gap-2">
            <Button variant="secondary" size="lg" onClick={() => setSheet({ kind: 'renameFolder', id: sheet.id })}>{t('Premenovať')}</Button>
            <Button variant="danger" size="lg" onClick={() => setSheet({ kind: 'deleteFolder', id: sheet.id })}>{t('Zmazať priečinok')}</Button>
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'renameFolder'} onClose={close} title={t('Premenovať priečinok')}>
        {sheet?.kind === 'renameFolder' && (
          <NameForm
            initial={folderOf(sheet.id)?.name ?? ''}
            label={t('Názov priečinka')}
            submit={t('Uložiť')}
            onSubmit={async (name) => {
              await renameFolder(sheet.id, name)
              close()
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === 'deleteFolder'} onClose={close} title={t('Zmazať priečinok?')}>
        {sheet?.kind === 'deleteFolder' && (
          <Confirm
            text={t('Zmizne len priečinok. Rutiny v ňom zostanú a presunú sa medzi rutiny bez priečinka.')}
            action={t('Zmazať priečinok')}
            onCancel={close}
            onConfirm={async () => {
              await deleteFolder(sheet.id)
              close()
            }}
          />
        )}
      </BottomSheet>
    </main>
  )
}
