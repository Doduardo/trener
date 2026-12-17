import { useLiveQuery } from 'dexie-react-hooks'
import { Check, EyeOff, Pencil, Plus, SearchX } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { listExercises } from '../data/core'
import { archiveExercise, createExercise, fieldsOf, listArchivedExercises, restoreExercise, updateExercise } from '../data/exercises'
import type { Exercise } from '../data/types'
import { MUSCLES } from '../data/seed'
import { baseName } from '../data/starterNames'
import { addExercises, replaceExercise } from '../data/workouts'
import { useActiveWorkout } from '../hooks'
import { plural } from '../lib/format'
import { Button } from '../ui/Button'
import { BottomSheet, EmptyState } from '../ui/Chrome'
import { ExerciseForm } from '../ui/ExerciseForm'
import { Field } from '../ui/Inputs'
import { t } from '../i18n'
import { MuscleIcon } from '../ui/MuscleIcon'
import { exName, muscleLabel, equipLabel } from '../i18n/exercises'

/**
 * The exercise library with search and filters. With `picking` on, exercises can be ticked and
 * confirmed; the workout and the routine editor both use it.
 */
export function ExerciseBrowser({
  picking,
  title,
  confirmLabel = t('Pridať'),
  single,
  onConfirm,
  onCancel,
}: {
  picking: boolean
  title: string
  confirmLabel?: string
  /** Only one exercise can be chosen (replacing an exercise). */
  single?: boolean
  onConfirm: (ids: string[]) => Promise<void>
  onCancel?: () => void
}) {
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<string | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState<{ mode: 'new'; name: string } | { mode: 'edit'; exercise: Exercise } | null>(null)
  const [hiddenOpen, setHiddenOpen] = useState(false)
  const list = useLiveQuery(() => listExercises({ query, muscle }), [query, muscle])
  const hidden = useLiveQuery(() => listArchivedExercises(), [])
  const [restoreError, setRestoreError] = useState('')

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : single ? [id] : [...cur, id]))

  async function add() {
    if (busy || selected.length === 0) return
    setBusy(true)
    try {
      await onConfirm(selected)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="pt-4">
      <header className="mb-3 flex items-center justify-between">
        <h1 className="text-[38px] font-bold leading-10">{title}</h1>
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="icon" aria-label={t('Vlastný')} title={t('Vlastný')} onClick={() => setForm({ mode: 'new', name: '' })}>
            <Plus className="size-5" aria-hidden />
          </Button>
          {onCancel && (
            <Button variant="ghost" onClick={onCancel}>{t('Zrušiť')}</Button>
          )}
        </div>
      </header>

      <Field
        label={t('Hľadať cvik')}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('Napríklad drep alebo tlak')}
        autoComplete="off"
      />

      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-2" role="group" aria-label={t('Svalová skupina')}>
        {MUSCLES.map((m) => {
          const on = muscle === m
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              onClick={() => setMuscle(on ? null : m)}
              className={[
                'min-h-11 shrink-0 rounded-sm border px-4 text-sm font-medium',
                on ? 'border-accent bg-accent text-on-accent' : 'border-border text-text',
              ].join(' ')}
            >
              {muscleLabel(m)}
            </button>
          )
        })}
      </div>

      <p className="my-2 text-sm text-muted" role="status">
        {list ? `${list.length} ${plural(list.length, 'cvik', 'cviky', 'cvikov')}` : ''}
      </p>

      {list && list.length === 0 ? (
        <EmptyState
          icon={<SearchX className="size-10" />}
          text={t('Žiadny cvik nezodpovedá hľadaniu. Skús kratší názov alebo zruš filter svalovej skupiny.')}
          action={
            <Button onClick={() => setForm({ mode: 'new', name: query.trim() })}>
              <Plus className="size-4" aria-hidden />{' '}{t('Vytvoriť vlastný cvik')}</Button>
          }
        />
      ) : (
        <ul className="flex flex-col gap-1">
          {list?.map((e) => {
            const on = selected.includes(e.id)
            const body = (
              <>
                <MuscleIcon muscle={e.muscle_primary} name={baseName(e)} />
                <span className="min-w-0 flex-1 text-left">
                  <span className="block break-words text-base font-semibold">{exName(e.name)}</span>
                  <span className="block text-sm text-muted">
                    {muscleLabel(e.muscle_primary)} · {equipLabel(e.equipment)}
                    {fieldsOf(e.type).duration && t(' · na čas')}
                    {e.is_custom && (e.share === 'theirs' ? t(' · zdieľaný') : t(' · vlastný'))}
                  </span>
                </span>
                {picking && (
                  <span
                    aria-hidden
                    className={[
                      'flex size-6 shrink-0 items-center justify-center rounded-sm border-2',
                      on ? 'border-accent bg-accent text-on-accent' : 'border-border-input',
                    ].join(' ')}
                  >
                    {on && <Check className="size-4" />}
                  </span>
                )}
              </>
            )
            return (
              <li key={e.id} className="flex items-center gap-1">
                {picking ? (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(e.id)}
                    className={['flex min-h-14 min-w-0 flex-1 items-center gap-3 border-b border-border px-1 py-2', on ? 'bg-accent-soft' : ''].join(' ')}
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex min-h-14 min-w-0 flex-1 items-center gap-3 border-b border-border px-1 py-2">{body}</div>
                )}
                <button
                  type="button"
                  aria-label={t('Upraviť cvik ') + exName(e.name)}
                  onClick={() => setForm({ mode: 'edit', exercise: e })}
                  className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted"
                >
                  <Pencil className="size-4" aria-hidden />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {hidden && hidden.length > 0 && (
        <Button variant="ghost" className="mt-3 w-full" onClick={() => { setRestoreError(''); setHiddenOpen(true) }}>
          <EyeOff className="size-4" aria-hidden />{' '}{t('Skryté cviky')} ({hidden.length})
        </Button>
      )}

      {picking && selected.length > 0 && (
        <div
          className="fixed inset-x-0 z-10 mx-auto max-w-[560px] px-4"
          style={{ bottom: 'calc(var(--tabbar-h) + var(--safe-bottom) + 8px + var(--rest-h, 0px))' }}
        >
          <Button size="lg" className="w-full !rounded-pill shadow-pop ![clip-path:none]" onClick={add} loading={busy}>
            {single ? confirmLabel : `${confirmLabel} (${selected.length})`}
          </Button>
        </div>
      )}
      <BottomSheet open={hiddenOpen} onClose={() => setHiddenOpen(false)} title={t('Skryté cviky')}>
        {restoreError && <p role="alert" className="mb-2 text-sm text-danger-text">{restoreError}</p>}
        {hidden && hidden.length === 0 && <p className="text-sm text-muted">{t('Žiadne skryté cviky.')}</p>}
        <ul className="flex flex-col gap-1">
          {hidden?.map((e) => (
            <li key={e.id} className="flex items-center gap-2 rounded-md bg-surface-2 px-3 py-2">
              <span className="min-w-0 flex-1 break-words">{exName(e.name)}</span>
              <Button
                variant="secondary"
                aria-label={t('Obnoviť cvik ') + exName(e.name)}
                onClick={async () => {
                  try {
                    setRestoreError('')
                    await restoreExercise(e.id)
                  } catch {
                    setRestoreError(t('Cvik s týmto názvom už existuje. Najprv premenuj ten druhý.'))
                  }
                }}
              >
                {t('Obnoviť')}
              </Button>
            </li>
          ))}
        </ul>
      </BottomSheet>
      <BottomSheet open={form != null} onClose={() => setForm(null)} title={form?.mode === 'edit' ? t('Upraviť cvik') : t('Vlastný cvik')}>
        {form?.mode === 'new' && (
          <ExerciseForm
            initial={{ name: form.name }}
            submitLabel={t('Vytvoriť cvik')}
            onSubmit={async (v) => {
              const id = await createExercise(v)
              if (picking) setSelected((cur) => (single ? [id] : [...cur, id]))
              setQuery('')
              setMuscle(null)
              setForm(null)
            }}
          />
        )}
        {form?.mode === 'edit' && (
          <ExerciseForm
            initial={{ name: form.exercise.name, muscle_primary: form.exercise.muscle_primary, equipment: form.exercise.equipment, type: form.exercise.type }}
            lockType
            submitLabel={t('Uložiť')}
            onSubmit={async (v) => {
              await updateExercise(form.exercise.id, v)
              setForm(null)
            }}
            onHide={async () => {
              await archiveExercise(form.exercise.id)
              setSelected((cur) => cur.filter((x) => x !== form.exercise.id))
              setForm(null)
            }}
          />
        )}
      </BottomSheet>
    </main>
  )
}

/** S05: search the exercise library, and add exercises to the workout in progress if there is one. */
export function ExercisePicker() {
  const navigate = useNavigate()
  const active = useActiveWorkout()
  // "?replace=<id>": choosing one exercise to take the place of an exercise of the running workout
  const params = useSearchParams()[0]
  const replaceId = params.get('replace')
  // "?past=<id>": choosing one exercise to add to a finished workout; its detail then asks for the first set
  const pastId = params.get('past')
  if (pastId) {
    return (
      <ExerciseBrowser
        picking
        single
        title={t('Pridať cvik')}
        confirmLabel={t('Pridať')}
        onCancel={() => navigate('/history/' + pastId, { replace: true })}
        onConfirm={async (ids) => navigate('/history/' + pastId + '?newex=' + ids[0], { replace: true })}
      />
    )
  }
  if (active != null && replaceId) {
    return (
      <ExerciseBrowser
        picking
        single
        title={t('Nahradiť cvik')}
        confirmLabel={t('Nahradiť')}
        onCancel={() => navigate('/workout', { replace: true })}
        onConfirm={async (ids) => {
          await replaceExercise(replaceId, ids[0]!)
          navigate('/workout', { replace: true })
        }}
      />
    )
  }
  return (
    <ExerciseBrowser
      picking={active != null}
      title={active != null ? t('Pridať cviky') : t('Cviky')}
      onCancel={active != null ? () => navigate('/workout', { replace: true }) : undefined}
      onConfirm={async (ids) => {
        if (!active) return
        await addExercises(active.workout.id, ids)
        navigate('/workout', { replace: true })
      }}
    />
  )
}
