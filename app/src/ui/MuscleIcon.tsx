// A small Greek statue with the worked muscle group lit up. Drawn here; it is not taken from any other app or
// exercise library.

import { isCut, LOOK, shapesOf, type Look, type Part } from './muscleMap'
import { exerciseImages } from '../data/exerciseImages'
import { ExerciseSketch } from './ExerciseSketch'
import { exerciseSketch } from './sketch/exercises'

const TONE = { line: 'var(--marble-line)', marble: 'var(--marble)', hair: 'var(--marble-hair)', cloth: 'var(--marble-cloth)' }

/** The picture of the exercise when it has one (the start of the movement), else its drawing, else the muscle figure. */
export function MuscleIcon({ muscle, name, className = 'size-12' }: { muscle: string; name?: string; className?: string }) {
  const pics = exerciseImages(name)
  if (pics) {
    return <img src={pics.thumb} alt="" loading="lazy" decoding="async" className={className + ' shrink-0 rounded-md bg-white object-cover'} />
  }
  const sketch = exerciseSketch(name)
  if (sketch) return <ExerciseSketch sketch={sketch} className={className + ' shrink-0 rounded-md bg-niche'} />
  const look: Look = LOOK[muscle] ?? { view: 'front', lit: [], zoom: 'all' }
  const box = { upper: '0 1 40 42', lower: '0 35 40 37', all: '-6 0 52 72' }[look.zoom]
  const back = look.view === 'back'
  return (
    <svg viewBox={box} className={className + ' shrink-0 rounded-md bg-niche p-1'} aria-hidden focusable="false">
      <BodyShapes back={back} paint={(p) => (look.lit.includes(p) ? 'var(--accent-line)' : 'var(--marble)')} />
    </svg>
  )
}

/** The statue of the muscle figure, front or back, each muscle painted by `paint` (a fill colour). */
export function BodyShapes({ back, paint, lightUp }: { back: boolean; paint: (p: Part) => string; lightUp?: (p: Part) => number | null }) {
  return (
    <>
      {shapesOf(back).map((s, i) => {
        const colour = s.part ? paint(s.part) : TONE[s.tone ?? 'marble']
        if (isCut(s)) return <path key={i} d={s.d} fill="none" stroke={colour} strokeWidth={0.4} />
        // a part that lights up comes on after its delay (ms), from the colour of an untrained part
        const delay = s.part && lightUp ? lightUp(s.part) : null
        const anim = delay != null ? { className: 'muscle-on', style: { animationDelay: delay + 'ms' } } : {}
        return <path key={i} d={s.d} fill={colour} {...anim} />
      })}
    </>
  )
}
