import { describe, expect, it } from 'vitest'
import { exerciseImages } from '../../data/exerciseImages'
import { STARTER_EXERCISES } from '../../data/seed'
import { exerciseSketch } from './exercises'
import { cycleMs, figureSvg, framePose, L, sample, toeTip, type Joints, type Pt } from './figure'

const dist = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1])
const points = (j: Joints): Pt[] => [j.Hp, j.T, j.N, ...[j.leg, j.legF].flatMap((g) => [g.Hp, g.K, g.A]), ...[j.arm, j.armF].flatMap((g) => [g.S, g.E, g.W])]
const SKETCHED = ['Bulharský drep', 'Zdvihy kolien vo visu', 'Thruster', 'Burpees', 'Visenie na hrazde']

describe('exercise drawings', () => {
  it('every starter exercise has a photo or a drawing, never both', () => {
    for (const [name] of STARTER_EXERCISES) expect(!!exerciseImages(name) !== !!exerciseSketch(name), name).toBe(true)
  })

  it('a custom exercise has no drawing', () => {
    expect(exerciseSketch('Môj cvik')).toBeNull()
    expect(exerciseSketch(undefined)).toBeNull()
  })

  it('keeps the bones their length and the body above the floor through the whole movement', () => {
    for (const name of SKETCHED) {
      const s = exerciseSketch(name)!
      for (let ms = 0; ms < cycleMs(s); ms += 40) {
        const j = s.build(sample(s, ms))
        for (const p of points(j)) expect(Number.isFinite(p[0]) && Number.isFinite(p[1]), name).toBe(true)
        expect(dist(j.leg.Hp, j.leg.K), name).toBeCloseTo(L.thigh, 1)
        expect(dist(j.leg.K, j.leg.A), name).toBeCloseTo(L.shin, 1)
        expect(dist(j.Hp, j.T), name).toBeCloseTo(L.trunk, 1)
        // the toes never go through the floor
        expect(j.leg.A[1] + toeTip(j.leg.rot)[1], `${name} @${ms}`).toBeLessThan(1)
      }
    }
  })

  it('in the burpee plank the toes and the hands rest on the floor', () => {
    const s = exerciseSketch('Burpees')!
    const j = s.build(framePose(s, 2))
    expect(Math.abs(j.leg.A[1] + toeTip(j.leg.rot)[1])).toBeLessThan(0.5)
    expect(Math.abs(j.arm.W[1])).toBeLessThan(4)
  })

  it('a hanging body has its centre of mass under the bar', () => {
    const s = exerciseSketch('Zdvihy kolien vo visu')!
    const top = s.build(framePose(s, 2))
    // the knees come up in front, so the trunk swings back behind the bar
    expect(top.Hp[0]).toBeLessThan(top.arm.W[0])
    expect(top.leg.K[0]).toBeGreaterThan(top.arm.W[0])
  })

  it('draws the worked muscles', () => {
    const s = exerciseSketch('Thruster')!
    const svg = figureSvg(s.build(framePose(s, 1)), s.lit)
    expect(svg.match(/var\(--accent\)/g)?.length).toBeGreaterThanOrEqual(4)
  })
})
