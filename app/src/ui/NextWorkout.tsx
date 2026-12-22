import { useLiveQuery } from 'dexie-react-hooks'
import { Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { TodayItem } from '../data/overview'
import { getRoutine, loadExercises } from '../data/routines'
import { t } from '../i18n'
import { clientName } from '../i18n/clientName'
import { isLongName, workoutTheme } from '../lib/sculpture'
import { Button } from './Button'
import { SculpturePanel } from './Sculpture'

/** The next workout of the day: its sculpture, whose it is, and the button that starts it. */
export function NextWorkout({ client, session, coach, busy, onStart }: TodayItem & { coach: boolean; busy: boolean; onStart?: () => void }) {
  const muscles = useLiveQuery(async () => {
    const r = await getRoutine(session.routine_id)
    return r ? (await loadExercises(r.exercises.map((e) => e.exercise_id))).map((e) => e.muscle_primary) : []
  }, [session.routine_id])
  const long = isLongName(session.routine_name)
  return (
    <section aria-labelledby="next-up" className="mb-6">
      <SculpturePanel veil={long} key={muscles ? 'in' : 'wait'} theme={workoutTheme(session.routine_name, muscles)} className="flex min-h-[176px] flex-col justify-between gap-6 p-4" foot={onStart && (
        <Button size="lg" className="w-full" disabled={busy} onClick={onStart}>
          <Play className="size-4 fill-current" aria-hidden />
          {t('Spustiť tréning')}
        </Button>
      )}>
        <h2 id="next-up" className="meta">{t('Ďalší tréning')}</h2>
        <div className={long ? 'w-[72%]' : 'w-[54%]'}>
          <Link to={'/routines/' + session.routine_id} className="block">
            {coach && <span className="block truncate text-sm text-muted">{client.is_self ? clientName(client) + t(' (tvoj tréning)') : client.name}</span>}
            <span className={['page-title block font-heading [overflow-wrap:anywhere]', long ? '!text-lg !leading-6' : ''].join(' ')}>{session.routine_name}</span>
            <span className="mt-1 block text-sm text-muted">
              {session.single ? (session.time ? session.time + ' · ' : '') + t('Naplánovaný tréning') : session.plan_name + t(', týždeň ') + session.week}
            </span>
          </Link>
        </div>
      </SculpturePanel>
    </section>
  )
}
