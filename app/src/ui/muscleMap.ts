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

/** What a shape without a muscle is made of. */
export type Tone = 'line' | 'marble' | 'hair' | 'cloth'
/** One shape of the statue (a 40 by 72 box); `side` limits it to the front or the back view. */
export interface Shape {
  d: string
  part?: Part
  tone?: Tone
  side?: 'front' | 'back'
}

type XY = [number, number]
const MID = 20
/** a smooth closed curve through the points */
function curve(pts: XY[]) {
  const n = pts.length, f = (v: number) => +v.toFixed(2)
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n], e = pts[(i + 2) % n]
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`
  }
  return d + 'Z'
}
const right = (pts: XY[]): XY[] => pts.map(([x, y]) => [MID + x, y])
const left = (pts: XY[]): XY[] => pts.map(([x, y]) => [MID - x, y])
// points are measured from the middle line: `both` draws a shape on each side, `whole` closes a right half with its mirror
const both = (pts: XY[], o: Omit<Shape, 'd'>): Shape => ({ d: curve(right(pts)) + curve(left(pts)), ...o })
const whole = (pts: XY[], o: Omit<Shape, 'd'>): Shape => ({ d: curve([...right(pts), ...left(pts).reverse()]), ...o })

// An archaic Greek kouros: upright, square, the muscles as clean fields with dark carved lines between them. The dark
// outline lies underneath and shows through the gaps.
const line = { tone: 'line' } as const, front = 'front' as const, back = 'back' as const
export const SHAPES: Shape[] = [
  // the outline
  whole([[2.9, 8], [3, 11.4], [7, 12.9], [10, 14.4], [9.6, 20], [8.3, 25], [7.4, 29], [7.7, 33], [8.7, 37], [8.9, 42], [8.1, 49], [6.9, 54], [7.1, 58], [6.9, 62], [5.1, 67.5], [6.4, 70.4], [4.6, 71.8], [1.7, 71.5], [1.3, 67], [1, 60], [0.6, 54], [0.5, 46]], line),
  both([[8, 13.2], [11.8, 13.9], [13.2, 17.5], [13.5, 23], [14, 27.5], [14.8, 32], [14.7, 36.5], [15.1, 40], [13.9, 43], [11.7, 41.8], [11.4, 37.5], [10.2, 32], [9.7, 27.5], [9, 22]], line),
  whole([[0.5, 0], [3, 0.7], [4.5, 3.4], [4.2, 6.4], [3.3, 9.4], [1.2, 11.2]], line),
  // neck, hands, knees and feet
  whole([[2.2, 8.6], [2.3, 11.8], [1.6, 13.6], [0.4, 14]], { tone: 'marble', side: front }),
  both([[12, 37.9], [13.9, 37.7], [14.5, 39.8], [13.6, 42.2], [12.3, 41.2]], { tone: 'marble' }),
  both([[2, 54.8], [4.1, 54.2], [6.1, 54.6], [6.2, 56.5], [4.2, 57.2], [2.2, 56.8]], { tone: 'marble' }),
  both([[2.2, 68.4], [4.5, 68.3], [5.8, 70.3], [4.4, 71.2], [2.3, 71]], { tone: 'marble' }),
  // head: face, curls and beard; from behind only the curls
  whole([[0.5, 2.8], [2.2, 3.1], [2.8, 5], [2.4, 7.4], [0.8, 8.4]], { tone: 'marble', side: front }),
  whole([[0.4, 0.5], [2.6, 1.1], [3.9, 3.4], [3.6, 5.6], [2.9, 4.6], [2.2, 2.9], [0.6, 2.5]], { tone: 'hair', side: front }),
  whole([[0.4, 7.2], [1.7, 6.9], [2.9, 5.8], [2.9, 8.2], [1.7, 10.2], [0.5, 10.8]], { tone: 'hair', side: front }),
  whole([[0.4, 0.5], [2.6, 1.1], [4, 3.6], [3.7, 6.6], [2.5, 9.6], [0.6, 10.2]], { tone: 'hair', side: back }),
  // brow, eyes and nose, and the curls
  { d: 'M17.9 4.5Q18.8 3.9 19.5 4.4V6.3H20.6M20.5 4.4Q21.2 3.9 22.1 4.5M18.3 5.2H19M21 5.2H21.7', tone: 'line', side: front },
  { d: 'M16.8 3.6a.8.8 0 1 1 1.4-.6M18.7 1.7a.8.8 0 1 1 1.5.2M21.8 3a.8.8 0 1 1 1.4.6M18.3 8.8a.7.7 0 1 0 1.3.3M20.6 9.1a.7.7 0 1 0 1.2-.3', tone: 'line', side: front },
  { d: 'M17 4a.9.9 0 1 1 1.6-.4M19.3 2.2a.9.9 0 1 1 1.6.4M21.6 4a.9.9 0 1 1 1.5.6M17.6 7a.9.9 0 1 1 1.6-.4M20.6 6a.9.9 0 1 1 1.6.4M19 9a.8.8 0 1 1 1.5-.2', tone: 'line', side: back },
  // front of the trunk
  both([[0.35, 15], [3.4, 14.2], [7, 14.7], [8.6, 17.6], [7.6, 20.9], [4.2, 22.3], [0.35, 21]], { part: 'chest', side: front }),
  both([[0.35, 22.9], [2.9, 23.4], [3.1, 25.7], [0.35, 25.9]], { part: 'abs', side: front }),
  both([[0.35, 26.6], [3.1, 26.4], [3.2, 28.9], [0.35, 29.1]], { part: 'abs', side: front }),
  both([[0.35, 29.8], [3.2, 29.6], [3.3, 32.2], [0.35, 33.2]], { part: 'abs', side: front }),
  both([[3.8, 23.5], [7.7, 21.8], [7.5, 25], [6.6, 29], [6.8, 32], [4, 32.4], [3.8, 28]], { part: 'abs', side: front }),
  // back of the trunk
  both([[0.35, 11.2], [2, 11.6], [6.6, 13.9], [4.5, 16.5], [2.9, 20.5], [0.35, 24.4]], { part: 'back', side: back }),
  both([[5.2, 16.8], [8.4, 16.6], [8.7, 20], [7.5, 25], [5, 28.8], [3.8, 26], [1, 25], [3.5, 21]], { part: 'back', side: back }),
  both([[0.35, 25.9], [2.9, 26.6], [4, 29.8], [6.3, 30.4], [6.6, 32.4], [3, 32.6], [0.35, 33.2]], { part: 'back', side: back }),
  // arms
  both([[7.7, 13.5], [10.6, 13.9], [12.5, 16.3], [12.6, 19.1], [11.2, 20.2], [9.3, 17.8]], { part: 'shoulders' }),
  both([[9.5, 19.4], [11.2, 21], [12.8, 20.2], [13.1, 23.8], [13, 26.6], [11.4, 27.6], [10.3, 26.4], [9.7, 22.8]], { part: 'arms' }),
  both([[10.6, 28], [13.1, 27.6], [14.1, 31], [14, 34.4], [13.6, 37], [12.1, 37.2], [11.1, 33.5]], { part: 'forearms' }),
  // hips: a loincloth in front, its folds carved; the glutes behind
  whole([[1, 34.2], [6.9, 33.1], [8, 36.4], [8.2, 40.4], [5.4, 41.2], [2.4, 43], [0.6, 43.6]], { part: 'hips', side: front }),
  { d: 'M14.2 34.6Q17 37 18.6 42.4M25.8 34.6Q23 37 21.4 42.4M20 35.2V42.6M12.9 36.4Q14.4 38.6 15.2 40.8M27.1 36.4Q25.6 38.6 24.8 40.8', tone: 'line', side: front },
  both([[0.35, 34.6], [3.6, 33.4], [7.3, 34.4], [8.2, 38.2], [6.8, 41.6], [3.2, 42.4], [0.35, 40.6]], { part: 'hips', side: back }),
  // legs
  both([[5.2, 42.4], [8.2, 41.4], [8.1, 46], [7, 51.4], [5.4, 53.4], [4.4, 48.6]], { part: 'thighs', side: front }),
  both([[1.1, 44.4], [4.5, 42.7], [3.9, 48], [4.7, 53.2], [2.6, 53.8], [1.4, 49.4]], { part: 'thighs', side: front }),
  both([[4.8, 42.9], [8.2, 41.6], [8, 46.4], [6.9, 51.6], [5.6, 53.8], [4.6, 49]], { part: 'thighs', side: back }),
  both([[1.1, 42], [4.2, 43.1], [4, 48.6], [4.3, 53.2], [2.5, 53.8], [1.3, 48.6]], { part: 'thighs', side: back }),
  both([[1.8, 57.8], [3.9, 57.8], [4, 62], [3.7, 67.6], [2.4, 67.4], [1.7, 62]], { part: 'calves', side: front }),
  both([[4.4, 57.8], [6.4, 57.4], [6.4, 61.6], [5.1, 67], [4.3, 67.4]], { part: 'calves', side: front }),
  both([[1.6, 57.6], [3.9, 57.6], [4, 61.6], [3.2, 64.4], [1.8, 61.8]], { part: 'calves', side: back }),
  both([[4.4, 57.6], [6.5, 57.2], [6.5, 61], [5.2, 63.8], [4.4, 62.4]], { part: 'calves', side: back }),
  both([[2.3, 63.9], [3.4, 65], [5.4, 64.3], [4.6, 67.6], [2.4, 67.5]], { tone: 'marble', side: back }),
]

/** The shapes of one view. */
export const shapesOf = (back: boolean) => SHAPES.filter((s) => !s.side || s.side === (back ? 'back' : 'front'))
/** Whether a shape is only carved lines, drawn with a stroke. */
export const isCut = (s: Shape) => !s.d.endsWith('Z')

/** The figure as SVG markup, for drawing outside React (a shared picture). `paint` gives a colour per muscle or material. */
export function bodySvg(back: boolean, paint: (s: Shape) => string, size: { w: number; h: number }): string {
  const body = shapesOf(back)
    .map((s) => (isCut(s) ? `<path d="${s.d}" fill="none" stroke="${paint(s)}" stroke-width=".4"/>` : `<path d="${s.d}" fill="${paint(s)}"/>`))
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 0 52 72" width="${size.w}" height="${size.h}">${body}</svg>`
}
