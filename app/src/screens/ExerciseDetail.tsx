import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, Lightbulb } from 'lucide-react'
import { useState } from 'react'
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
import { LineChart } from '../ui/Charts'
import { ExerciseSketch } from '../ui/ExerciseSketch'
import { MuscleIcon } from '../ui/MuscleIcon'
import { exerciseSketch } from '../ui/sketch/exercises'
import { Tabs, TabPanel } from '../ui/Tabs'

type Tab = 'summary' | 'history' | 'how'

const shortDate = lazyDate({ day: 'numeric', month: 'numeric' })

function Record({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-surface-2 p-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="tnum font-heading text-xl font-semibold">{value}</dd>
    </div>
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

  if (exercise === undefined || sessions === undefined) return <main className="pt-4" aria-busy />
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
          <h1 className="break-words text-[24px] font-bold leading-8">{name}</h1>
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
            <p className="rounded-md bg-surface-2 p-4 text-sm text-muted">{t('S týmto cvikom ešte nie je žiadny dokončený tréning.')}</p>
          ) : (
            <>
              <h2 className="meta slash mb-2">{t('Rekordy')}</h2>
              <dl className="mb-4 grid grid-cols-2 gap-2">
                {f.weight && rec.bestWeightKg != null && <Record label={t('Najvyššia váha')} value={fmtVolume(rec.bestWeightKg, unit)} />}
                {f.weight && rec.bestE1rmKg != null && <Record label={t('Odhad 1RM')} value={fmtVolume(rec.bestE1rmKg, unit)} />}
                {f.reps && rec.bestReps != null && <Record label={t('Najviac opakovaní')} value={String(rec.bestReps)} />}
                {f.duration && rec.bestDurationS != null && <Record label={t('Najdlhší čas')} value={fmtSetTime(rec.bestDurationS)} />}
                {f.weight && rec.bestVolumeKg != null && <Record label={t('Najväčší objem')} value={fmtVolume(rec.bestVolumeKg, unit)} />}
                <Record label={t('Tréningov')} value={String(sessions.length)} />
              </dl>
              <h2 className="meta slash mb-2">{t('Vývoj')}</h2>
              <div className="rounded-lg bg-surface p-4">
                <LineChart
                  points={chart}
                  format={(v) => (metric === 'weight' ? toDisplay(v, unit) : metric === 'duration' ? fmtSetTime(v) : String(v))}
                  formatDate={(ms) => shortDate.format(ms)}
                  label={t('Graf vývoja cviku {name}', { name })}
                />
              </div>
            </>
          )}
        </TabPanel>
      )}

      {tab === 'history' && (
        <TabPanel id="history">
          {sessions.length === 0 ? (
            <p className="rounded-md bg-surface-2 p-4 text-sm text-muted">{t('S týmto cvikom ešte nie je žiadny dokončený tréning.')}</p>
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
