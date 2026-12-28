import { expect, test } from './fixtures'

// The rest of the suite runs with reduced motion so scans and clicks never meet a half-faded screen.
test.use({ reducedMotion: 'no-preference' })

test('screens fade in, sheets slide up and a finished set pops', async ({ page }) => {
  await page.goto('/#/training')
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('*')].some((el) => getComputedStyle(el).animationName === 'app-fade'))).toBe(true)

  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('kliky')
  await page.getByRole('checkbox', { name: /^Kliky/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()

  await page.getByRole('button', { name: /^Možnosti, Kliky/ }).click()
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('*')].some((el) => getComputedStyle(el).animationName === 'app-sheet'))).toBe(true)
  await page.keyboard.press('Escape')

  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('10')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('*')].some((el) => getComputedStyle(el).animationName === 'app-pop'))).toBe(true)
})

test('opening a screen covers the old one, going back uncovers it, a tab slides in the order of the bar', async ({ page }) => {
  // the screen itself, not the copy of the old one playing out over or under it
  const kind = () => page.evaluate(() => {
    const main = [...document.querySelectorAll('main')].find((m) => !m.closest('.page-ghost'))
    return (main?.closest('[data-page]') ?? main)?.parentElement?.className
  })
  const ghosts = page.locator('.page-ghost')
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await expect(ghosts).toHaveCount(0)
  await page.getByRole('link', { name: 'Pridať cvik' }).click()
  // the new screen slides over a copy of the old one, which goes once the slide is done; then the screen is an ordinary one
  await expect(ghosts).toHaveCount(1)
  await expect(ghosts).toHaveAttribute('aria-hidden', 'true')
  await expect(page.getByLabel('Hľadať cvik')).toBeVisible()
  await expect(ghosts).toHaveCount(0)
  await expect.poll(kind).toBe('')
  await page.goBack()
  await expect(page).toHaveURL(/#\/workout$/)
  await expect.poll(kind).toBe('page-uncover')
  await expect(ghosts).toHaveCount(0)
  // Profil is right of Tréning in the bar: it comes from the right; Prehľad, left of it, from the left
  await page.getByRole('button', { name: 'Profil' }).click()
  await expect.poll(kind).toBe('page-tab-r')
  await page.getByRole('button', { name: 'Prehľad' }).click()
  await expect.poll(kind).toBe('page-tab-l')
  // nothing slid sideways out of the page: a phone would zoom out to show it
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth))
})

test('a sheet can be pulled down by its handle', { tag: '@safari' }, async ({ page }) => {
  await page.goto('/#/exercises')
  await page.getByRole('button', { name: 'Vlastný' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(400) // let it finish sliding up
  const box = (await sheet.boundingBox())!
  await page.mouse.move(195, box.y + 12)
  await page.mouse.down()
  // past a third of its height, so it closes however slowly the machine moves the mouse (a shorter pull needs a flick)
  await page.mouse.move(195, box.y + 12 + box.height * 0.5, { steps: 6 })
  await page.mouse.up()
  await expect(sheet).toHaveCount(0)
})

test('a sheet can be pulled down from its middle, a short pull springs back', { tag: '@safari' }, async ({ page }) => {
  await page.goto('/#/exercises')
  await page.getByRole('button', { name: 'Vlastný' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(400) // let it finish sliding up
  const title = (await sheet.getByRole('heading').first().boundingBox())!
  // a short pull from the title: the sheet comes back
  await page.mouse.move(title.x + 20, title.y + 8)
  await page.mouse.down()
  await page.mouse.move(title.x + 20, title.y + 48, { steps: 8 })
  await page.waitForTimeout(150) // slow, not a flick
  await page.mouse.move(title.x + 20, title.y + 49)
  await page.mouse.up()
  await page.waitForTimeout(500)
  await expect(sheet).toBeVisible()
  expect(await sheet.evaluate((d) => d.style.transform)).toBe('')
  // a long pull closes it
  await page.mouse.move(title.x + 20, title.y + 8)
  await page.mouse.down()
  await page.mouse.move(title.x + 20, title.y + 400, { steps: 8 })
  await page.mouse.up()
  await expect(sheet).toHaveCount(0)
})

test('exercises fly into the add button, which counts them as they land; a grip drags an exercise to a new place', async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('drep s činkou')
  await page.getByRole('checkbox', { name: /Drep s činkou/ }).first().click()
  await page.getByLabel('Hľadať cvik').fill('plank')
  await page.getByRole('checkbox', { name: /^Plank/ }).first().click()
  await page.getByLabel('Hľadať cvik').fill('kliky')
  await page.getByRole('checkbox', { name: /^Kliky/ }).first().click()
  await expect(page.getByRole('button', { name: /^Pridať \(3\)/ })).toBeVisible()
  // the squares are gone once they land
  await expect.poll(() => page.evaluate(() => [...document.body.children].filter((e) => (e as HTMLElement).style.zIndex === '30').length)).toBe(0)
  await page.getByRole('button', { name: /^Pridať \(3\)/ }).click()
  const names = () => page.getByRole('heading', { level: 3 }).allTextContents()
  await expect.poll(names).toEqual(['Drep s činkou', 'Plank', 'Kliky'])

  await page.getByRole('button', { name: /^Možnosti, Drep/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Zmeniť poradie cvikov' }).click()
  const rows = page.getByRole('dialog').locator('li[data-id]')
  await expect(rows).toHaveCount(3)
  await page.waitForTimeout(400)
  const grip = (await rows.first().locator('[data-no-sheet-drag]').boundingBox())!
  const step = (await rows.nth(1).boundingBox())!.y - (await rows.first().boundingBox())!.y
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
  await page.mouse.down()
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 + step * 2, { steps: 10 })
  await page.mouse.up()
  // dragging the grip moved the exercise, and did not pull the sheet down
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect.poll(names).toEqual(['Plank', 'Kliky', 'Drep s činkou'])
})

test('a finished set lights its row and fills its segment, a new set comes in, a refused set shakes', async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('kliky')
  await page.getByRole('checkbox', { name: /^Kliky/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  const rows = page.locator('.set-row')
  await expect(rows).toHaveCount(1) // the first draw of the screen animates nothing
  await expect(page.locator('.set-enter')).toHaveCount(0)

  // finishing a set without reps is refused: the field is marked and gets a 180 ms nudge
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect(page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first()).toHaveAttribute('aria-invalid', 'true')

  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('10')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect(rows.first()).toHaveAttribute('data-done', 'true')
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('*')].some((el) => getComputedStyle(el, '::after').animationName === 'app-ring'))).toBe(true)
  await expect(page.locator('.segs > i.on')).toHaveCount(1)

  await page.getByRole('button', { name: /^Pridať sériu/ }).first().click()
  await expect(rows).toHaveCount(2)
  await expect(page.locator('.set-unfold')).toHaveCount(1)
})

/** The indicator's box against the box of the element it should sit under, once it has settled. */
async function settledUnder(page: import('@playwright/test').Page, indicator: import('@playwright/test').Locator, target: import('@playwright/test').Locator) {
  await expect.poll(async () => {
    const [a, b] = [await indicator.boundingBox(), await target.boundingBox()]
    return a && b ? Math.round(Math.abs(a.x - b.x) + Math.abs(a.width - b.width)) : 99
  }, { timeout: 8000 }).toBeLessThanOrEqual(2) // a busy machine draws the glide late
}

/** Note every animation a tab panel starts: a 200 ms slide can be over before a check could look at it. */
async function recordSlides(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const w = window as unknown as { slid: string[] }
    w.slid = []
    const animate = Element.prototype.animate
    Element.prototype.animate = function (...args: Parameters<typeof animate>) {
      if (this.getAttribute('role') === 'tabpanel') w.slid.push(this.id)
      return animate.apply(this, args)
    }
  })
}
const slides = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { slid: string[] }).slid)

async function openClient(page: import('@playwright/test').Page, name: string) {
  await page.goto('/#/clients')
  await page.getByRole('button', { name: 'Pridať', exact: true }).click()
  await page.getByLabel('Meno').fill(name)
  await page.getByRole('dialog').getByRole('button', { name: 'Pridať klienta' }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}

test('switch: the selected background glides under the chosen option, and follows a resize', async ({ page }) => {
  await page.goto('/#/profile/settings')
  const group = page.getByRole('radiogroup', { name: 'Vzhľad aplikácie' })
  const pill = group.locator('[data-indicator]')
  await settledUnder(page, pill, group.getByRole('radio', { name: 'Tmavý' }))
  expect(await pill.evaluate((el) => el.getAnimations().length)).toBe(0) // in place at once on first paint
  await group.getByRole('radio', { name: 'Podľa telefónu' }).click()
  expect(await pill.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBeGreaterThan(0) // it travels
  await settledUnder(page, pill, group.getByRole('radio', { name: 'Podľa telefónu' }))
  await page.setViewportSize({ width: 1200, height: 800 })
  await settledUnder(page, pill, group.getByRole('radio', { name: 'Podľa telefónu' }))
})

test('tabs: the underline glides to the chosen tab and the content slides in', async ({ page }) => {
  await openClient(page, 'Klzák Test')
  const list = page.getByRole('tablist', { name: 'Sekcie klienta' })
  const line = list.locator('[data-indicator]')
  await settledUnder(page, line, list.getByRole('tab', { selected: true }))
  expect(await page.getByRole('tabpanel').evaluate((el) => el.getAnimations().length)).toBe(0) // no slide on first load
  await recordSlides(page)
  await list.getByRole('tab', { name: 'Platby' }).click()
  await expect.poll(() => slides(page)).toEqual(['panel-platby'])
  await settledUnder(page, line, list.getByRole('tab', { name: 'Platby' }))
})

test('a sheet opens with a small settle past its place', async ({ page }) => {
  await page.goto('/#/clients')
  await page.getByRole('button', { name: 'Pridať', exact: true }).click()
  const frames = await page.getByRole('dialog').evaluate((el) => el.getAnimations().flatMap((a) => (a.effect as KeyframeEffect).getKeyframes().map((k) => String(k.transform))))
  expect(frames.some((f) => f.includes('-6px'))).toBe(true)
})

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })
  test('tab content does not slide', { tag: '@safari' }, async ({ page }) => {
    await openClient(page, 'Pokoj Test')
    await recordSlides(page)
    await page.getByRole('tablist', { name: 'Sekcie klienta' }).getByRole('tab', { name: 'Platby' }).click()
    await expect(page.getByRole('tab', { name: 'Platby' })).toHaveAttribute('aria-selected', 'true')
    await page.waitForTimeout(300)
    expect(await slides(page)).toEqual([])
  })
})

test('"Uložené" sits just above the tab bar with a tick, then slides away', async ({ page }) => {
  await page.goto('/#/profile/settings')
  await page.getByRole('radio', { name: 'Svetlý' }).click()
  const note = page.getByRole('status').filter({ hasText: 'Uložené' }).locator('p')
  await expect(note).toBeVisible()
  await expect(note.locator('svg')).toHaveCount(1) // the tick
  await page.waitForTimeout(300)
  const [box, bar] = [await note.boundingBox(), await page.getByRole('navigation', { name: 'Hlavná navigácia' }).boundingBox()]
  expect(bar!.y - (box!.y + box!.height)).toBeGreaterThanOrEqual(4)
  expect(bar!.y - (box!.y + box!.height)).toBeLessThanOrEqual(20)
  expect(Math.abs(box!.x + box!.width / 2 - (bar!.x + bar!.width / 2))).toBeLessThanOrEqual(2) // centred over the bar
  // note every class the note wears until it goes: its 180 ms way out is too short to catch by looking
  await page.evaluate(() => {
    const w = window as unknown as { worn: string[] }
    w.worn = []
    new MutationObserver((list) => list.forEach((m) => w.worn.push((m.target as Element).className))).observe(document.body, { subtree: true, attributeFilter: ['class'] })
  })
  await expect(note).toHaveCount(0, { timeout: 4000 })
  expect((await page.evaluate(() => (window as unknown as { worn: string[] }).worn)).some((c) => String(c).includes('toast-out'))).toBe(true)
})

test('opening a workout from the history and going back never freezes the screen', { tag: '@safari' }, async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('kliky')
  await page.getByRole('checkbox', { name: /^Kliky/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('10')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await expect(page).toHaveURL(/#\/history$/)
  const card = page.locator('a[href*="#/history/"]').first()
  await expect(card).toBeVisible()
  await page.waitForTimeout(600) // the slide in from the finish screen

  // The browser draws nothing until the app says the new screen is ready, so that wait is what froze the page. It is
  // measured itself, not the frames: how fast those are drawn depends on the machine (CI has no graphics card).
  const heldFor = (selector: string) =>
    page.evaluate(async (sel) => {
      const start = document.startViewTransition
      if (!start) return null // no view transitions here: the ordinary screen change
      let held: Promise<number> | null = null
      document.startViewTransition = function (this: Document, update) {
        const flight = start.call(this, async () => {
          const t0 = performance.now()
          held = (async () => {
            await (update as () => Promise<void>)()
            return performance.now() - t0
          })()
          await held
        })
        return flight
      } as typeof document.startViewTransition
      document.querySelector<HTMLElement>(sel)!.click()
      for (let i = 0; !held && i < 100; i++) await new Promise((r) => setTimeout(r, 20))
      document.startViewTransition = start
      return held ? await held : -1
    }, selector)
  const open = await heldFor('a[href*="#/history/"]')
  await expect(page.getByRole('button', { name: 'Späť na históriu' })).toBeVisible()
  await page.waitForTimeout(600)
  const back = await heldFor('button[aria-label="Späť na históriu"]')
  await expect(page).toHaveURL(/#\/history$/)
  console.log('screen held (ms): open', open, 'back', back)
  for (const ms of [open, back]) {
    if (ms == null) continue
    expect(ms, 'the click started a view transition').toBeGreaterThanOrEqual(0)
    expect(ms).toBeLessThan(1000) // it was 4 seconds; the app itself waits 200 ms at most
  }
})
