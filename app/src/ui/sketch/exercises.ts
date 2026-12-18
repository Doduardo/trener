// Drawn animations for the starter exercises that have no photo (see exerciseImages.ts).
import {
  add, angOf, arm, ARM, bisect, com, dir, f1, GROUND, head, L, leg, LEG, lerp, MIDFOOT, rad, rot, shiftArm, shiftLeg, sub, toeTip, unit,
  type Arm, type Joints, type Leg, type Params, type Pt, type Sketch,
} from './figure'

// 1) Bulgarian split squat: rear foot laces-down on a 45 cm bench, the front leg works; dumbbells in the hands
const BENCH = { x0: -104, x1: -56, y: -45 }
const REAR: Pt = [-70, BENCH.y - 2]
const BENCH_SVG =
  `<rect x="${BENCH.x0}" y="${BENCH.y}" width="${BENCH.x1 - BENCH.x0}" height="7" rx="3" fill="var(--sk-wood)"/>` +
  `<rect x="${BENCH.x0 + 6}" y="${BENCH.y + 7}" width="4" height="${-BENCH.y - 7}" fill="var(--sk-iron)"/>` +
  `<rect x="${BENCH.x1 - 10}" y="${BENCH.y + 7}" width="4" height="${-BENCH.y - 7}" fill="var(--sk-iron)"/>`
const bulgarian: Sketch = {
  view: '-110 -190 160 196',
  lit: ['quads', 'glutes'],
  still: 2,
  frames: [
    { d: 300, hx: -9, hy: -88.5, tr: 6 },
    { d: 1300, hx: -21, hy: -49, tr: 22 },
    { d: 200, hx: -21, hy: -49, tr: 22 },
    { d: 1000, hx: -9, hy: -88.5, tr: 6 },
  ],
  build(p) {
    const Hp: Pt = [p.hx, p.hy], T = add(Hp, dir(p.tr), L.trunk)
    // the rear foot lies still on the bench, toes back; only the ankle angle changes
    const a = arm(T, add(T, [2, 53.5]))
    return {
      Hp, T, N: head(T, p.tr * 0.5),
      leg: leg(Hp, [0, -L.ankle], 0), legF: leg(add(Hp, [-2.5, -0.8]), REAR, 160),
      arm: a, armF: shiftArm(a), dumbbells: true, back: GROUND + BENCH_SVG,
    }
  },
}

// Hanging from a bar: the body turns about the bar until its centre of mass is right under it (a resting pendulum)
const BAR: Pt = [0, -214]
function hang(p: Params): Joints {
  // up: how far the shoulders are pulled up toward the bar (a pull-up); 0 is a hang on straight arms
  const G = add(BAR, [0, ARM - 0.3 - (p.up ?? 0)]) // shoulder joint under the bar
  const T = add(G, [0, p.el ?? 0]) // el: how far the trunk hangs below it (shoulders shrugged to the ears)
  const Hp = add(T, dir(p.tr), -L.trunk)
  const K = add(Hp, dir(p.th), L.thigh), A = add(K, dir(p.sh), L.shin)
  const lg: Leg = { Hp, K, A, rot: p.sh - 180 + 22 }
  const a: Arm = p.up ? arm(G, BAR, 1, 1) : { S: G, E: add(G, [0, -L.upper]), W: BAR }
  const j: Joints = { Hp, T, N: head(T, p.tr * 0.4), leg: lg, legF: shiftLeg(lg), arm: a, armF: shiftArm(a) }
  const c = sub(com(j), BAR), phi = 90 - (Math.atan2(c[1], c[0]) * 180) / Math.PI
  const R = (q: Pt) => rot(q, BAR, phi)
  const RL = (g: Leg): Leg => ({ Hp: R(g.Hp), K: R(g.K), A: R(g.A), rot: g.rot + phi })
  const RA = (g: Arm): Arm => ({ S: R(g.S), E: R(g.E), W: R(g.W) })
  return {
    Hp: R(Hp), T: R(T), N: R(j.N), leg: RL(lg), legF: RL(j.legF), arm: RA(a), armF: RA(j.armF),
    back: GROUND + `<line x1="-30" y1="${BAR[1]}" x2="40" y2="${BAR[1]}" stroke="var(--sk-iron)" stroke-width="1" opacity=".5"/>`,
    front: `<circle cx="${BAR[0]}" cy="${BAR[1]}" r="2.6" fill="var(--sk-iron)" stroke="var(--surface)" stroke-width="1"/>`,
  }
}

// 2) Hanging knee raise: knees to the chest, the pelvis tucks under
const kneeRaise: Sketch = {
  view: '-80 -226 160 232',
  lit: ['abs'],
  still: 2,
  frames: [
    { d: 400, tr: 0, th: 178, sh: 182 },
    { d: 1000, tr: -14, th: 58, sh: 172 },
    { d: 300, tr: -14, th: 58, sh: 172 },
    { d: 1300, tr: 0, th: 178, sh: 182 },
  ],
  build: hang,
}

// 3) Thruster: a front squat with the bar on the front of the shoulders, then straight on into a press overhead.
// The trunk leans so that body and bar (half the body mass) keep their centre of mass over the middle of the foot.
const thruster: Sketch = {
  view: '-80 -238 160 244',
  lit: ['quads', 'glutes', 'delts', 'triceps'],
  still: 1,
  frames: [
    { d: 250, sq: 0, pr: 0 },
    { d: 1000, sq: 1, pr: 0 },
    { d: 150, sq: 1, pr: 0 },
    { d: 450, sq: 0.2, pr: 0.12 },
    { d: 450, sq: 0, pr: 1 },
    { d: 350, sq: 0, pr: 1 },
    { d: 750, sq: 0, pr: 0 },
  ],
  build(p) {
    const shin = lerp(3, 40, p.sq), thigh = lerp(-4, 108, p.sq)
    const A: Pt = [0, -L.ankle]
    const K: Pt = [A[0] + L.shin * Math.sin(rad(shin)), A[1] - L.shin * Math.cos(rad(shin))]
    const Hp: Pt = [K[0] - L.thigh * Math.sin(rad(thigh)), K[1] - L.thigh * Math.cos(rad(thigh))]
    const lg: Leg = { Hp, K, A, rot: 0 }
    // the bar's path from the shoulder, along the trunk: front of the shoulders -> past the face -> overhead
    const q = p.pr, w0 = (1 - q) * (1 - q), w1 = 2 * q * (1 - q), w2 = q * q
    const up = w0 * 3 + w1 * 30 + w2 * 55.6, fw = w0 * 10 + w1 * 15 + w2 * -1
    const make = (b: number) => {
      const T = add(Hp, dir(b), L.trunk)
      const B = add(add(T, dir(b), up), dir(b + 90), fw)
      const a = arm(T, B)
      const j: Joints = { Hp, T, N: head(T, b * 0.6 - 16 * Math.sin(Math.PI * q)), leg: lg, legF: shiftLeg(lg), arm: a, armF: shiftArm(a) }
      return { j, B }
    }
    const b = bisect((x) => {
      const { j, B } = make(x)
      return com(j, [[B, 0.5]])[0] - MIDFOOT
    }, -20, 70)
    const { j, B } = make(b)
    j.back = GROUND +
      `<circle cx="${f1(B[0])}" cy="${f1(B[1])}" r="22" fill="var(--surface-2)" stroke="var(--sk-iron)" stroke-width="3"/>` +
      `<circle cx="${f1(B[0])}" cy="${f1(B[1])}" r="12" fill="none" stroke="var(--sk-iron)" stroke-width="1.2" opacity=".6"/>`
    j.front = `<circle cx="${f1(B[0])}" cy="${f1(B[1])}" r="3.4" fill="var(--sk-iron)" stroke="var(--surface)" stroke-width="1.2"/>`
    return j
  },
}

// 4) Burpees: squat with the hands down -> jump the feet back to a plank -> push-up -> back -> jump up
const HANDS: Pt = [32, -2.6]
const BODY = LEG - 0.4 + L.trunk // the straight body from ankle to shoulder
/** The plank: body straight from ankles to shoulders, sloped so the tips of the toes touch the ground. */
function plankAt(S: Pt) {
  const ankle = (alpha: number) => add(S, [-Math.cos(rad(alpha)), Math.sin(rad(alpha))], BODY)
  const alpha = bisect((a) => ankle(a)[1] + toeTip(90 - a)[1], 0, 60)
  return { A: ankle(alpha), rot: 90 - alpha }
}
const PL = plankAt([HANDS[0], HANDS[1] - ARM + 0.6])
// the bottom of the push-up: shoulders 17 cm off the floor, the body turns about the toes
const PU_S: Pt = (() => {
  const y = -17, dy = PL.A[1] - y
  return [PL.A[0] + Math.sqrt(BODY * BODY - dy * dy), y]
})()
function lineFrame(S: Pt, extra: Params = {}) {
  const u = unit(sub(S, PL.A)), Hp = add(PL.A, u, LEG - 0.4)
  return { hx: Hp[0], hy: Hp[1], tr: angOf(u), h: angOf(u) + 4, ax: PL.A[0], ay: PL.A[1], rt: PL.rot, wx: HANDS[0], wy: HANDS[1], as: 1, ...extra }
}
const STAND = { hx: -1.5, hy: -89.6, tr: 3, h: 0, ax: 0, ay: -L.ankle, rt: 0, wx: 3, wy: -84, as: 1 }
const CROUCH = { hx: -8, hy: -40, tr: 64, h: 70, ax: 0, ay: -L.ankle, rt: 0, wx: HANDS[0], wy: HANDS[1], as: 1 }
const PLANK = lineFrame(add(HANDS, [0, -ARM + 0.6]))
const BOTTOM = lineFrame(PU_S, { as: 0.62 })
const JUMP = { hx: 0, hy: -106, tr: 0, h: -4, ax: 2, ay: -L.ankle - 15, rt: 28, wx: 6, wy: -212, as: 1 }
const burpees: Sketch = {
  view: '-120 -230 190 236',
  lit: ['quads', 'glutes', 'pecs'],
  still: 2,
  frames: [
    { d: 250, ...STAND },
    { d: 450, ...CROUCH },
    { d: 330, ...PLANK, arc: 8 },
    { d: 450, ...BOTTOM },
    { d: 420, ...PLANK },
    { d: 330, ...CROUCH, arc: 8 },
    { d: 330, ...JUMP },
    { d: 300, ...STAND },
  ],
  build(p) {
    const Hp: Pt = [p.hx, p.hy], T = add(Hp, dir(p.tr), L.trunk)
    const lg = leg(Hp, [p.ax, p.ay - p.arc], p.rt)
    const a = arm(T, [p.wx, p.wy], p.as)
    return { Hp, T, N: head(T, p.h), leg: lg, legF: shiftLeg(lg), arm: a, armF: shiftArm(a), flatHand: p.wy > -12, back: GROUND }
  },
}

// 5) Dead hang: from a loose hang (shoulders at the ears) the shoulders pull down and the body rises a few cm
const deadHang: Sketch = {
  view: '-80 -226 160 232',
  lit: ['forearm', 'lats'],
  still: 2,
  frames: [
    { d: 1200, tr: 0, th: 180, sh: 181, el: 7 },
    { d: 800, tr: 0, th: 180, sh: 181, el: 0 },
    { d: 1600, tr: 0, th: 180, sh: 181, el: 0 },
    { d: 800, tr: 0, th: 180, sh: 181, el: 7 },
  ],
  build: hang,
}

// 6) Pull-up, for the pull to refresh: from a hang the body rises until the chin is over the bar, knees a little bent
export const pullUp: Sketch = {
  view: '-44 -232 88 236',
  lit: [],
  still: 1,
  frames: [
    // a repetition starts and ends hanging, so a loop of them can stop at any whole one
    { d: 450, tr: 4, th: 166, sh: 196, el: 0, up: ARM * 0.76 },
    { d: 450, tr: 0, th: 178, sh: 184, el: 0, up: 0 },
  ],
  build: hang,
}

const BY_NAME: Record<string, Sketch> = {
  'Bulharský drep': bulgarian,
  'Zdvihy kolien vo visu': kneeRaise,
  Thruster: thruster,
  Burpees: burpees,
  'Visenie na hrazde': deadHang,
}

/** The drawn animation of a starter exercise by the name it is stored under, or null when it has none. */
export function exerciseSketch(name: string | undefined): Sketch | null {
  return (name && BY_NAME[name]) || null
}

/** Still poses for empty screens: which drawn exercise, which of its key frames, and a box around the figure. */
export const POSES = {
  stand: { sketch: burpees, frame: 0, view: '-34 -196 80 202' },
  jump: { sketch: burpees, frame: 6, view: '-40 -232 86 246' },
  crouch: { sketch: burpees, frame: 1, view: '-30 -112 86 118' },
  hang: { sketch: deadHang, frame: 1, view: '-44 -224 88 236' },
} as const
export type PoseName = keyof typeof POSES
