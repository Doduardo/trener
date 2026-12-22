import { expect, expectAccessible, test } from './fixtures'

test.describe('a wide window', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('the tabs are a column on the left, the bottom bar is gone, and the panel on the right belongs to the screen', async ({ page }) => {
    await page.goto('/#/')
    await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
    const side = page.locator('aside[aria-label="Hlavná navigácia"]')
    await expect(side).toBeVisible()
    // the overview uses the whole width itself; it has no panel
    const context = page.locator('aside[aria-label="Súvislosti"]')
    await expect(context).toHaveCount(0)
    // the side column is on the left edge, and nothing is docked at the bottom
    const box = await side.boundingBox()
    expect(box?.x).toBe(0)
    expect(box?.height).toBeGreaterThan(800)
    await expect(page.locator('nav[aria-label="Hlavná navigácia"]')).toBeHidden()

    await side.getByRole('button', { name: 'Klienti' }).click()
    await expect(page.getByRole('heading', { name: 'Klienti', level: 1 })).toBeVisible()
    await expect(side.getByRole('button', { name: 'Klienti' })).toHaveAttribute('aria-current', 'page')
    await side.getByRole('button', { name: 'Tréning' }).click()
    await expect(context.getByRole('heading', { name: 'Naplánované' })).toBeVisible()
    await side.getByRole('button', { name: 'História' }).click()
    await expect(context.getByRole('heading', { name: 'Mesiac v číslach' })).toBeVisible()

    await page.waitForTimeout(350)
    await expectAccessible(page)
  })

  test('the main screens pass the accessibility scan, and nothing scrolls sideways', async ({ page }) => {
    for (const path of ['/#/training', '/#/history', '/#/clients', '/#/profile']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForTimeout(400)
      await expectAccessible(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
  })

  test('the content stays out from under the side column on every main screen', async ({ page }) => {
    for (const path of ['/#/', '/#/training', '/#/history', '/#/clients', '/#/profile']) {
      await page.goto(path)
      await page.waitForTimeout(200)
      const left = await page.locator('main').first().evaluate((el) => el.getBoundingClientRect().left)
      expect(left).toBeGreaterThanOrEqual(232)
    }
  })
})
