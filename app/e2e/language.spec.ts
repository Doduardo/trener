import { expect, expectAccessible, test } from './fixtures'

test('the language can be switched in settings, it sticks after a reload, and switches back', async ({ page }) => {
  await page.goto('/#/profile/settings')
  await expect(page.getByRole('heading', { name: 'Jednotky a tréning', level: 1 })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Slovensky' })).toBeChecked()

  await page.getByRole('radio', { name: 'English' }).click()
  await expect(page.getByRole('heading', { name: 'Units and training', level: 1 })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'English' })).toBeChecked()
  await expect(page.getByRole('link', { name: 'Overview' })).toHaveCount(0) // tabs are buttons
  await expect(page.getByRole('button', { name: 'Overview' })).toBeVisible()
  await page.waitForTimeout(300)
  await expectAccessible(page)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Units and training', level: 1 })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en')

  await page.getByRole('radio', { name: 'Slovensky' }).click()
  await expect(page.getByRole('heading', { name: 'Jednotky a tréning', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Prehľad' })).toBeVisible()
})

test('in English the built-in exercises have English names, and search finds either name', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('seria-language', 'en'))
  await page.goto('/#/exercises')
  await page.getByLabel('Search exercises').fill('bench press')
  await expect(page.getByText('Bench press', { exact: true })).toBeVisible()
  await expect(page.getByText('Chest · Barbell').first()).toBeVisible()
  await page.getByLabel('Search exercises').fill('lavičke')
  await expect(page.getByText('Bench press', { exact: true })).toBeVisible()
  await page.waitForTimeout(300)
  await expectAccessible(page)
})

test('dates, money and plurals follow the language', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('seria-language', 'en'))
  await page.goto('/#/clients')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByLabel('Name', { exact: true }).fill('Ann Test')
  await page.getByLabel('Price per workout (€)').fill('22.50')
  await page.getByRole('dialog').getByRole('button', { name: 'Add client' }).click()
  await expect(page.getByRole('heading', { name: 'Ann Test', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: /Payment/ }).first().click()
  await page.getByLabel(/Amount/).fill('45')
  await page.getByRole('button', { name: 'Add payment' }).click()
  await expect(page.getByText(/€45/).first()).toBeVisible()
  await expect(page.getByText(/2 workouts/).first()).toBeVisible()
})

test('the built-in "Ja" client is "Me" in English', async ({ page }) => {
  await page.goto('/#/clients')
  await expect(page.getByText('Ja (tvoj tréning)')).toBeVisible()
  await page.addInitScript(() => localStorage.setItem('seria-language', 'en'))
  await page.reload()
  await expect(page.getByText('Me (your training)')).toBeVisible()
})
