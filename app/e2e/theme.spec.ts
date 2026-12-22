import { expect, expectAccessible, test } from './fixtures'

const theme = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.dataset.theme ?? '')

test('dark is the default; light can be chosen, says it is saved, sticks after a reload, and passes the scan', { tag: '@safari' }, async ({ page }) => {
  await page.goto('/#/profile/settings')
  await expect(page.getByRole('heading', { name: 'Nastavenia', level: 1 })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Tmavý' })).toBeChecked()
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(20, 18, 16)')

  await page.getByRole('radio', { name: 'Svetlý' }).click()
  await expect(page.getByRole('radio', { name: 'Svetlý' })).toBeChecked()
  await expect(page.getByRole('status').filter({ hasText: 'Uložené' })).toBeVisible()
  expect(await theme(page)).toBe('light')
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(244, 239, 229)')
  await page.waitForTimeout(300)
  await expectAccessible(page)

  await page.reload()
  await expect(page.getByRole('radio', { name: 'Svetlý' })).toBeChecked()
  expect(await theme(page)).toBe('light')

  for (const path of ['/#/', '/#/history', '/#/clients', '/#/profile']) {
    await page.goto(path)
    await page.waitForTimeout(350)
    await expectAccessible(page)
  }

  await page.goto('/#/profile/settings')
  await page.getByRole('radio', { name: 'Tmavý' }).click()
  expect(await theme(page)).toBe('dark')
})

test('"match phone" follows the phone setting', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/#/profile/settings')
  await page.getByRole('radio', { name: 'Podľa telefónu' }).click()
  await expect.poll(() => theme(page)).toBe('light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => theme(page)).toBe('dark')
})

test('a colour scheme saved by an older version changes nothing: there is one brand palette', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('seria-palette', 'orange'))
  await page.goto('/#/profile/settings')
  await expect(page.getByRole('radio', { name: 'Tmavý' })).toBeChecked()
  await expect(page.getByRole('radiogroup', { name: 'Farebná schéma' })).toHaveCount(0)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())).toBe('#a53527')
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(20, 18, 16)')
})
