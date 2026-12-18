// A small body figure with the worked muscle group lit up. Drawn here from plain shapes; it is not
// taken from any other app or exercise library.

import { LOOK, type Look, type Part } from './muscleMap'
import { exerciseImages } from '../data/exerciseImages'
import { ExerciseSketch } from './ExerciseSketch'
import { exerciseSketch } from './sketch/exercises'

/** The picture of the exercise when it has one (the start of the movement), else its drawing, else the muscle figure. */
export function MuscleIcon({ muscle, name, className = 'size-12' }: { muscle: string; name?: string; className?: string }) {
  const pics = exerciseImages(name)
  if (pics) {
    return <img src={pics[0]} alt="" loading="lazy" decoding="async" className={className + ' shrink-0 rounded-md bg-white object-cover'} />
  }
  const sketch = exerciseSketch(name)
  if (sketch) return <ExerciseSketch sketch={sketch} className={className + ' shrink-0 rounded-md bg-surface-2'} />
  const look: Look = LOOK[muscle] ?? { view: 'front', lit: [], zoom: 'all' }
  const box = { upper: '0 1 40 42', lower: '0 35 40 37', all: '-6 0 52 72' }[look.zoom]
  const back = look.view === 'back'
  return (
    <svg viewBox={box} className={className + ' shrink-0 rounded-md bg-surface-2 p-1'} aria-hidden focusable="false">
      <BodyShapes back={back} paint={(p) => (look.lit.includes(p) ? 'var(--accent)' : 'var(--border)')} />
    </svg>
  )
}

/** The flat body of the muscle figure, front or back, each part painted by `paint` (a fill colour). */
export function BodyShapes({ back, paint }: { back: boolean; paint: (p: Part) => string }) {
  // Front shows the chest and the abs, the back shows the back; the other parts are the same on both sides
  return (
    <>
      <circle cx="20" cy="5" r="4.2" fill="var(--border)" />
      <rect x="18" y="9" width="4" height="3.5" fill="var(--border)" />
      <circle cx="9.5" cy="15.5" r="4.2" fill={paint('shoulders')} />
      <circle cx="30.5" cy="15.5" r="4.2" fill={paint('shoulders')} />
      {back ? (
        <>
          <rect x="12.5" y="13" width="15" height="11" rx="3" fill={paint('back')} />
          <rect x="14" y="25" width="12" height="11" rx="3" fill={paint('back')} />
        </>
      ) : (
        <>
          <rect x="12" y="13" width="7.6" height="10" rx="3" fill={paint('chest')} />
          <rect x="20.4" y="13" width="7.6" height="10" rx="3" fill={paint('chest')} />
          <rect x="14" y="24.5" width="12" height="12" rx="3" fill={paint('abs')} />
        </>
      )}
      <rect x="4" y="19.5" width="5" height="10" rx="2.5" fill={paint('arms')} />
      <rect x="31" y="19.5" width="5" height="10" rx="2.5" fill={paint('arms')} />
      <rect x="3.5" y="31" width="5" height="10.5" rx="2.5" fill={paint('forearms')} />
      <rect x="31.5" y="31" width="5" height="10.5" rx="2.5" fill={paint('forearms')} />
      <rect x="12" y="37.5" width="16" height="8" rx="4" fill={paint('hips')} />
      <rect x="12.5" y="46.5" width="7" height="14" rx="3.5" fill={paint('thighs')} />
      <rect x="20.5" y="46.5" width="7" height="14" rx="3.5" fill={paint('thighs')} />
      <rect x="13" y="62" width="6" height="9" rx="3" fill={paint('calves')} />
      <rect x="21" y="62" width="6" height="9" rx="3" fill={paint('calves')} />
    </>
  )
}

