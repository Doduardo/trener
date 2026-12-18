import { expect, expectAccessible, test } from './fixtures'

const screens: [string, string][] = [
  ['/#/', 'Prehľad'],
  ['/#/training', 'Tréning'],
  ['/#/history', 'História'],
  ['/#/clients', 'Klienti'],
  ['/#/profile', 'Profil'],
  ['/#/routines/manage', 'Priečinky a správa rutín'],
  ['/#/exercises', 'Cviky'],
]

test.describe('every main screen opens, has its heading and passes the accessibility scan', { tag: '@safari' }, () => {
  for (const [path, heading] of screens) {
    test(path, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: heading, level: 1 }).first()).toBeVisible()
      // The start button is dimmed until the profile has loaded; the scan must see the settled screen
      if (path === '/#/training') await expect(page.getByRole('button', { name: 'Začať prázdny tréning' })).toBeEnabled()
      await page.waitForTimeout(350)
      await expectAccessible(page)
    })
  }
})

test('an unknown address goes back home, and the install manifest is served', async ({ page, request }) => {
  await page.goto('/#/nonsense/here')
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  const res = await request.get('/manifest.webmanifest')
  expect(res.ok()).toBe(true)
  const m = await res.json()
  expect(m.display).toBe('standalone')
  expect(m.icons.length).toBeGreaterThan(0)
})

test('after the first visit the app opens with no network', { tag: '@safari' }, async ({ page, context }) => {
  await page.goto('/#/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  // wait until the worker controls the page, so the next load comes from its cache
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller != null)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Klienti' }).click()
  await expect(page.getByRole('heading', { name: 'Klienti', level: 1 })).toBeVisible()
})
