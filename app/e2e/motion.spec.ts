import { expect, test } from './fixtures'

// The rest of the suite runs with reduced motion so scans and clicks never meet a half-faded screen.
test.use({ reducedMotion: 'no-preference' })

test('screens fade in, sheets slide up and a finished set pops', async ({ page }) => {
  await page.goto('/#/training')
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('*')].some((el) => getComputedStyle(el).animationName === 'forge-page'))).toBe(true)

  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('kliky')
  await page.getByRole('checkbox', { name: /^Kliky/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()

  await page.getByRole('button', { name: /^Možnosti, Kliky/ }).click()
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('*')].some((el) => getComputedStyle(el).animationName === 'forge-sheet'))).toBe(true)
  await page.keyboard.press('Escape')

  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('10')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('*')].some((el) => getComputedStyle(el).animationName === 'forge-pop'))).toBe(true)
})
