import { expect, test } from './fixtures'

test('an exercise with weight and time: a set with only the weight can be ticked, and the screen can stay off', async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByRole('button', { name: 'Vlastný' }).click()
  const form = page.getByRole('form').or(page.locator('form')).last()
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
