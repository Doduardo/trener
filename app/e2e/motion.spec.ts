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
  // the workout screen itself came in as page-push, so wait until the new screen is drawn before going back
  await expect(page.getByLabel('Hľadať cvik')).toBeVisible()
  await expect.poll(kind).toBe('page-push')
  await page.goBack()
  await expect(page).toHaveURL(/#\/workout$/)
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

test('a finished set lights its row and fills its segment, a new set comes in, a refused set shakes', async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('kliky')
  await page.getByRole('checkbox', { name: /^Kliky/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  const rows = page.locator('.set-row')
  await expect(rows).toHaveCount(1) // the first draw of the screen animates nothing
  await expect(page.locator('.set-enter')).toHaveCount(0)

  // finishing a set without reps is refused: the field is marked and gets a 180 ms nudge
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect(page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first()).toHaveAttribute('aria-invalid', 'true')

  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('10')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect(rows.first()).toHaveAttribute('data-done', 'true')
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('*')].some((el) => getComputedStyle(el, '::after').animationName === 'forge-ring'))).toBe(true)
  await expect(page.locator('.segs > i.on')).toHaveCount(1)

  await page.getByRole('button', { name: /^Pridať sériu/ }).first().click()
  await expect(rows).toHaveCount(2)
  await expect(page.locator('.set-enter')).toHaveCount(1)
})
