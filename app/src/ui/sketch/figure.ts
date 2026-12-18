// The drawn exercise figure: a side view of a 170 cm body with segment lengths and masses from Winter's
// anthropometric tables, an outline built from thickness profiles along each bone, and the worked muscles
// lit. Drawn fresh here; nothing is taken from any other app or exercise library.

export type Pt = [number, number]
export interface Leg { Hp: Pt; K: Pt; A: Pt; rot: number }
export interface Arm { S: Pt; E: Pt; W: Pt }
/** Where every joint is in one moment of the movement, plus props drawn behind and in front of the body. */
export interface Joints {
  Hp: Pt
  /** top of the trunk (the shoulders) */
  T: Pt
  /** centre of the head */
  N: Pt
  leg: Leg
  legF: Leg
  arm: Arm
  armF: Arm
  flatHand?: boolean
  dumbbells?: boolean
  back?: string
  front?: string
}
export type Params = Record<string, number>
export interface Frame extends Params {
  /** milliseconds to move here from the previous frame */
  d: number
}
export type Muscle = 'quads' | 'glutes' | 'abs' | 'pecs' | 'lats' | 'delts' | 'triceps' | 'forearm'
export interface Sketch {
  /** the SVG viewBox, in cm, the ground at y = 0 */
  view: string
  lit: Muscle[]
  frames: Frame[]
  /** which frame the still picture shows */
  still: number
  build: (p: Params) => Joints
}

// ---- body: lengths as a share of height (Winter, Biomechanics and Motor Control of Human Movement) ----
const H = 170
export const L = {
  ankle: 0.039 * H,
  shin: 0.246 * H,
  thigh: 0.245 * H,
  trunk: 0.288 * H,
  head: 0.112 * H,
  upper: 0.186 * H,
  fore: 0.146 * H,
  heel: 0.045 * H,
  toe: 0.107 * H,
}
export const LEG = L.thigh + L.shin
export const ARM = L.upper + L.fore
/** the middle of the foot, measured from the ankle; a standing body keeps its centre of mass over it */
export const MIDFOOT = (L.toe - L.heel) / 2

// angles in degrees from the vertical: 0 up, 90 forward (to the right), 180 down, -90 back
export const rad = (d: number) => (d * Math.PI) / 180
export const dir = (a: number): Pt => [Math.sin(rad(a)), -Math.cos(rad(a))]
export const add = (p: Pt, v: Pt, k = 1): Pt => [p[0] + v[0] * k, p[1] + v[1] * k]
export const sub = (p: Pt, q: Pt): Pt => [p[0] - q[0], p[1] - q[1]]
const len = (v: Pt) => Math.hypot(v[0], v[1])
export const unit = (v: Pt): Pt => {
  const l = len(v) || 1
  return [v[0] / l, v[1] / l]
}
/** the angle of a direction, in the convention above */
export const angOf = (v: Pt) => (Math.atan2(v[0], -v[1]) * 180) / Math.PI
export const at = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** turn a point around a centre, clockwise on screen */
export const rot = (p: Pt, c: Pt, a: number): Pt => {
  const s = Math.sin(rad(a)), k = Math.cos(rad(a)), x = p[0] - c[0], y = p[1] - c[1]
  return [c[0] + x * k - y * s, c[1] + x * s + y * k]
}
/** a root where f changes sign from negative to positive, between lo and hi */
export const bisect = (f: (x: number) => number, lo: number, hi: number) => {
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2
    if (f(m) < 0) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}

/** A limb of two bones from the root toward the target, bent to side s (knees -1 forward, elbows +1 back). */
function ik(root: Pt, target: Pt, l1: number, l2: number, s: number): [Pt, Pt] {
  const v = sub(target, root)
  const d = Math.min(Math.max(len(v), Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01)
  const a = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))
  const g = Math.atan2(v[1], v[0]) + s * a
  const mid: Pt = [root[0] + l1 * Math.cos(g), root[1] + l1 * Math.sin(g)]
  return [mid, add(mid, unit(sub(target, mid)), l2)]
}
export const leg = (Hp: Pt, A: Pt, footRot: number): Leg => {
  const [K, A2] = ik(Hp, A, L.thigh, L.shin, -1)
  return { Hp, K, A: A2, rot: footRot }
}
/** scale shortens the upper arm where it points toward or away from the viewer; side -1 bends the elbow forward */
export const arm = (S: Pt, W: Pt, scale = 1, side = 1): Arm => {
  const [E, W2] = ik(S, W, L.upper * scale, L.fore, side)
  return { S, E, W: W2 }
}
/** the far side of the body sits a little behind the near side */
export const FAR: Pt = [-2.5, -0.8]
export const shiftLeg = (g: Leg, o = FAR): Leg => ({ Hp: add(g.Hp, o), K: add(g.K, o), A: add(g.A, o), rot: g.rot })
export const shiftArm = (g: Arm, o = FAR): Arm => ({ S: add(g.S, o), E: add(g.E, o), W: add(g.W, o) })

/** Centre of mass, with Winter's segment masses as a share of body mass; extra = [[point, mass], ...]. */
export function com(j: Joints, extra: [Pt, number][] = []): Pt {
  const parts: [Pt, number][] = [[j.N, 0.081], [at(j.Hp, j.T, 0.5), 0.497]]
  for (const g of [j.leg, j.legF]) parts.push([at(g.Hp, g.K, 0.433), 0.1], [at(g.K, g.A, 0.433), 0.0465], [g.A, 0.0145])
  for (const g of [j.arm, j.armF]) parts.push([at(g.S, g.E, 0.436), 0.028], [at(g.E, g.W, 0.6), 0.022])
  let m = 0, x = 0, y = 0
  for (const [p, w] of [...parts, ...extra]) {
    m += w
    x += p[0] * w
    y += p[1] * w
  }
  return [x / m, y / m]
}
/** the head in line with the neck */
export const head = (T: Pt, a: number) => add(add(T, dir(a), L.head), dir(a - 90), 1.5)

// ---- outline: side-view thickness along each bone (cm): [t along the bone, to the front, to the back] ----
type Profile = [number, number, number][]
const PROFILE: Record<'trunk' | 'thigh' | 'shin' | 'upper' | 'fore' | 'neck', Profile> = {
  trunk: [[-0.16, 6, 8], [-0.04, 8.5, 12], [0.1, 9, 12.5], [0.28, 8.5, 9], [0.45, 8.5, 8.5], [0.62, 10.5, 9.5], [0.78, 11.5, 10], [0.92, 9.5, 9.5], [1.04, 5.5, 8]],
  thigh: [[-0.06, 8, 8.5], [0.12, 8.6, 8.6], [0.4, 8.2, 7.6], [0.68, 7.2, 6.2], [0.88, 5.6, 5], [1.04, 5, 5]],
  shin: [[-0.04, 5, 5.2], [0.12, 4.4, 6.6], [0.3, 4, 7.2], [0.52, 3.6, 5.2], [0.78, 3, 3.6], [1.0, 3, 3.3]],
  upper: [[-0.1, 5.5, 5.5], [0.25, 4.6, 5], [0.6, 4.2, 4.4], [0.95, 3.4, 3.6], [1.06, 3.2, 3.4]],
  fore: [[-0.06, 3.6, 3.8], [0.25, 3.8, 3.6], [0.7, 2.8, 2.7], [1.05, 2.4, 2.4]],
  neck: [[0, 5.5, 5], [0.6, 4.4, 4.6], [1.1, 4.2, 4.6]],
}
// the muscles that light up (a negative value puts that edge on the other side of the bone)
const MUSCLE: Record<Muscle, { seg: 'trunk' | 'thigh' | 'upper' | 'fore'; p: Profile }> = {
  quads: { seg: 'thigh', p: [[0.06, 8.3, 2.5], [0.38, 8, 2.5], [0.68, 7, 1.5], [0.92, 5.3, 0.5]] },
  glutes: { seg: 'trunk', p: [[-0.15, -4, 7.6], [-0.04, -4.5, 11.6], [0.1, -4, 12.1], [0.24, -4.5, 8.8]] },
  abs: { seg: 'trunk', p: [[0.08, 8.6, -4.2], [0.28, 8.2, -3.8], [0.45, 8.2, -4], [0.58, 9.6, -5.4]] },
  pecs: { seg: 'trunk', p: [[0.6, 10.2, -6.4], [0.74, 11.2, -6], [0.88, 9.6, -6.4]] },
  lats: { seg: 'trunk', p: [[0.4, -5, 8.2], [0.58, -5.2, 9.2], [0.76, -5.6, 9.8], [0.88, -6, 9.2]] },
  delts: { seg: 'upper', p: [[-0.14, 5.6, 5.6], [0.08, 5, 5.2], [0.26, 4.4, 4.8], [0.4, 3, 3]] },
  triceps: { seg: 'upper', p: [[0.2, -1, 5], [0.5, -1, 4.4], [0.85, -0.8, 3.6]] },
  forearm: { seg: 'fore', p: [[0.02, 3.7, 3.7], [0.25, 3.8, 3.6], [0.7, 2.8, 2.7], [0.96, 2.4, 2.4]] },
}

function outline(P: Pt, D: Pt, profile: Profile, frontSign: number): Pt[] {
  const dx = D[0] - P[0], dy = D[1] - P[1], l = Math.hypot(dx, dy) || 1
  const u: Pt = [dx / l, dy / l], nf: Pt = [frontSign * u[1], -frontSign * u[0]]
  const pt = (t: number, off: number): Pt => [P[0] + u[0] * t * l + nf[0] * off, P[1] + u[1] * t * l + nf[1] * off]
  return [...profile.map(([t, f]) => pt(t, f)), ...[...profile].reverse().map(([t, , b]) => pt(t, -b))]
}
/** a smooth closed curve through the points (Catmull-Rom as cubic Béziers) */
function smooth(pts: Pt[]) {
  const n = pts.length, f = (v: number) => v.toFixed(1)
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`
  }
  return d + 'Z'
}
const FILL = { body: 'var(--sk-body)', far: 'var(--sk-far)', lit: 'var(--accent)' }
type Cls = keyof typeof FILL
const part = (cls: Cls, P: Pt, D: Pt, profile: Profile, frontSign: number) => `<path fill="${FILL[cls]}" d="${smooth(outline(P, D, profile, frontSign))}"/>`
export const f1 = (v: number) => v.toFixed(1)
// the foot around the ankle (0 = flat on the ground, a positive angle tips the toes down)
const FOOT: Pt[] = [[-7.2, 6.4], [-7.6, 3], [-4.6, -1.6], [-1, -2.4], [3.5, -0.6], [11, 3], [17.2, 4.2], [18.6, 6], [13, 6.6], [4, 5.7], [-2, 6.6]]
const FOOT_D = smooth(FOOT)
/** the tip of the toes relative to the ankle, for a foot turned by footRot */
export const toeTip = (footRot: number) => rot([18.6, 6], [0, 0], footRot)
const foot = (g: Leg, cls: Cls) => `<path fill="${FILL[cls]}" transform="translate(${f1(g.A[0])} ${f1(g.A[1])}) rotate(${f1(g.rot)})" d="${FOOT_D}"/>`
const legSvg = (g: Leg, cls: Cls) => foot(g, cls) + part(cls, g.K, g.A, PROFILE.shin, 1) + part(cls, g.Hp, g.K, PROFILE.thigh, 1)
const armSvg = (g: Arm, cls: Cls, flatHand?: boolean) =>
  part(cls, g.S, g.E, PROFILE.upper, 1) +
  part(cls, g.E, g.W, PROFILE.fore, 1) +
  `<ellipse fill="${FILL[cls]}" cx="${f1(g.W[0])}" cy="${f1(g.W[1])}" rx="${flatHand ? 4.4 : 3.4}" ry="${flatHand ? 2.4 : 3}"/>`
const dumbbell = (W: Pt) => `<circle cx="${f1(W[0])}" cy="${f1(W[1])}" r="6.2" fill="var(--surface-2)" stroke="var(--sk-iron)" stroke-width="2.2"/>`
export const GROUND = `<line x1="-200" y1="0" x2="200" y2="0" stroke="var(--border)" stroke-width="1.5"/>`

/** The SVG markup of the figure in one pose. */
export function figureSvg(j: Joints, lit: Muscle[]) {
  const T = j.T, hd = sub(j.N, T), hl = len(hd)
  const ang = (Math.atan2(hd[1], hd[0]) * 180) / Math.PI + 90
  const fwd: Pt = [-hd[1] / hl, hd[0] / hl]
  const nose = add(add(j.N, fwd, 9.6), hd, -0.5 / hl)
  const neckTop = at(T, j.N, 0.62)
  const litOn = (seg: string, P: Pt, D: Pt, fs: number) =>
    lit.filter((m) => MUSCLE[m].seg === seg).map((m) => part('lit', P, D, MUSCLE[m].p, fs)).join('')
  return (
    (j.back ?? '') +
    armSvg(j.armF, 'far', j.flatHand) +
    (j.dumbbells ? dumbbell(j.armF.W) : '') +
    legSvg(j.legF, 'far') +
    part('body', j.Hp, T, PROFILE.trunk, -1) +
    part('body', T, neckTop, PROFILE.neck, -1) +
    `<ellipse fill="${FILL.body}" cx="${f1(j.N[0])}" cy="${f1(j.N[1])}" rx="9.4" ry="11" transform="rotate(${f1(ang)} ${f1(j.N[0])} ${f1(j.N[1])})"/>` +
    `<circle fill="${FILL.body}" cx="${f1(nose[0])}" cy="${f1(nose[1])}" r="2"/>` +
    litOn('trunk', j.Hp, T, -1) +
    legSvg(j.leg, 'body') +
    litOn('thigh', j.leg.Hp, j.leg.K, 1) +
    (j.dumbbells ? dumbbell(j.arm.W) : '') +
    armSvg(j.arm, 'body', j.flatHand) +
    litOn('upper', j.arm.S, j.arm.E, 1) +
    litOn('fore', j.arm.E, j.arm.W, 1) +
    (j.front ?? '')
  )
}

// ---- movement: key poses with a smooth pass between them ----
const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x)
/** total length of one repetition, in ms */
export const cycleMs = (s: Sketch) => s.frames.reduce((n, f) => n + f.d, 0)
/** The pose parameters at a time in the loop. A frame's `arc` lifts the feet on the way to it (a hop). */
export function sample(s: Sketch, ms: number): Params {
  const fr = s.frames
  let t = ((ms % cycleMs(s)) + cycleMs(s)) % cycleMs(s)
  for (let i = 0; i < fr.length; i++) {
    const a = fr[(i - 1 + fr.length) % fr.length], b = fr[i]
    if (t <= b.d || i === fr.length - 1) {
      const k = ease(Math.min(1, t / b.d)), out: Params = {}
      for (const key of Object.keys(b)) if (key !== 'd' && key !== 'arc') out[key] = lerp(a[key] ?? b[key], b[key], k)
      out.arc = (b.arc ?? 0) * Math.sin(Math.PI * k)
      return out
    }
    t -= b.d
  }
  return {}
}
/** The pose of a key frame, as it is. */
export const framePose = (s: Sketch, i: number): Params => ({
  ...Object.fromEntries(Object.entries(s.frames[i]).filter(([k]) => k !== 'd')),
  arc: 0,
})
