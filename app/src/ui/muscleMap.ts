// Which parts of the small body figure each muscle group lights. Plain data, shared by the figures.

export type Part = 'chest' | 'back' | 'shoulders' | 'arms' | 'forearms' | 'abs' | 'hips' | 'thighs' | 'calves'
export interface Look {
  view: 'front' | 'back'
  lit: Part[]
  /** The part of the figure to zoom in on: the upper body, the legs, or all of it */
  zoom: 'upper' | 'lower' | 'all'
}

/** Which side of the body shows the muscle best, and which parts of the figure light up. */
export const LOOK: Record<string, Look> = {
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

export type BodyPart = Part

/** Which side of the figure shows a muscle group and which of its parts it lights. */
export function muscleParts(muscle: string): { back: boolean; parts: Part[] } {
  const look = LOOK[muscle]
  return look ? { back: look.view === 'back', parts: look.lit } : { back: false, parts: [] }
}

/** How many sets light a part fully: a hard week for one muscle group. */
export const FULL = 12

/** Sets per part of the figure, front and back, from sets per muscle group. A whole-body exercise counts half everywhere. */
export function partLoad(muscles: Record<string, number>) {
  const load = { front: new Map<BodyPart, number>(), back: new Map<BodyPart, number>() }
  for (const [muscle, n] of Object.entries(muscles)) {
    if (muscle === 'Celé telo') {
      for (const side of [load.front, load.back]) for (const p of muscleParts(muscle).parts) side.set(p, (side.get(p) ?? 0) + n / 2)
      continue
    }
    const { back, parts } = muscleParts(muscle)
    const side = back ? load.back : load.front
    for (const p of parts) side.set(p, (side.get(p) ?? 0) + n)
    // shoulders and forearms are the same shape on both sides of the figure
    for (const p of parts) if (p === 'shoulders' || p === 'forearms') (back ? load.front : load.back).set(p, ((back ? load.front : load.back).get(p) ?? 0) + n)
  }
  return load
}
