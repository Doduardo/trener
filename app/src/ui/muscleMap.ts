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

/** The muscle groups the figure can show on their own (whole-body work lights them all). */
export const MAIN_GROUPS = Object.keys(LOOK).filter((m) => m !== 'Celé telo')

/** One shape of the flat body figure (a 40 by 72 box); `side` limits it to the front or the back view. */
export type Shape = ({ kind: 'circle'; cx: number; cy: number; r: number } | { kind: 'rect'; x: number; y: number; w: number; h: number; rx: number }) & {
  part?: Part
  side?: 'front' | 'back'
}

const c = (cx: number, cy: number, r: number, part?: Part): Shape => ({ kind: 'circle', cx, cy, r, part })
const r = (x: number, y: number, w: number, h: number, rx: number, part?: Part, side?: 'front' | 'back'): Shape => ({ kind: 'rect', x, y, w, h, rx, part, side })

// Front shows the chest and the abs, the back shows the back; the other parts are the same on both sides
export const SHAPES: Shape[] = [
  c(20, 5, 4.2),
  r(18, 9, 4, 3.5, 0),
  c(9.5, 15.5, 4.2, 'shoulders'),
  c(30.5, 15.5, 4.2, 'shoulders'),
  r(12.5, 13, 15, 11, 3, 'back', 'back'),
  r(14, 25, 12, 11, 3, 'back', 'back'),
  r(12, 13, 7.6, 10, 3, 'chest', 'front'),
  r(20.4, 13, 7.6, 10, 3, 'chest', 'front'),
  r(14, 24.5, 12, 12, 3, 'abs', 'front'),
  r(4, 19.5, 5, 10, 2.5, 'arms'),
  r(31, 19.5, 5, 10, 2.5, 'arms'),
  r(3.5, 31, 5, 10.5, 2.5, 'forearms'),
  r(31.5, 31, 5, 10.5, 2.5, 'forearms'),
  r(12, 37.5, 16, 8, 4, 'hips'),
  r(12.5, 46.5, 7, 14, 3.5, 'thighs'),
  r(20.5, 46.5, 7, 14, 3.5, 'thighs'),
  r(13, 62, 6, 9, 3, 'calves'),
  r(21, 62, 6, 9, 3, 'calves'),
]

/** The shapes of one view. */
export const shapesOf = (back: boolean) => SHAPES.filter((s) => !s.side || s.side === (back ? 'back' : 'front'))

/** The figure as SVG markup, for drawing outside React (a shared picture). `paint` gives a fill colour per part. */
export function bodySvg(back: boolean, paint: (p: Part | undefined) => string, size: { w: number; h: number }): string {
  const body = shapesOf(back)
    .map((s) =>
      s.kind === 'circle'
        ? `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="${paint(s.part)}"/>`
        : `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.rx}" fill="${paint(s.part)}"/>`,
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 0 52 72" width="${size.w}" height="${size.h}">${body}</svg>`
}
