import { expect, test } from './fixtures'

// iOS 26 sometimes leaves the visible part of the page shifted after the keyboard closes, and everything fixed to the
// bottom edge then hangs up the screen. No engine here does it by itself, so the shift is made up.
test('the bottom bar stays at the visible bottom edge when iOS leaves the page shifted after typing', { tag: '@safari' }, async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'only iOS has this bug')
  await page.addInitScript(() => {
    const vv = Object.assign(new EventTarget(), { offsetTop: 0, height: innerHeight, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    ;(window as unknown as { __vv: (v: object) => void }).__vv = (v) => {
      Object.assign(vv, v)
      vv.dispatchEvent(new Event('resize'))
    }
  })
  await page.goto('/#/training')
  const nav = page.getByRole('navigation', { name: 'Hlavná navigácia' }).first()
  await expect(nav).toBeVisible()
  const full = await page.evaluate(() => { const p = document.createElement('div'); p.style.cssText = 'position:fixed;bottom:0'; document.body.append(p); const b = p.getBoundingClientRect().bottom; p.remove(); return b })
  const set = (v: object) => page.evaluate((x) => (window as unknown as { __vv: (v: object) => void }).__vv(x), v)
  await set({ offsetTop: 0, height: full })
  const y = async () => Math.round((await nav.boundingBox())!.y)
  const home = await y()

  await set({ offsetTop: 90 }) // left shifted: the bar moves down to the real edge
  await expect.poll(y).toBe(home + 90)
  await set({ offsetTop: 0 }) // lined up again
  await expect.poll(y).toBe(home)
  await set({ offsetTop: 40, height: full - 340 }) // the keyboard is open: nothing is moved over the field
  await page.waitForTimeout(400)
  expect(await y()).toBe(home)
  await set({ offsetTop: 90, height: full / 2, scale: 2 }) // zoomed in by hand
  await page.waitForTimeout(400)
  expect(await y()).toBe(home)
})
