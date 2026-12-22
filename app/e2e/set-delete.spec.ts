import { expect, expectAccessible, test } from './fixtures'

test('a set added in a running workout can be removed: swipe the row, or tap its number', { tag: '@safari' }, async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('drep s činkou')
  await page.getByRole('checkbox', { name: /Drep s činkou/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()

  const rows = page.getByRole('group', { name: /^Séria \d/ })
  await expect(rows.first()).toBeVisible()
  const before = await rows.count()
  await page.getByRole('button', { name: /^Pridať sériu/ }).first().click()
  await expect(rows).toHaveCount(before + 1)

  // swipe the new last row to the left: a delete button shows under it
  const last = rows.last()
  const box = (await last.boundingBox())!
  await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 60, box.y + box.height / 2, { steps: 5 })
  await page.mouse.move(box.x + box.width - 140, box.y + box.height / 2, { steps: 5 })
  await page.mouse.up()
  const del = page.getByRole('button', { name: new RegExp('^Odstrániť sériu ' + (before + 1)) })
  await expect(del).toBeVisible()
  await expectAccessible(page)
  await del.click()
  await expect(rows).toHaveCount(before)

  // the other way, for anyone who does not find the swipe: the number of the set opens its options
  await page.getByRole('button', { name: /^Pridať sériu/ }).first().click()
  await expect(rows).toHaveCount(before + 1)
  await rows.last().getByRole('button', { name: /možnosti/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Odstrániť sériu' }).click()
  await expect(rows).toHaveCount(before)

  // a swipe across most of the row deletes the set when it is let go, with no tap on the button
  await page.getByRole('button', { name: /^Pridať sériu/ }).first().click()
  await expect(rows).toHaveCount(before + 1)
  const far = (await rows.last().boundingBox())!
  await page.mouse.move(far.x + far.width - 10, far.y + far.height / 2)
  await page.mouse.down()
  await page.mouse.move(far.x + far.width - 60, far.y + far.height / 2, { steps: 5 })
  await page.mouse.move(far.x + far.width * 0.2, far.y + far.height / 2, { steps: 10 })
  await page.mouse.up()
  await expect(rows).toHaveCount(before)
})

async function startWith(page: import('@playwright/test').Page, exercise: RegExp, search: string) {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill(search)
  await page.getByRole('checkbox', { name: exercise }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
}

test('a timed exercise has a stopwatch: start, stop, the time lands in the set', async ({ page }) => {
  await startWith(page, /^Plank/, 'plank')
  await page.getByRole('button', { name: /^Spustiť časomieru/ }).first().click()
  const watch = page.getByRole('timer', { name: /^Časomiera/ })
  await expect(watch).toBeVisible()
  await expect(watch).toContainText(/0:0[1-9]/, { timeout: 5000 })
  await expectAccessible(page)
  await page.getByRole('button', { name: /^Pozastaviť časomieru/ }).first().click()
  const field = page.getByRole('textbox', { name: /^Čas, / }).first()
  await expect(field).toHaveValue(/^0:0[1-9]$/)
  const first = await field.inputValue()

  // play again: it carries on from where it stopped, it does not start over
  await page.getByRole('button', { name: /^Spustiť časomieru/ }).first().click()
  await page.waitForTimeout(2200)
  await page.getByRole('button', { name: /^Pozastaviť časomieru/ }).first().click()
  const seconds = (v: string) => Number(v.split(':')[0]) * 60 + Number(v.split(':')[1])
  await expect.poll(async () => seconds(await field.inputValue())).toBeGreaterThanOrEqual(seconds(first) + 2)

  // ticking a set that is still running stops it and counts the time
  await page.getByRole('button', { name: /^Spustiť časomieru/ }).first().click()
  await expect(page.getByRole('timer', { name: /^Časomiera/ })).toBeVisible()
  await page.waitForTimeout(1200)
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect(page.getByRole('timer', { name: /^Časomiera/ })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first()).toBeChecked()
})

test('an exercise with only repetitions can get a weight field', async ({ page }) => {
  await startWith(page, /^Kliky/, 'kliky')
  await expect(page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first()).toBeVisible()
  await expect(page.getByRole('textbox', { name: /^Váha, Séria 1/ })).toHaveCount(0)
  await page.getByRole('button', { name: /^Možnosti, Kliky/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Pridať váhu navyše' }).click()
  await expect(page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first()).toBeVisible()
  await page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first().fill('10')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('12')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect(page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first()).toBeChecked()
  // the option is gone once used
  await page.getByRole('button', { name: /^Možnosti, Kliky/ }).click()
  await expect(page.getByRole('button', { name: 'Pridať váhu navyše' })).toHaveCount(0)
})

test('the name and notes typed on the finish screen survive going back to change the exercises', async ({ page }) => {
  await startWith(page, /Drep s činkou/, 'drep s činkou')
  await page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first().fill('60')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('8')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await page.getByRole('button', { name: 'Preskočiť oddych' }).click()
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByLabel('Názov tréningu').fill('Nohy s Líviou')
  await page.getByLabel('Poznámky').fill('ľahký deň')
  // back to the workout, change the exercises, finish again
  await page.goBack()
  await page.getByRole('button', { name: /^Možnosti, Drep s činkou/ }).click()
  await page.getByRole('button', { name: 'Odstrániť cvik', exact: true }).click()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('kliky')
  await page.getByRole('checkbox', { name: /^Kliky/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('10')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await expect(page.getByLabel('Názov tréningu')).toHaveValue('Nohy s Líviou')
  await expect(page.getByLabel('Poznámky')).toHaveValue('ľahký deň')
})

test('the rest banner hides itself shortly after it ends, and does not cover the button that adds exercises', async ({ page }) => {
  await page.goto('/#/profile/settings')
  await page.getByLabel('Oddych medzi sériami').fill('0:10')
  await page.getByLabel('Oddych medzi sériami').blur()
  await startWith(page, /Drep s činkou/, 'drep s činkou')
  await page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first().fill('60')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('8')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  const bar = page.getByRole('timer', { name: 'Časovač oddychu' })
  await expect(bar).toBeVisible()

  // while it runs, the button to add the chosen exercise sits above it, not under it
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('kliky')
  await page.getByRole('checkbox', { name: /^Kliky/ }).first().check()
  const add = page.getByRole('button', { name: /^Pridať \(1\)/ })
  await expect(add).toBeVisible()
  const a = (await add.boundingBox())!
  const b = (await bar.boundingBox())!
  expect(a.y + a.height).toBeLessThanOrEqual(b.y + 1)

  // it ends ("Oddych skončil"), and a few seconds later the banner is gone
  await expect(bar).toBeHidden({ timeout: 20000 })
  await expect(add).toBeVisible()
})

test('every exercise has its own rest: a chip under the name, a wheel with off, the usual one and times', async ({ page }) => {
  await startWith(page, /Drep s činkou/, 'drep s činkou')
  const chip = page.getByRole('button', { name: /^Oddych: / }).first()
  await expect(chip).toContainText('1:30') // the usual one from settings
  const pick = async (label: string) => {
    await chip.click()
    await page.getByRole('dialog').getByRole('option', { name: label, exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Hotovo' }).click()
  }
  await pick('2:00')
  await expect(chip).toContainText('2:00')

  // a ticked set starts that rest, not the usual one
  await page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first().fill('60')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('8')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect(page.getByRole('timer', { name: 'Časovač oddychu' })).toContainText(/1:5\d|2:00/)

  // off: no rest timer after the next set
  await pick('Vypnutý')
  await expect(chip).toHaveAccessibleName(/vypnutý/)
  await page.getByRole('button', { name: 'Preskočiť oddych' }).click()
  await page.getByRole('button', { name: /^Pridať sériu/ }).first().click()
  await page.getByRole('textbox', { name: /^Váha, Séria 2/ }).first().fill('60')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 2/ }).first().fill('8')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 2/ }).first().click()
  await expect(page.getByRole('checkbox', { name: /^Hotovo, Séria 2/ }).first()).toBeChecked()
  await expect(page.getByRole('timer', { name: 'Časovač oddychu' })).toHaveCount(0)

  // the keyboard moves the wheel; then back to the usual one
  await chip.click()
  const wheel = page.getByRole('dialog').getByRole('listbox', { name: 'Oddych po sérii' })
  await wheel.focus()
  await page.keyboard.press('ArrowDown') // off -> 0:05
  await page.keyboard.press('ArrowDown') // 0:10
  await expect(page.getByRole('dialog').getByRole('option', { name: '0:10', exact: true })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('dialog').getByRole('button', { name: 'Hotovo' }).click()
  await expect(chip).toContainText('0:10')
  await pick('Predvolený (1:30)')
  await expect(chip).toContainText('1:30')
})

test('exercise menu: reorder, replace, superset, note; and the name list follows', async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('drep s činkou')
  await page.getByRole('checkbox', { name: /Drep s činkou/ }).first().check()
  await page.getByLabel('Hľadať cvik').fill('plank')
  await page.getByRole('checkbox', { name: /^Plank/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(2\)/ }).click()
  const names = () => page.getByRole('heading', { level: 3 }).allTextContents()
  await expect.poll(names).toEqual(['Drep s činkou', 'Plank'])

  // reorder: move the second exercise up
  await page.getByRole('button', { name: /^Možnosti, Plank/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Zmeniť poradie cvikov' }).click()
  await page.getByRole('button', { name: 'Posunúť vyššie, Plank' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Hotovo' }).click()
  await expect.poll(names).toEqual(['Plank', 'Drep s činkou'])

  // superset: join the two
  await page.getByRole('button', { name: /^Možnosti, Plank/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Pridať do supersérie' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Drep s činkou' }).click()
  await expect(page.getByText('Superséria A')).toHaveCount(2)
  await page.getByRole('button', { name: /^Možnosti, Plank/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Odstrániť zo supersérie' }).click()
  await expect(page.getByText('Superséria A')).toHaveCount(0)

  // note: a chip next to the rest, the text shows under it
  await page.getByRole('button', { name: 'Poznámka' }).first().click()
  await page.getByRole('dialog').getByLabel('Poznámka k cviku').fill('úchop na šírku ramien')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('úchop na šírku ramien')).toBeVisible()

  // replace: Plank becomes Kliky, the set stays, the name changes
  await page.getByRole('button', { name: /^Možnosti, Plank/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Nahradiť cvik' }).click()
  await page.getByLabel('Hľadať cvik').fill('kliky')
  await page.getByRole('checkbox', { name: /^Kliky/ }).first().check()
  await page.getByRole('button', { name: 'Nahradiť', exact: true }).click()
  await expect.poll(names).toEqual(['Kliky', 'Drep s činkou'])
})

test('an exercise opens its detail: pictures, records and history, and how to do it', async ({ page }) => {
  await startWith(page, /Drep s činkou/, 'drep s činkou')
  const card = page.locator('section').filter({ hasText: 'Drep s činkou' }).first()
  const thumb = card.locator('img[src*="statue-Barbell_Squat-thumb.webp"]')
  await expect(thumb).toBeVisible()
  await expect.poll(() => thumb.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  await card.getByRole('button', { name: /^Detail cviku, Drep s činkou/ }).click()
  await expect(page.getByRole('heading', { name: 'Drep s činkou', level: 1 })).toBeVisible()
  await expect(page.locator('main img[src*="statue-Barbell_Squat-1.webp"]')).toBeVisible()
  await expect(page.getByText('S týmto cvikom ešte nie je žiadny dokončený tréning.')).toBeVisible()

  await page.getByRole('tab', { name: 'História' }).click()
  await expect(page.getByText('S týmto cvikom ešte nie je žiadny dokončený tréning.')).toBeVisible()

  await page.getByRole('tab', { name: 'Postup' }).click()
  await expect(page.locator('ol li').first()).toContainText('Tyč polož')
  await expectAccessible(page)

  await page.getByRole('button', { name: 'Späť', exact: true }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
})

test('after a finished workout the detail shows the records, the progress and the session', async ({ page }) => {
  await startWith(page, /Drep s činkou/, 'drep s činkou')
  await page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first().fill('80')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('5')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await page.getByRole('button', { name: 'Preskočiť oddych' }).click()
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await expect(page.getByRole('heading', { name: 'História', level: 1 })).toBeVisible({ timeout: 15_000 })

  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('drep s činkou')
  await page.getByRole('checkbox', { name: /Drep s činkou/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  await page.getByRole('button', { name: /^Detail cviku, Drep s činkou/ }).click()
  await expect(page.getByText('Najvyššia váha')).toBeVisible()
  await expect(page.getByText('80 kg').first()).toBeVisible()
  await page.getByRole('tab', { name: 'História' }).click()
  await expect(page.getByText('80×5')).toBeVisible()
  await expectAccessible(page)
})

test('any exercise can be edited, hidden and brought back, the starter ones too', async ({ page }) => {
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('plank')
  await page.getByRole('button', { name: 'Upraviť cvik Plank' }).first().click()
  await page.getByLabel('Názov').fill('Plank na lakťoch')
  await page.getByRole('button', { name: 'Uložiť', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Upraviť cvik Plank na lakťoch' })).toBeVisible()
  // the picture still follows the renamed exercise
  await expect(page.locator('img[src*="Plank"]').first()).toBeVisible()

  await page.getByRole('button', { name: 'Upraviť cvik Plank na lakťoch' }).click()
  await page.getByRole('button', { name: 'Skryť cvik' }).click()
  await expect(page.getByRole('button', { name: 'Upraviť cvik Plank na lakťoch' })).toHaveCount(0)

  await page.getByRole('button', { name: /^Skryté cviky/ }).click()
  await page.getByRole('button', { name: 'Obnoviť cvik Plank na lakťoch' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Upraviť cvik Plank na lakťoch' })).toBeVisible()
})

test('a removed set or exercise can be taken back with "Vrátiť"', async ({ page }) => {
  await startWith(page, /Drep s činkou/, 'drep s činkou')
  const rows = page.getByRole('group', { name: /^Séria \d/ })
  await page.getByRole('button', { name: /^Pridať sériu/ }).first().click()
  await expect(rows).toHaveCount(2)

  await rows.last().getByRole('button', { name: /možnosti/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Odstrániť sériu' }).click()
  await expect(rows).toHaveCount(1)
  await expect(page.getByRole('status')).toContainText('Séria odstránená')
  await page.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(rows).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Vrátiť' })).toHaveCount(0)

  const menu = page.getByRole('button', { name: /^Možnosti, Drep s činkou/ })
  await menu.click()
  await page.getByRole('button', { name: 'Odstrániť cvik', exact: true }).click()
  await expect(menu).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Cvik odstránený')
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Vrátiť' }).click()
  await expect(menu).toBeVisible()
  await expect(rows).toHaveCount(2)
})

test('a set that beats everything before is tagged as a record in the running workout, the first time is not', async ({ page }) => {
  async function logSet(weight: string, reps: string) {
    await page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first().fill(weight)
    await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill(reps)
    await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
    await expect(page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first()).toBeChecked()
  }
  await startWith(page, /Drep s činkou/, 'drep s činkou')
  await logSet('60', '8')
  await expect(page.locator('.pr-tag')).toHaveCount(0) // nothing to beat the first time
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await expect(page.getByRole('heading', { name: 'História', level: 1 })).toBeVisible({ timeout: 15_000 })

  await startWith(page, /Drep s činkou/, 'drep s činkou')
  await logSet('55', '8')
  await expect(page.locator('.pr-tag')).toHaveCount(0) // lighter than last time
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click() // untick
  await expect(page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first()).not.toBeChecked()
  await logSet('70', '8')
  await expect(page.locator('.pr-tag')).toHaveCount(1)
  await expect(page.locator('.pr-tag')).toHaveText('Rekord')
  await expectAccessible(page)
})
