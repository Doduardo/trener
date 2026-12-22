import { expect, test } from 'vitest'
import { workoutTheme } from './sculpture'

test('the name decides when it says what the workout is, with or without diacritics', () => {
  expect(workoutTheme('Push A')).toBe('push')
  expect(workoutTheme('Ťah a biceps')).toBe('pull')
  expect(workoutTheme('Nohy', ['Prsia'])).toBe('legs')
  expect(workoutTheme('Celé telo')).toBe('full')
  expect(workoutTheme('Silový deň')).toBe('strength')
  expect(workoutTheme('Regenerácia')).toBe('recovery')
})

test('otherwise the muscles decide, and a mix is the full body', () => {
  expect(workoutTheme('Tréning A', ['Chrbát', 'Biceps', 'Chrbát', 'Brucho'])).toBe('pull')
  expect(workoutTheme('Tréning A', ['Chrbát', 'Prsia', 'Lýtka'])).toBe('full')
  expect(workoutTheme('Tréning A')).toBe('full')
})
