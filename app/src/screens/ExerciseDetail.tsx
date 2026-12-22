import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, Lightbulb } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getCurrentClient, toDisplay } from '../data/core'
import { db } from '../data/db'
import { exerciseSessions, recordsOf } from '../data/exerciseDetail'
import { exerciseGuide } from '../data/exerciseGuides'
import { exerciseImages } from '../data/exerciseImages'
import { fieldsOf } from '../data/exercises'
import { baseName } from '../data/starterNames'
import { useUnit } from '../hooks'
import { fmtDate, fmtSet, fmtSetTime, fmtVolume } from '../lib/format'
import { lazyDate, t } from '../i18n'
import { exName } from '../i18n/exercises'
import { EmptyState } from '../ui/Chrome'
import { CountUp } from '../ui/CountUp'
import { LineChart } from '../ui/Charts'
import { ExerciseSketch, SketchPose } from '../ui/ExerciseSketch'
import { MuscleIcon } from '../ui/MuscleIcon'
import { exerciseSketch } from '../ui/sketch/exercises'
import { Tabs, TabPanel } from '../ui/Tabs'

type Tab = 'summary' | 'history' | 'how'

const shortDate = lazyDate({ day: 'numeric', month: 'numeric' })

/** A record tile; its figure runs up from zero the first time the exercise is opened. */
function Record({ label, value, format, run }: { label: string; value: number; format: (v: number) => string; run: boolean }) {
  return (
    <div className="border-t border-border pt-2">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="figure text-[30px] leading-9">
        <CountUp to={value} format={format} run={run} />
      </dd>
    </div>
  )
}

/** Exercises already opened since the app started: their records and chart no longer move in. */
const seen = new Set<string>()

/** The shape of the screen while it loads, so nothing jumps when the content comes. */
function DetailSkeleton() {
  return (
    <main className="pt-2" role="status" aria-busy="true" aria-label={t('Načítavam cvik')}>
      <div className="size-11" />
      <div className="mb-4 flex items-center gap-3">
        <div className="size-14 animate-pulse rounded-md bg-surface-2" />
        <div className="flex flex-1 flex-col gap-2">
          <div className="h-6 w-3/5 animate-pulse rounded-sm bg-surface-2" />
          <div className="h-4 w-2/5 animate-pulse rounded-sm bg-surface-2" />
        </div>
      </div>
      <div className="mb-4 h-11 animate-pulse rounded-md bg-surface-2" />
      <div className="mb-4 grid grid-cols-2 gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[72px] animate-pulse rounded-md bg-surface-2" />
        ))}
      </div>
      <div className="h-40 animate-pulse rounded-lg bg-surface-2" />
    </main>
  )
}

/** One exercise: its pictures and muscle, the records and progress of a client, the sessions, and how to do it. */
export function ExerciseDetail() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const unit = useUnit()
  const [tab, setTab] = useState<Tab>('summary')
  const exercise = useLiveQuery(() => (id ? db.exercises.get(id) : undefined), [id])
  const clientId = useLiveQuery(async () => params.get('client') ?? (await getCurrentClient()).id, [params])
  const sessions = useLiveQuery(async () => (id && clientId ? exerciseSessions(clientId, id) : undefined), [id, clientId])
  const [firstView] = useState(() => !seen.has(id ?? ''))
  const loaded = sessions !== undefined
  useEffect(() => {
    if (loaded && id) seen.add(id)
  }, [loaded, id])

  if (exercise === undefined || sessions === undefined) return <DetailSkeleton />
  if (!exercise) {
    return (
      <main className="pt-4">
        <EmptyState icon={<ChevronLeft className="size-10" />} text={t('Tento cvik sa nenašiel.')} />
      </main>
    )
  }
  const f = fieldsOf(exercise.type)
  const pics = exerciseImages(baseName(exercise))
  const sketch = pics ? null : exerciseSketch(baseName(exercise))
  const guide = exerciseGuide(baseName(exercise))
  const rec = recordsOf(sessions)
  const name = exName(exercise.name)
  const kg = (v: number) => fmtVolume(v, unit)
  const whole = (v: number) => String(Math.round(v))
  // weight and time: the chart follows the weight, once a weight was ever written, otherwise the time
  const metric = f.duration && !(f.weight && sessions.some((s) => (s.point.topWeightKg ?? 0) > 0)) ? 'duration' : f.weight ? 'weight' : 'reps'
  const values = sessions.map((s) => (metric === 'duration' ? s.point.bestDurationS : metric === 'weight' ? s.point.topWeightKg : s.point.topReps))
  const chart = sessions.flatMap((s, i) => (values[i] != null ? [{ at: s.at, value: values[i] as number }] : []))

  return (
    <main className="pt-2">
      <button
        type="button"
        onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}
        aria-label={t('Späť')}
        title={t('Späť')}
        className="inline-flex size-11 items-center justify-center text-accent-text"
      >
        <ChevronLeft className="size-6" aria-hidden />
      </button>
      <header className="mb-4 flex items-center gap-3">
        <MuscleIcon muscle={exercise.muscle_primary} name={baseName(exercise)} className="size-14" />
        <div className="min-w-0">
          <h1 className="break-words !font-sans text-[22px] font-semibold !tracking-normal leading-7">{name}</h1>
          <p className="text-sm text-muted">{exercise.muscle_primary} · {exercise.equipment}</p>
        </div>
      </header>

      <Tabs<Tab>
        label={t('Detail cviku')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'summary', label: t('Súhrn') },
          { value: 'history', label: t('História') },
          { value: 'how', label: t('Postup') },
        ]}
      />

      {tab === 'summary' && (
        <TabPanel id="summary">
          {pics && (
            <div className="mb-4 grid grid-cols-2 gap-2">
              {pics.map((src) => (
                <img key={src} src={src} alt="" className="w-full rounded-md bg-white" />
              ))}
            </div>
          )}
          {sketch && (
            <div className="mb-4 rounded-md bg-surface-2 p-2">
              <ExerciseSketch sketch={sketch} animate className="block h-64 w-full" label={t('Animácia cviku {name}', { name })} />
            </div>
          )}
          {sessions.length === 0 ? (
            <EmptyState icon={<SketchPose pose="stand" />} text={t('S týmto cvikom ešte nie je žiadny dokončený tréning. Rekordy a graf sa ukážu po prvom.')} />
          ) : (
            <>
              <h2 className="meta slash mb-2">{t('Rekordy')}</h2>
              <dl className="mb-4 grid grid-cols-2 gap-2">
                {f.weight && rec.bestWeightKg != null && <Record label={t('Najvyššia váha')} value={rec.bestWeightKg} format={kg} run={firstView} />}
                {f.weight && rec.bestE1rmKg != null && <Record label={t('Odhad 1RM')} value={rec.bestE1rmKg} format={kg} run={firstView} />}
                {f.reps && rec.bestReps != null && <Record label={t('Najviac opakovaní')} value={rec.bestReps} format={whole} run={firstView} />}
                {f.duration && rec.bestDurationS != null && <Record label={t('Najdlhší čas')} value={rec.bestDurationS} format={(v) => fmtSetTime(Math.round(v))} run={firstView} />}
                {f.weight && rec.bestVolumeKg != null && <Record label={t('Najväčší objem')} value={rec.bestVolumeKg} format={kg} run={firstView} />}
                <Record label={t('Tréningov')} value={sessions.length} format={whole} run={firstView} />
              </dl>
              <h2 className="meta slash mb-2">{t('Vývoj')}</h2>
              <div className="rounded-lg bg-surface p-4">
                <LineChart
                  points={chart}
                  format={(v) => (metric === 'weight' ? toDisplay(v, unit) : metric === 'duration' ? fmtSetTime(v) : String(v))}
                  formatDate={(ms) => shortDate.format(ms)}
                  label={t('Graf vývoja cviku {name}', { name })}
                  animate={firstView}
                  unit={metric === 'weight' ? unit : undefined}
                />
              </div>
            </>
          )}
        </TabPanel>
      )}

      {tab === 'history' && (
        <TabPanel id="history">
          {sessions.length === 0 ? (
            <EmptyState icon={<SketchPose pose="crouch" />} text={t('S týmto cvikom ešte nie je žiadny dokončený tréning.')} />
          ) : (
            <ol className="flex flex-col gap-3">
              {[...sessions].reverse().map((s) => (
                <li key={s.workoutId} className="rounded-lg bg-surface px-4 py-3">
                  <p className="font-semibold">{fmtDate(s.at)}</p>
                  {s.title && <p className="text-sm text-muted">{s.title}</p>}
                  <ol className="tnum mt-2 flex flex-col gap-1 text-sm" aria-label={t('Série')}>
                    {s.sets.map((set, i) => (
                      <li key={set.id} className="flex justify-between gap-2">
                        <span className="text-muted">{i + 1}</span>
                        <span className="font-semibold">{fmtSet(set, unit, f)}</span>
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ol>
          )}
        </TabPanel>
      )}

      {tab === 'how' && (
        <TabPanel id="how">
          {guide ? (
            <>
              {pics && (
                <div className="mb-4 grid grid-cols-2 gap-2">
                  {pics.map((src) => (
                    <img key={src} src={src} alt="" className="w-full rounded-md bg-white" />
                  ))}
                </div>
              )}
              <ol className="flex list-decimal flex-col gap-3 pl-5">
                {guide.steps.map((step) => (
                  <li key={step} className="pl-1">{step}</li>
                ))}
              </ol>
              {guide.tip && (
                <p className="mt-4 flex gap-2 rounded-md bg-accent-soft p-3 text-sm text-accent-text">
                  <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span><strong>{t('Tip')}:</strong> {guide.tip}</span>
                </p>
              )}
            </>
          ) : (
            <p className="rounded-md bg-surface-2 p-4 text-sm text-muted">{t('K tomuto cviku zatiaľ nie je návod.')}</p>
          )}
        </TabPanel>
      )}
    </main>
  )
}
