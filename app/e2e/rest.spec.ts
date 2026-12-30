import { expect, test } from './fixtures'

test('when the rest is over the phone beeps and vibrates, and the bar goes away without a word', { tag: '@safari' }, async ({ page }) => {
  // Count what the app asks the device for: beeps (oscillators) and vibration
  await page.addInitScript(() => {
    const w = window as unknown as { __beeps: number; __vibrations: number[][]; __hasAudio: boolean }
    w.__beeps = 0
    w.__vibrations = []
    // The WebKit build used for the iPhone tests on this machine has no Web Audio at all
    w.__hasAudio = typeof AudioContext !== 'undefined'
    if (w.__hasAudio) {
      const create = AudioContext.prototype.createOscillator
      AudioContext.prototype.createOscillator = function () {
        w.__beeps++
        return create.call(this)
      }
    }
    navigator.vibrate = (p) => (w.__vibrations.push(Array.isArray(p) ? p : [p]), true)
  })
  await page.goto('/#/profile/settings')
  await page.getByLabel('Oddych medzi sériami').fill('0:10')
  await page.getByLabel('Oddych medzi sériami').blur()

  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('drep s činkou')
  await page.getByRole('checkbox', { name: /Drep s činkou/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()

  await page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first().fill('60')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('8')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()

  // the rest starts: a countdown, and no sound yet
  const bar = page.getByRole('timer', { name: 'Časovač oddychu' })
  await expect(bar).toBeVisible()
  await expect(bar).toContainText(/0:\d\d/)
  expect(await page.evaluate(() => (window as unknown as { __beeps: number }).__beeps)).toBe(0)

  // when it ends: two beeps, a light tap with each of the last seconds, one vibration pattern, and the bar goes away
  await expect(bar).toHaveCount(0, { timeout: 15000 })
  await expect(page.getByText('Oddych skončil')).toHaveCount(0)
  if (await page.evaluate(() => (window as unknown as { __hasAudio: boolean }).__hasAudio)) {
    await expect.poll(() => page.evaluate(() => (window as unknown as { __beeps: number }).__beeps)).toBe(2)
  }
  const vib = await page.evaluate(() => (window as unknown as { __vibrations: number[][] }).__vibrations)
  const taps = vib.filter((p) => p.length === 1 && p[0] === 15)
  expect(taps.length).toBeGreaterThan(0)
  expect(taps.length).toBeLessThanOrEqual(3)
  expect(vib.filter((p) => !taps.includes(p))).toEqual([[200, 100, 200]])
})
