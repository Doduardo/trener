import { describe, expect, it } from 'vitest'
import { exerciseGuide } from './exerciseGuides'
import { exerciseImages } from './exerciseImages'
import { STARTER_EXERCISES } from './seed'

describe('exercise how-tos and pictures', () => {
  it('every starter exercise has a how-to with steps', () => {
    for (const [name] of STARTER_EXERCISES) {
      const g = exerciseGuide(name)
      expect(g, name).not.toBeNull()
      expect(g!.steps.length, name).toBeGreaterThanOrEqual(2)
    }
  })
  it('a custom exercise has neither', () => {
    expect(exerciseGuide('Môj cvik')).toBeNull()
    expect(exerciseImages('Môj cvik')).toBeNull()
  })
  it('the pictures have two frames', () => {
    expect(exerciseImages('Plank')).toMatchObject({ statue: false })
  })
})
