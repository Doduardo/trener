import { useLiveQuery } from 'dexie-react-hooks'
import { baseName } from '../data/starterNames'
import { ChevronLeft, Pencil, Play } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { listClients } from '../data/clients'
import type { Unit } from '../data/core'
import { toDisplay } from '../data/core'
import { getRoutine, loadExercises } from '../data/routines'
import type { RoutineSetDraft } from '../data/routines'
import type { SetType } from '../data/types'
import { useStartFor, useUnit } from '../hooks'
import { fmtSetTime, plural } from '../lib/format'
import { ExerciseNote } from '../ui/ExerciseNote'
import { Button } from '../ui/Button'
import { MuscleMap } from '../ui/BodyMap'
import { AsideBlock, Page } from '../ui/Page'
import { t } from '../i18n'
import { exName } from '../i18n/exercises'
import { MuscleIcon } from '../ui/MuscleIcon'
import { SculpturePanel } from '../ui/Sculpture'
import { isLongName, workoutTheme } from '../lib/sculpture'

const TYPE_NAME: Record<SetType, string> = { normal: '', warm_up: 'zahrievacia', drop: 'klesajúca', failure: 'do zlyhania' }

/** One planned set as text: "60 kg × 8–10", "12" or "1:30". */
function goal(s: RoutineSetDraft, unit: Unit): string {
  if (s.target_duration_s != null) return fmtSetTime(s.target_duration_s)
  const reps =
    s.target_reps_min == null
      ? ''
      : s.target_reps_max != null && s.target_reps_max !== s.target_reps_min
        ? s.target_reps_min + '–' + s.target_reps_max
        : String(s.target_reps_min)
  const weight = s.target_weight_kg != null ? toDisplay(s.target_weight_kg, unit) + ' ' + unit : ''
  if (weight && reps) return weight + ' × ' + reps
  return weight || reps || '–'
}

/** A routine to look through before training: its exercises and sets, then "Spustiť" or "Upraviť". */
export function RoutineView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const unit = useUnit()
  const starter = useStartFor()
  const data = useLiveQuery(async () => {
    if (!id) return null
    const r = await getRoutine(id)
    if (!r) return null
    const exercises = await loadExercises(r.exercises.map((e) => e.exercise_id))
    const client = (await listClients(true)).find((c) => c.id === r.client_id)
    return { routine: r, names: new Map(exercises.map((e) => [e.id, exName(e.name)])), muscles: new Map(exercises.map((e) => [e.id, e.muscle_primary])), rawNames: new Map(exercises.map((e) => [e.id, baseName(e)])), client }
  }, [id])

  const back = (
    <button
      type="button"
      onClick={() => (location.key !== 'default' ? navigate(-1) : navigate('/'))}
      aria-label={t('Späť')}
      title={t('Späť')}
      className="inline-flex size-11 items-center justify-center text-accent-text"
    >
      <ChevronLeft className="size-6" aria-hidden />
    </button>
  )

  if (data === undefined) return <main className="pt-2">{back}</main>
  if (data === null)
    return (
      <main className="pt-2">
        {back}
        <h1 className="mb-2 page-title">{t('Rutina sa nenašla')}</h1>
        <p className="text-muted">{t('Možno bola zmazaná.')}</p>
      </main>
    )

  const { routine, names, muscles, rawNames, client } = data
  const sets = routine.exercises.reduce((n, e) => n + e.sets.length, 0)
  // working sets per muscle, for the panel beside
  const load: Record<string, number> = {}
  for (const e of routine.exercises) {
    const m = muscles.get(e.exercise_id)
    if (m) load[m] = (load[m] ?? 0) + e.sets.filter((x) => x.set_type !== 'warm_up').length
  }
  const long = isLongName(routine.name)
  return (
    <Page
      className="pt-2"
      aside={
        <AsideBlock title={t('Zaťažené svaly')}>
          <MuscleMap muscles={load} empty={t('Rutina zatiaľ nemá cviky.')} top={8} stacked />
        </AsideBlock>
      }
    >
      {back}
      <SculpturePanel veil={long} theme={workoutTheme(routine.name, routine.exercises.map((e) => muscles.get(e.exercise_id) ?? ''))} className={['flex min-h-[184px] flex-col justify-end p-4', long ? 'pr-[24%]' : 'pr-[42%]'].join(' ')}>
      <h1 className={['page-title [overflow-wrap:anywhere]', long ? '!text-lg !leading-6' : ''].join(' ')}>{routine.name}</h1>
      <p className="mt-1 text-sm text-muted">
        {client && !client.is_self ? client.name + ' · ' : ''}
        {routine.exercises.length} {plural(routine.exercises.length, 'cvik', 'cviky', 'cvikov')} · {sets} {plural(sets, 'séria', 'série', 'sérií')}
      </p>
      </SculpturePanel>
      {routine.notes && <p className="mt-3 whitespace-pre-wrap rounded-lg bg-surface px-4 py-3 text-sm">{routine.notes}</p>}

      {starter.error && (
        <p role="alert" className="mt-3 rounded-md bg-danger-soft p-3 text-sm text-danger-text" onClick={starter.clearError}>
          {starter.error}
        </p>
      )}
      <div className="mt-4 grid grid-cols-[1fr_auto] gap-3 lg:max-w-[420px]">
        <Button size="lg" disabled={starter.busy} onClick={() => void starter.routine(routine.client_id, routine.id!)}>
          <Play className="size-5" aria-hidden />{' '}{t('Spustiť tréning')}</Button>
        <Link
          to={'/routines/' + routine.id + '/edit'}
          aria-label={t('Upraviť')}
          title={t('Upraviť')}
          className="flex size-[52px] items-center justify-center rounded-md border border-border-input hover:bg-surface"
        >
          <Pencil className="size-5" aria-hidden />
        </Link>
      </div>

      <ol className="mt-6 grid grid-cols-1 lg:grid-cols-2 lg:gap-x-10" aria-label={t('Cviky v rutine')}>
        {routine.exercises.map((e, i) => (
          <li key={i} className="border-t border-border py-4 first:border-t-0 lg:[&:nth-child(2)]:border-t-0">
            <div className="flex items-center gap-3">
              <MuscleIcon muscle={muscles.get(e.exercise_id) ?? ''} name={rawNames.get(e.exercise_id)} className="size-10" />
              <h2 className="min-w-0 break-words text-lg font-semibold leading-6">{names.get(e.exercise_id) ?? t('Cvik')}</h2>
            </div>
            {e.notes && <ExerciseNote text={e.notes} className="mt-2" />}
            <ol className="mt-2 flex flex-col gap-1" aria-label={t('Série')}>
              {e.sets.map((s, j) => (
                <li key={j} className="tnum flex items-baseline gap-3 text-base">
                  <span className="w-6 shrink-0 text-muted">{j + 1}</span>
                  <span className="font-medium">{goal(s, unit)}</span>
                  {TYPE_NAME[s.set_type] && <span className="text-sm text-muted">{t(TYPE_NAME[s.set_type])}</span>}
                </li>
              ))}
            </ol>
            {e.rest_seconds != null && <p className="mt-2 text-sm text-muted">{t('Oddych {fmtSetTime}', { fmtSetTime: fmtSetTime(e.rest_seconds) })}</p>}
          </li>
        ))}
      </ol>
    </Page>
  )
}
