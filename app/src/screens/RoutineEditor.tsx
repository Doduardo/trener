import { ArrowDown, ArrowUp, ChevronLeft, Plus, Trash2 } from 'lucide-react'
import { baseName } from '../data/starterNames'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { fromDisplay, toDisplay } from '../data/core'
import { fieldsOf } from '../data/exercises'
import { getRoutine, loadExercises, RoutineError, saveRoutine } from '../data/routines'
import type { RoutineDraft } from '../data/routines'
import type { Exercise, SetType } from '../data/types'
import { useCurrentClient, useRoutines, useUnit } from '../hooks'
import { fmtSetTime, parseRest, parseSetTime } from '../lib/format'
import { Button } from '../ui/Button'
import { BottomSheet } from '../ui/Chrome'
import { Field, sanitize, SelectField, TextArea } from '../ui/Inputs'
import { SET_TYPES } from '../ui/Workout'
import { ExerciseBrowser } from './ExercisePicker'
import { t } from '../i18n'
import { exName } from '../i18n/exercises'
import { MuscleIcon } from '../ui/MuscleIcon'

interface ESet {
  key: string
  type: SetType
  weight: string
  min: string
  max: string
  time: string
}
interface EEx {
  key: string
  exercise: Exercise
  rest: string
  notes: string
  sets: ESet[]
}

const letter: Record<SetType, string> = { normal: '', warm_up: 'Z', drop: 'K', failure: 'X' }
const typeName: Record<SetType, string> = { normal: 'pracovná', warm_up: 'zahrievacia', drop: 'klesajúca', failure: 'do zlyhania' }
let counter = 0
const key = () => 'k' + ++counter

const blank = (type: SetType = 'normal'): ESet => ({ key: key(), type, weight: '', min: '', max: '', time: '' })

function cell(className = '') {
  return ['tnum h-11 w-full min-w-0 rounded-sm bg-surface-2 text-center text-base font-semibold placeholder:font-normal placeholder:text-muted', className].join(' ')
}

/** S03: build or change a routine: exercises, sets with goals, rest times. */
export function RoutineEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const client = useCurrentClient()
  const unit = useUnit()
  // A routine stays with the client it belongs to, whichever client is open now
  const [owner, setOwner] = useState<string | undefined>()
  const ownerId = owner ?? client?.id
  const folders = useRoutines(ownerId)?.folders ?? []

  const [loaded, setLoaded] = useState(id == null)
  const [missing, setMissing] = useState(false)
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [folderId, setFolderId] = useState('')
  const [items, setItems] = useState<EEx[]>([])
  const [picking, setPicking] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; list?: string }>({})
  const unitRef = useRef(unit)
  unitRef.current = unit

  // Load an existing routine once
  useEffect(() => {
    if (!id) return
    let cancelled = false
    void (async () => {
      const r = await getRoutine(id)
      if (cancelled) return
      if (!r) return setMissing(true)
      const exs = await loadExercises(r.exercises.map((e) => e.exercise_id))
      const byId = new Map(exs.map((e) => [e.id, e]))
      setOwner(r.client_id)
      setName(r.name)
      setNotes(r.notes)
      setFolderId(r.folder_id ?? '')
      setItems(
        r.exercises.flatMap((e) => {
          const exercise = byId.get(e.exercise_id)
          if (!exercise) return []
          return [
            {
              key: key(),
              exercise,
              rest: e.rest_seconds == null ? '' : fmtSetTime(e.rest_seconds),
              notes: e.notes,
              sets: e.sets.map((s) => ({
                key: key(),
                type: s.set_type,
                weight: toDisplay(s.target_weight_kg, unitRef.current),
                min: s.target_reps_min == null ? '' : String(s.target_reps_min),
                max: s.target_reps_max == null || s.target_reps_max === s.target_reps_min ? '' : String(s.target_reps_max),
                time: s.target_duration_s == null ? '' : fmtSetTime(s.target_duration_s),
              })),
            },
          ]
        }),
      )
      setLoaded(true)
    })()
    return () => {
      cancelled = true
    }
  }, [id])

  const touch = () => setDirty(true)
  const patchEx = (k: string, p: Partial<EEx>) => {
    setItems((xs) => xs.map((x) => (x.key === k ? { ...x, ...p } : x)))
    touch()
  }
  const patchSet = (k: string, sk: string, p: Partial<ESet>) => {
    setItems((xs) => xs.map((x) => (x.key === k ? { ...x, sets: x.sets.map((s) => (s.key === sk ? { ...s, ...p } : s)) } : x)))
    touch()
  }
  const move = (i: number, d: -1 | 1) => {
    setItems((xs) => {
      const j = i + d
      if (j < 0 || j >= xs.length) return xs
      const c = [...xs]
      ;[c[i], c[j]] = [c[j], c[i]]
      return c
    })
    touch()
  }

  async function addExercises(ids: string[]) {
    const exs = await loadExercises(ids)
    setItems((xs) => [
      ...xs,
      ...exs.map((exercise) => ({ key: key(), exercise, rest: '', notes: '', sets: [blank(), blank(), blank()] })),
    ])
    setErrors((e) => ({ ...e, list: undefined }))
    touch()
    setPicking(false)
  }

  async function save() {
    if (!client || busy) return
    const next: typeof errors = {}
    if (!name.trim()) next.name = t('Zadaj názov rutiny.')
    if (items.length === 0) next.list = t('Pridaj aspoň jeden cvik.')
    let sets: RoutineDraft['exercises'] = []
    if (!next.list) {
      for (const x of items) {
        const f = fieldsOf(x.exercise.type)
        const restText = x.rest.trim()
        const rest = restText ? parseRest(restText) : null
        if (restText && rest == null) {
          next.list = exName(x.exercise.name) + t(': oddych zadaj od 10 s do 10 min, napríklad 90 alebo 1:30.')
          break
        }
        const out = []
        for (let n = 0; n < x.sets.length; n++) {
          const s = x.sets[n]
          const where = exName(x.exercise.name) + t(', séria ') + (n + 1) + ': '
          const w = f.weight && s.weight.trim() ? fromDisplay(s.weight, unit) : null
          if (f.weight && s.weight.trim() && w == null) {
            next.list = where + t('váha nie je číslo.')
            break
          }
          const min = f.reps && s.min ? Number(s.min) : null
          const max = f.reps && s.max ? Number(s.max) : min
          if (min != null && max != null && max < min) {
            next.list = where + t('horná hranica opakovaní je nižšia ako dolná.')
            break
          }
          const dur = f.duration && s.time.trim() ? parseSetTime(s.time) : null
          if (f.duration && s.time.trim() && dur == null) {
            next.list = where + t('čas zadaj ako 90 alebo 1:30.')
            break
          }
          out.push({ set_type: s.type, target_weight_kg: w, target_reps_min: min, target_reps_max: max, target_duration_s: dur })
        }
        if (next.list) break
        sets.push({ exercise_id: x.exercise.id, rest_seconds: rest, notes: x.notes, sets: out })
      }
    }
    setErrors(next)
    if (next.name || next.list) return
    setBusy(true)
    try {
      await saveRoutine({ id, client_id: ownerId ?? client.id, folder_id: folderId || null, name, notes, exercises: sets })
      navigate('/training', { replace: true })
    } catch (e) {
      setBusy(false)
      setErrors({ list: e instanceof RoutineError ? t('Rutinu sa nepodarilo uložiť: skontroluj zadané hodnoty.') : t('Rutinu sa nepodarilo uložiť. Skús to znova.') })
    }
  }

  const back = () => (dirty ? setConfirmLeave(true) : navigate('/training'))

  if (picking)
    return (
      <ExerciseBrowser picking title={t('Pridať do rutiny')} confirmLabel={t('Pridať')} onConfirm={addExercises} onCancel={() => setPicking(false)} />
    )
  if (missing)
    return (
      <main className="pt-4">
        <p className="mb-4">{t('Táto rutina neexistuje, možno bola zmazaná.')}</p>
        <Button onClick={() => navigate('/training', { replace: true })}>{t('Späť na rutiny')}</Button>
      </main>
    )
  if (!loaded) return <p className="pt-4 text-muted">{t('Načítavam…')}</p>

  return (
    <main className="pt-4">
      <header className="sticky top-[var(--safe-top)] z-10 -mx-4 mb-4 flex items-center glass-top gap-1 px-4 py-2">
        <Button variant="ghost" size="icon" aria-label={t('Späť')} onClick={back}>
          <ChevronLeft className="size-6" aria-hidden />
        </Button>
        <h1 className="min-w-0 flex-1 truncate text-xl font-bold">{id ? t('Upraviť rutinu') : t('Nová rutina')}</h1>
        <Button onClick={() => void save()} loading={busy}>{t('Uložiť')}</Button>
      </header>

      <div className="flex flex-col gap-3">
        <Field
          label={t('Názov rutiny')}
          value={name}
          maxLength={60}
          autoComplete="off"
          error={errors.name}
          onChange={(e) => {
            setName(e.target.value)
            touch()
          }}
        />
        {folders.length > 0 && (
          <SelectField
            label={t('Priečinok')}
            value={folderId}
            onChange={(e) => {
              setFolderId(e.target.value)
              touch()
            }}
            options={[{ value: '', label: t('Bez priečinka') }, ...folders.map((f) => ({ value: f.id, label: f.name }))]}
          />
        )}
        <TextArea
          label={t('Poznámka')}
          value={notes}
          maxLength={500}
          onChange={(e) => {
            setNotes(e.target.value)
            touch()
          }}
        />
      </div>

      <section aria-label={t('Cviky v rutine')} className="mt-6 flex flex-col gap-3">
        {items.map((x, i) => {
          const f = fieldsOf(x.exercise.type)
          return (
            <article key={x.key} className="rounded-lg bg-surface px-4 py-3">
              <div className="mb-2 flex flex-wrap items-start justify-end">
                {/* a long name takes the whole line and the buttons go under it */}
                <div className="flex min-w-0 flex-auto items-start gap-2">
                  <MuscleIcon muscle={x.exercise.muscle_primary} name={baseName(x.exercise)} className="size-10" />
                  <h3 className="min-w-0 flex-auto py-2 text-base font-semibold [overflow-wrap:anywhere]">{exName(x.exercise.name)}</h3>
                </div>
                <div className="flex shrink-0">
                <button type="button" aria-label={t('Posunúť nahor: ') + exName(x.exercise.name)} disabled={i === 0} onClick={() => move(i, -1)} className="flex size-11 items-center justify-center rounded-md text-muted disabled:opacity-30">
                  <ArrowUp className="size-5" aria-hidden />
                </button>
                <button type="button" aria-label={t('Posunúť nadol: ') + exName(x.exercise.name)} disabled={i === items.length - 1} onClick={() => move(i, 1)} className="flex size-11 items-center justify-center rounded-md text-muted disabled:opacity-30">
                  <ArrowDown className="size-5" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={t('Odstrániť cvik ') + exName(x.exercise.name)}
                  onClick={() => {
                    setItems((xs) => xs.filter((y) => y.key !== x.key))
                    touch()
                  }}
                  className="flex size-11 items-center justify-center rounded-md text-danger-text"
                >
                  <Trash2 className="size-5" aria-hidden />
                </button>
                </div>
              </div>

              <div className="mb-1 grid items-center gap-2 px-0.5 text-xs font-medium text-muted" style={{ gridTemplateColumns: gridOf(f) }}>
                <span className="text-center">#</span>
                {f.weight && <span className="text-center">{unit}</span>}
                {f.reps && <span className="col-span-1 text-center">{t('Opak. od – do')}</span>}
                {f.duration && <span className="text-center">{t('Čas')}</span>}
                <span />
              </div>
              <ul className="flex flex-col gap-1.5">
                {x.sets.map((s, n) => {
                  const worked = x.sets.slice(0, n).filter((y) => y.type !== 'warm_up').length + 1
                  const label = s.type === 'warm_up' ? t('Z') : String(worked)
                  const shown = s.type === 'normal' ? label : t(letter[s.type])
                  return (
                    <li key={s.key} className="grid items-center gap-2" style={{ gridTemplateColumns: gridOf(f) }}>
                      <button
                        type="button"
                        aria-label={t('Séria {n}, typ: {type}. Ťuknutím zmeníš typ.', { n: n + 1, type: t(typeName[s.type]) })}
                        onClick={() => patchSet(x.key, s.key, { type: SET_TYPES[(SET_TYPES.indexOf(s.type) + 1) % SET_TYPES.length] })}
                        className={['tnum h-11 rounded-sm text-base font-semibold', s.type === 'normal' ? 'bg-surface-2' : 'bg-accent-soft text-accent-text'].join(' ')}
                      >
                        {shown}
                      </button>
                      {f.weight && (
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={t('Váha, séria ') + (n + 1) + ', ' + unit}
                          placeholder="—"
                          value={s.weight}
                          onChange={(e) => patchSet(x.key, s.key, { weight: sanitize(e.target.value, 'decimal') })}
                          className={cell()}
                        />
                      )}
                      {f.reps && (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={t('Opakovania od, séria ') + (n + 1)}
                            placeholder="—"
                            value={s.min}
                            onChange={(e) => patchSet(x.key, s.key, { min: sanitize(e.target.value, 'numeric').slice(0, 3) })}
                            className={cell()}
                          />
                          <span aria-hidden className="text-muted">–</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={t('Opakovania do, séria ') + (n + 1) + t(', nepovinné')}
                            placeholder="—"
                            value={s.max}
                            onChange={(e) => patchSet(x.key, s.key, { max: sanitize(e.target.value, 'numeric').slice(0, 3) })}
                            className={cell()}
                          />
                        </div>
                      )}
                      {f.duration && (
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={t('Čas, séria ') + (n + 1)}
                          placeholder="1:00"
                          value={s.time}
                          onChange={(e) => patchSet(x.key, s.key, { time: sanitize(e.target.value, 'time') })}
                          className={cell()}
                        />
                      )}
                      <button
                        type="button"
                        aria-label={t('Odstrániť sériu ') + (n + 1)}
                        disabled={x.sets.length <= 1}
                        onClick={() => patchEx(x.key, { sets: x.sets.filter((y) => y.key !== s.key) })}
                        className="flex size-11 items-center justify-center rounded-md text-muted disabled:opacity-30"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </li>
                  )
                })}
              </ul>
              <Button
                variant="secondary"
                className="mt-2 w-full"
                onClick={() => {
                  const last = x.sets[x.sets.length - 1]
                  patchEx(x.key, { sets: [...x.sets, { ...last, key: key(), type: last.type === 'warm_up' ? 'normal' : last.type }] })
                }}
              >
                <Plus className="size-4" aria-hidden />{' '}{t('Pridať sériu')}</Button>
              <div className="mt-3 grid grid-cols-[120px_minmax(0,1fr)] gap-2">
                <Field
                  label={t('Oddych')}
                  placeholder="1:30"
                  inputMode="numeric"
                  value={x.rest}
                  onChange={(e) => patchEx(x.key, { rest: sanitize(e.target.value, 'time') })}
                />
                <Field label={t('Poznámka k cviku')} value={x.notes} maxLength={200} autoComplete="off" onChange={(e) => patchEx(x.key, { notes: e.target.value })} />
              </div>
            </article>
          )
        })}
        {errors.list && (
          <p role="alert" className="text-sm text-danger-text">
            {errors.list}
          </p>
        )}
        <Button variant="secondary" size="lg" onClick={() => setPicking(true)}>
          <Plus className="size-4" aria-hidden />{' '}{t('Pridať cvik')}</Button>
        <p className="text-sm text-muted">{t('Ťuknutím na číslo série zmeníš jej typ: Z zahrievacia, K klesajúca, X do zlyhania. Opakovania môžeš zadať ako rozsah (napr. 6 – 8); pri odškrtnutí prázdnej série sa použije dolná hranica. Prázdny oddych znamená predvolený z profilu.')}</p>
      </section>

      <BottomSheet open={confirmLeave} onClose={() => setConfirmLeave(false)} title={t('Zahodiť zmeny?')}>
        <p className="mb-4 text-muted">{t('Rutina nie je uložená. Ak odídeš, zmeny sa stratia.')}</p>
        <div className="flex flex-col gap-2">
          <Button variant="danger" size="lg" onClick={() => navigate('/training')}>{t('Zahodiť zmeny')}</Button>
          <Button variant="secondary" size="lg" onClick={() => setConfirmLeave(false)}>{t('Pokračovať v úprave')}</Button>
        </div>
      </BottomSheet>
    </main>
  )
}

function gridOf(f: { weight: boolean; reps: boolean; duration: boolean }): string {
  const cols = ['44px']
  if (f.weight) cols.push('minmax(0,1fr)')
  if (f.reps) cols.push('minmax(0,1.6fr)')
  if (f.duration) cols.push('minmax(0,1fr)')
  cols.push('44px')
  return cols.join(' ')
}
