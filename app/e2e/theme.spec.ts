import { expect, expectAccessible, test } from './fixtures'

const theme = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.dataset.theme ?? '')

test('dark is the default; light can be chosen, says it is saved, sticks after a reload, and passes the scan', { tag: '@safari' }, async ({ page }) => {
  await page.goto('/#/profile/settings')
  await expect(page.getByRole('heading', { name: 'Nastavenia', level: 1 })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Tmavý' })).toBeChecked()
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(23, 24, 25)')

  await page.getByRole('radio', { name: 'Svetlý' }).click()
  await expect(page.getByRole('radio', { name: 'Svetlý' })).toBeChecked()
  await expect(page.getByRole('status').filter({ hasText: 'Uložené' })).toBeVisible()
  expect(await theme(page)).toBe('light')
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(242, 244, 247)')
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

test('Molten Orange can be chosen in the settings, works with dark and light, sticks, and passes the scan', async ({ page }) => {
  const palette = () => page.evaluate(() => document.documentElement.dataset.palette ?? 'lime')
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  await page.goto('/#/profile/settings')
  await expect(page.getByRole('radio', { name: 'Limetka' })).toBeChecked()
  await page.getByRole('radio', { name: 'Oranžová' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Uložené' })).toBeVisible()
  expect(await palette()).toBe('orange')
  expect(await bg()).toBe('rgb(23, 24, 25)')
  const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())
  expect(accent).toBe('#ff5700')
  await page.waitForTimeout(300)
  await expectAccessible(page)

  await page.getByRole('radio', { name: 'Svetlý' }).click()
  await expect.poll(bg).toBe('rgb(245, 245, 247)')
  await page.waitForTimeout(300)
  for (const path of ['/#/profile/settings', '/#/', '/#/history', '/#/clients', '/#/profile']) {
    await page.goto(path)
    await page.waitForTimeout(350)
    await expectAccessible(page)
  }

  await page.reload()
  expect(await palette()).toBe('orange')
  await page.goto('/#/profile/settings')
  await page.getByRole('radio', { name: 'Limetka' }).click()
  expect(await palette()).toBe('lime')
  await page.getByRole('radio', { name: 'Tmavý' }).click()
  expect(await bg()).toBe('rgb(23, 24, 25)')
})
