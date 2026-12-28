import type { Page } from '@playwright/test'
import { expect, expectAccessible, test } from './fixtures'

async function pick(page: Page, name: string) {
  await page.getByLabel('Hľadať cvik').fill(name)
  await page.getByRole('checkbox', { name: new RegExp('^' + name, 'i') }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
}

async function start(page: Page) {
  await page.goto('/#/training')
  await page.getByRole('link', { name: /Nohy A/ }).first().click()
  await page.getByRole('button', { name: 'Spustiť tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
}

test('exercises changed in a workout go to the routine only when asked, and sets offer the last numbers', { tag: '@safari' }, async ({ page }) => {
  await page.goto('/#/routines/new')
  await page.getByLabel('Názov rutiny').fill('Nohy A')
  await page.getByRole('button', { name: /Pridať cvik/ }).click()
  await pick(page, 'Drep s činkou')
  await page.getByRole('button', { name: 'Uložiť' }).click()
  await expect(page).toHaveURL(/#\/training$/)

  await start(page)
  await page.getByRole('textbox', { name: /^Váha, Séria 1/ }).fill('62.5')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).fill('9')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).click()
  await page.getByRole('link', { name: 'Pridať cvik' }).click()
  await pick(page, 'Kliky')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).last().fill('12')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).last().click()
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()

  const sheet = page.getByRole('dialog', { name: 'Uložiť zmeny aj do rutiny?' })
  await expect(sheet.getByText('Kliky')).toBeVisible()
  await expect(sheet.getByText('Odobraté')).toHaveCount(0)
  await expectAccessible(page)
  await page.screenshot({ path: 'test-results/routine-change.png' })
  // closing the question saves nothing yet
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await expect(page).toHaveURL(/#\/workout\/finish$/)
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await sheet.getByRole('button', { name: 'Uložiť do rutiny' }).click()
  await expect(page).toHaveURL(/#\/history$/)

  // next time the added exercise is there, and the empty sets offer the last numbers
  await start(page)
  await expect(page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first()).toHaveAttribute('placeholder', /^62[.,]5$/)
  await expect(page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first()).toHaveAttribute('placeholder', '9')
  await expect(page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).last()).toHaveAttribute('placeholder', '12')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  // removed this time, but the routine stays as it was
  await page.getByRole('button', { name: /^Možnosti, Kliky/ }).click()
  await page.getByRole('button', { name: 'Odstrániť cvik' }).click()
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await expect(sheet.getByText('Odobraté')).toBeVisible()
  await sheet.getByRole('button', { name: 'Nechať rutinu bez zmeny' }).click()
  await expect(page).toHaveURL(/#\/history$/)

  // nothing changed: no question
  await start(page)
  await expect(page.getByRole('button', { name: /^Možnosti, Kliky/ })).toBeVisible()
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await expect(page).toHaveURL(/#\/history$/)
})
