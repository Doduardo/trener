// A small body figure with the worked muscle group lit up. Drawn here from plain shapes; it is not
// taken from any other app or exercise library.

type Part = 'chest' | 'back' | 'shoulders' | 'arms' | 'forearms' | 'abs' | 'hips' | 'thighs' | 'calves'
interface Look {
  view: 'front' | 'back'
  lit: Part[]
  /** The part of the figure to zoom in on: the upper body, the legs, or all of it */
  zoom: 'upper' | 'lower' | 'all'
}

/** Which side of the body shows the muscle best, and which parts of the figure light up. */
const LOOK: Record<string, Look> = {
  Prsia: { view: 'front', lit: ['chest'], zoom: 'upper' },
  Chrbát: { view: 'back', lit: ['back'], zoom: 'upper' },
  Ramená: { view: 'front', lit: ['shoulders'], zoom: 'upper' },
  Biceps: { view: 'front', lit: ['arms'], zoom: 'upper' },
  Triceps: { view: 'back', lit: ['arms'], zoom: 'upper' },
  Predlaktie: { view: 'front', lit: ['forearms'], zoom: 'upper' },
  'Štvorhlavý sval': { view: 'front', lit: ['thighs'], zoom: 'lower' },
  'Zadné stehná': { view: 'back', lit: ['thighs'], zoom: 'lower' },
  'Sedacie svaly': { view: 'back', lit: ['hips'], zoom: 'lower' },
  Lýtka: { view: 'back', lit: ['calves'], zoom: 'lower' },
  Brucho: { view: 'front', lit: ['abs'], zoom: 'upper' },
  'Celé telo': { view: 'front', lit: ['chest', 'shoulders', 'arms', 'forearms', 'abs', 'hips', 'thighs', 'calves'], zoom: 'all' },
}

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
  const fill = (p: Part) => (look.lit.includes(p) ? 'fill-accent' : 'fill-border')
  // Front shows the chest and the abs, the back shows the back; the other parts are the same on both sides
  return (
    <svg viewBox={box} className={className + ' shrink-0 rounded-md bg-surface-2 p-1'} aria-hidden focusable="false">
      <circle cx="20" cy="5" r="4.2" className="fill-border" />
      <rect x="18" y="9" width="4" height="3.5" className="fill-border" />
      <circle cx="9.5" cy="15.5" r="4.2" className={fill('shoulders')} />
      <circle cx="30.5" cy="15.5" r="4.2" className={fill('shoulders')} />
      {back ? (
        <>
          <rect x="12.5" y="13" width="15" height="11" rx="3" className={fill('back')} />
          <rect x="14" y="25" width="12" height="11" rx="3" className={fill('back')} />
        </>
      ) : (
        <>
          <rect x="12" y="13" width="7.6" height="10" rx="3" className={fill('chest')} />
          <rect x="20.4" y="13" width="7.6" height="10" rx="3" className={fill('chest')} />
          <rect x="14" y="24.5" width="12" height="12" rx="3" className={fill('abs')} />
        </>
      )}
      <rect x="4" y="19.5" width="5" height="10" rx="2.5" className={fill('arms')} />
      <rect x="31" y="19.5" width="5" height="10" rx="2.5" className={fill('arms')} />
      <rect x="3.5" y="31" width="5" height="10.5" rx="2.5" className={fill('forearms')} />
      <rect x="31.5" y="31" width="5" height="10.5" rx="2.5" className={fill('forearms')} />
      <rect x="12" y="37.5" width="16" height="8" rx="4" className={fill('hips')} />
      <rect x="12.5" y="46.5" width="7" height="14" rx="3.5" className={fill('thighs')} />
      <rect x="20.5" y="46.5" width="7" height="14" rx="3.5" className={fill('thighs')} />
      <rect x="13" y="62" width="6" height="9" rx="3" className={fill('calves')} />
      <rect x="21" y="62" width="6" height="9" rx="3" className={fill('calves')} />
    </svg>
  )
}
