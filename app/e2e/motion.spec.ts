import { expect, test } from './fixtures'

// The rest of the suite runs with reduced motion so scans and clicks never meet a half-faded screen.
test.use({ reducedMotion: 'no-preference' })

test('screens fade in, sheets slide up and a finished set pops', async ({ page }) => {
  await page.goto('/#/training')
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('*')].some((el) => getComputedStyle(el).animationName === 'forge-fade'))).toBe(true)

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

test('opening a screen slides in from the right, going back from the left, a tab only fades', async ({ page }) => {
  const kind = () => page.evaluate(() => document.querySelector('main')?.parentElement?.className)
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.getByRole('link', { name: 'Pridať cvik' }).click()
  await expect.poll(kind).toBe('page-push')
  await page.goBack()
  await expect.poll(kind).toBe('page-back')
  await page.getByRole('button', { name: 'Profil' }).click()
  await expect.poll(kind).toBe('page-fade')
})

test('a sheet can be pulled down by its handle', async ({ page }) => {
  await page.goto('/#/exercises')
  await page.getByRole('button', { name: 'Vlastný' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(400) // let it finish sliding up
  const box = (await sheet.boundingBox())!
  await page.mouse.move(195, box.y + 12)
  await page.mouse.down()
  await page.mouse.move(195, box.y + 200, { steps: 6 })
  await page.mouse.up()
  await expect(sheet).toHaveCount(0)
})
