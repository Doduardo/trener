import { expect, test } from './fixtures'

test('Enter in a set field moves on: weight, reps, then the next set', { tag: '@safari' }, async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('drep s činkou')
  await page.getByRole('checkbox', { name: /Drep s činkou/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  await page.getByRole('button', { name: /Pridať sériu/ }).first().click()
  await expect(page.getByRole('textbox', { name: /^Váha, Séria 2/ }).first()).toBeVisible()

  const weight1 = page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first()
  await weight1.fill('60')
  await weight1.press('Enter')
  await expect(page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first()).toBeFocused()
  await page.keyboard.type('8')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('textbox', { name: /^Váha, Séria 2/ }).first()).toBeFocused()
})
