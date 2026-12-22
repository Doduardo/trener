import { expect, test } from './fixtures'

import type { Page } from '@playwright/test'

/** Opens the form of a new exercise; a tap that lands before the screen is ready is repeated. */
async function openNewExercise(page: Page) {
  const form = page.locator('form').last()
  const name = form.getByLabel('Názov', { exact: true })
  await expect(async () => {
    if (!(await name.isVisible())) await page.getByRole('button', { name: 'Vlastný' }).click()
    await expect(name).toBeVisible({ timeout: 2000 })
  }).toPass({ timeout: 20_000 })
  return form
}

test('an exercise with weight and time: a set with only the weight can be ticked, and the screen can stay off', async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  const form = await openNewExercise(page)
  await form.getByLabel('Názov', { exact: true }).fill('Sane')
  await form.getByRole('radio', { name: /Váha a čas/ }).check()
  await form.getByRole('button', { name: 'Vytvoriť cvik' }).click()
  await page.getByLabel('Hľadať cvik').fill('Sane')
  await page.getByRole('checkbox', { name: /Sane/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()

  await page.getByLabel(/^Váha, .*kg/).first().fill('80')
  await page.getByLabel(/^Váha, .*kg/).first().blur()
  await page.getByRole('checkbox', { name: /^Hotovo/ }).first().click()
  await expect(page.getByRole('checkbox', { name: /^Hotovo/ }).first()).toBeChecked()
  await page.screenshot({ path: 'test-results/weight-time.png' })
})

test('the screen-on setting is saved and can be turned off', async ({ page }) => {
  await page.goto('/#/profile/settings')
  const box = page.getByRole('checkbox', { name: /Nechať displej zobudený počas tréningu/ })
  await expect(box).toBeChecked()
  await box.click()
  await expect(box).not.toBeChecked()
  await page.reload()
  await expect(page.getByRole('checkbox', { name: /Nechať displej zobudený počas tréningu/ })).not.toBeChecked()
})

test('back from the detail of an exercise lands on that exercise, not at the top of the workout', async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('tlak')
  const boxes = page.getByRole('checkbox', { name: /Tlak/ })
  for (let i = 0; i < 6; i++) await boxes.nth(i).check()
  await page.getByRole('button', { name: /^Pridať \(6\)/ }).click()

  const details = page.getByRole('button', { name: /^Detail cviku, / })
  await expect(details).toHaveCount(6)
  await details.nth(4).scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 150))
  const before = await details.nth(4).boundingBox()
  expect((await page.evaluate(() => window.scrollY))).toBeGreaterThan(300)

  await details.nth(4).click()
  await expect(page).toHaveURL(/#\/exercises\/[^/]+\?/)
  await page.getByRole('button', { name: /Späť/ }).first().click()
  await expect(details).toHaveCount(6)
  await expect.poll(async () => Math.round((await details.nth(4).boundingBox())!.y)).toBe(Math.round(before!.y))
})

test('a set of a finished workout can be changed: adding a weight to yesterday\'s sled', async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  const form = await openNewExercise(page)
  await form.getByLabel('Názov', { exact: true }).fill('Sane')
  await form.getByRole('radio', { name: /Váha a čas/ }).check()
  await form.getByRole('button', { name: 'Vytvoriť cvik' }).click()
  await page.getByLabel('Hľadať cvik').fill('Sane')
  await page.getByRole('checkbox', { name: /Sane/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  await page.getByLabel(/^Čas, /).first().fill('45')
  await page.getByLabel(/^Čas, /).first().blur()
  await page.getByRole('checkbox', { name: /^Hotovo/ }).first().click()
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()

  // saving ends on the history screen
  await expect(page.getByRole('heading', { name: 'História', level: 1 })).toBeVisible({ timeout: 15_000 })
  await page.getByRole('link', { name: /tréning/i }).first().click()
  await expect(page.getByRole('button', { name: /^Upraviť sériu 1 z cviku/ })).toBeVisible()
  await page.getByRole('button', { name: /^Upraviť sériu 1 z cviku/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^Váha/).fill('40')
  await dialog.getByRole('button', { name: 'Uložiť zmeny' }).click()
  await expect(page.getByRole('button', { name: /^Upraviť sériu 1 z cviku/ })).toContainText('40 kg · 0:45')
  // a forgotten set can be added afterwards
  await page.getByRole('button', { name: 'Pridať sériu' }).click()
  const add = page.getByRole('dialog')
  await add.getByLabel(/^Váha/).fill('50')
  await add.getByLabel('Čas').fill('1:00')
  await add.getByRole('button', { name: 'Uložiť zmeny' }).click()
  await expect(page.getByRole('button', { name: /^Upraviť sériu 2 z cviku/ })).toContainText('50 kg · 1:00')
  // and a forgotten exercise
  await page.getByRole('button', { name: 'Pridať cvik' }).click()
  await page.getByLabel('Hľadať cvik').fill('drep s činkou')
  await page.getByRole('checkbox', { name: /Drep s činkou/ }).first().check()
  await page.getByRole('button', { name: /^Pridať/ }).last().click()
  const first = page.getByRole('dialog')
  await first.getByLabel(/^Váha/).fill('100')
  await first.getByLabel('Opakovania').fill('5')
  await first.getByRole('button', { name: 'Uložiť zmeny' }).click()
  await expect(page.getByText('2 cviky')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Upraviť sériu 1 z cviku Drep/ })).toContainText('100×5')
  await page.screenshot({ path: 'test-results/past-set.png' })
})

async function workoutWithSix(page: import('@playwright/test').Page) {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('tlak')
  const boxes = page.getByRole('checkbox', { name: /Tlak/ })
  for (let i = 0; i < 6; i++) await boxes.nth(i).check()
  await page.getByRole('button', { name: /^Pridať \(6\)/ }).click()
  const details = page.getByRole('button', { name: /^Detail cviku, / })
  await expect(details).toHaveCount(6)
  return details
}

test('back from replacing an exercise, from finishing, and from adding one: the workout is where it was', async ({ page }) => {
  const details = await workoutWithSix(page)
  const inView = async (i: number) => {
    const b = await details.nth(i).boundingBox()
    const h = page.viewportSize()!.height
    return !!b && b.y > 0 && b.y + b.height < h
  }

  // replace the 5th exercise: it stays where it was
  await details.nth(4).scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 120))
  const before = await details.nth(4).boundingBox()
  await page.getByRole('button', { name: /^Možnosti, / }).nth(4).click()
  await page.getByRole('button', { name: 'Nahradiť cvik' }).click()
  await page.getByLabel('Hľadať cvik').fill('drep s činkou')
  await page.getByRole('checkbox', { name: /Drep s činkou/ }).first().check()
  await page.getByRole('button', { name: /^Nahradiť/ }).last().click()
  await expect(details).toHaveCount(6)
  await expect.poll(async () => Math.round((await details.nth(4).boundingBox())!.y)).toBe(Math.round(before!.y))

  // finish and go back: same place
  await page.evaluate(() => window.scrollTo(0, 400))
  const y = await page.evaluate(() => window.scrollY)
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByRole('button', { name: 'Späť do tréningu' }).click()
  await expect(details).toHaveCount(6)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y)

  // add an exercise from the bottom: the new one is on the screen
  await page.getByRole('link', { name: /^Pridať cvik/ }).click()
  await page.getByLabel('Hľadať cvik').fill('rozpažovanie')
  await page.getByRole('checkbox', { name: /Rozpažovanie/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  await expect(details).toHaveCount(7)
  await expect.poll(() => inView(6)).toBe(true)

  // an exercise picked but cancelled: the workout is where it was
  const link = page.getByRole('link', { name: /^Pridať cvik/ })
  await link.scrollIntoViewIfNeeded()
  const y2 = await page.evaluate(() => window.scrollY)
  await link.click()
  await page.goBack()
  await expect(details).toHaveCount(7)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y2)
})

test('with a sheet open the screen behind it does not scroll', { tag: '@safari' }, async ({ page, browserName }) => {
  const details = await workoutWithSix(page)
  await details.nth(4).scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 100))
  await page.getByRole('button', { name: /^Možnosti, / }).nth(4).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const y = await page.evaluate(() => window.scrollY)
  const lock = await page.evaluate(() => getComputedStyle(document.documentElement).overflow)
  expect(lock).toBe('hidden')
  // a wheel over the dimmed page and one over the sheet itself (mobile WebKit has no mouse wheel)
  if (browserName === 'chromium') {
    await page.mouse.move(100, 60)
    await page.mouse.wheel(0, 600)
    const sheet = (await page.getByRole('dialog').boundingBox())!
    await page.mouse.move(sheet.x + 100, sheet.y + 40)
    await page.mouse.wheel(0, -600)
    await page.waitForTimeout(300)
  }
  expect(await page.evaluate(() => window.scrollY)).toBe(y)
  // closed again: the page scrolls as before
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('visible')
})
