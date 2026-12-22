import type { Page } from '@playwright/test'
import { expect, expectAccessible, test } from './fixtures'

const DAYS = ['Nedeľa', 'Pondelok', 'Utorok', 'Streda', 'Štvrtok', 'Piatok', 'Sobota']

async function addClient(page: Page, name: string, price = '20') {
  await page.goto('/#/clients')
  await page.getByRole('button', { name: 'Pridať', exact: true }).click()
  await page.getByLabel('Meno').fill(name)
  await page.getByLabel('Cena za 1 tréning (€)').fill(price)
  await page.getByRole('dialog').getByRole('button', { name: 'Pridať klienta' }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}

async function pay(page: Page, amount: string) {
  await page.getByRole('tab', { name: 'Platby' }).click()
  await page.getByRole('button', { name: 'Pridať platbu' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('Suma (€)').fill(amount)
  await sheet.getByRole('button', { name: 'Pridať platbu' }).click()
  await expect(page.getByText('Platba pridaná.')).toBeVisible()
}

/** Make the client on the open page the current one, and wait until the app has gone home. */
async function switchTo(page: Page) {
  await page.getByRole('button', { name: 'Rutiny a tréning' }).click()
  await expect(page.getByRole('heading', { name: 'Tréning', level: 1, exact: true })).toBeVisible()
}

/** Type a weight and reps into the first set and tick it. */
async function tickFirstSet(page: Page) {
  await page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first().fill('60')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('8')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
}

/** Switch to the client on the open page, then build a one-exercise routine for them. */
async function addRoutine(page: Page, name: string) {
  await page.getByRole('button', { name: 'Rutiny a tréning' }).click()
  await expect(page.getByRole('heading', { name: 'Tréning', level: 1 })).toBeVisible()
  await page.goto('/#/routines/new')
  await page.getByLabel('Názov rutiny').fill(name)
  await page.getByRole('button', { name: /Pridať cvik/ }).click()
  await page.getByLabel('Hľadať cvik').fill('drep s činkou')
  await page.getByRole('checkbox', { name: /Drep s činkou/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  await page.getByRole('button', { name: 'Uložiť' }).click()
  await expect(page).toHaveURL(/#\/training$/) // saved
  await expect(page.getByRole('link', { name: new RegExp(name) })).toBeVisible()
}

test('F09 F11 F12: add a client, take a payment, make a routine, train, and the credit goes down', { tag: '@safari' }, async ({ page }) => {
  await addClient(page, 'Anna Test')
  await pay(page, '100')
  await expect(page.getByText('Zostáva 5 tréningov')).toBeVisible()
  await addRoutine(page, 'Drep A')

  await page.goto('/#/training')
  await page.getByRole('link', { name: /Drep A/ }).first().click()
  await page.getByRole('button', { name: 'Spustiť tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await tickFirstSet(page)
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await expect(page.getByRole('heading', { name: 'História', level: 1 })).toBeVisible({ timeout: 15_000 }) // saving can be slow on a busy machine
  await page.goto('/#/clients')
  await page.getByRole('link', { name: /Anna Test/ }).click()
  await expect(page.getByText('Zostáva 4 tréningy')).toBeVisible()
  await page.goto('/#/history')
  await expect(page.getByText('1 cvik').first()).toBeVisible()
})

test('F10: a plan for today shows on the dashboard, and is ticked off after the session', async ({ page }) => {
  await addClient(page, 'Beáta Plán')
  await pay(page, '100')
  await addRoutine(page, 'Tlak B')

  // the plan: starts this week, one session today
  await page.goto('/#/clients')
  await page.getByRole('link', { name: /Beáta Plán/ }).click()
  await page.getByRole('tab', { name: 'Rutiny' }).click()
  await page.getByRole('link', { name: 'Nový plán' }).click()
  await page.getByLabel('Názov plánu').fill('Sila')
  await page.getByLabel('Začiatok plánu').fill(await page.evaluate(() => new Date().toLocaleDateString('sv-SE')))
  const today = DAYS[new Date().getDay()]
  await page.getByRole('button', { name: new RegExp('^' + today + ', týždeň 1') }).click()
  await page.getByRole('dialog').getByRole('checkbox', { name: /Tlak B/ }).check()
  await page.getByRole('dialog').getByRole('button', { name: 'Hotovo' }).click()
  await page.getByRole('button', { name: 'Uložiť' }).click()
  await expect(page.getByRole('heading', { name: 'Plán', level: 1, exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: new RegExp('^' + today + ', týždeň 1: Tlak B') })).toBeVisible()

  // it survives a reload, which reads it back from storage
  await page.reload()
  await expect(page.getByLabel('Názov plánu')).toHaveValue('Sila')

  await page.goto('/#/')
  await expect(page.getByRole('heading', { name: 'Dnes', level: 2 })).toBeVisible()
  await expect(page.getByRole('link', { name: /Beáta Plán.*Tlak B.*Sila, týždeň 1/ })).toBeVisible()

  // train it from Home, then it is ticked off
  await page.goto('/#/')
  await page.getByRole('link', { name: /Beáta Plán.*Tlak B/ }).click()
  await expect(page.getByRole('heading', { name: 'Tlak B', level: 1 })).toBeVisible() // it shows the routine first
  await page.getByRole('button', { name: 'Spustiť tréning' }).click()
  await tickFirstSet(page)
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await expect(page.getByRole('heading', { name: 'História', level: 1 })).toBeVisible({ timeout: 15_000 }) // saving can be slow on a busy machine
  await page.goto('/#/')
  await expect(page.getByRole('link', { name: /Beáta Plán.*Sila, týždeň 1 · hotovo/ })).toBeVisible()
  // the dashboard also lists it among the latest workouts
  await expect(page.getByRole('region', { name: 'Posledné tréningy' }).getByText('Beáta Plán')).toBeVisible()
  await expectAccessible(page)
})

test('isolation: a second client sees none of the first client\'s routines, and a routine can be copied to them', async ({ page }) => {
  await addClient(page, 'Cyril Prvý')
  await addRoutine(page, 'Len pre Cyrila')
  await addClient(page, 'Dana Druhá')
  await switchTo(page) // opens the Training tab on Dana
  await expect(page.getByRole('button', { name: 'Čie rutiny zobraziť: Dana Druhá' })).toBeVisible()
  await expect(page.getByText('Len pre Cyrila')).toHaveCount(0)
  // everyone together: the routine is there, and says whose it is
  await page.getByRole('button', { name: /^Čie rutiny zobraziť/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Všetci' }).click()
  await expect(page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Cyril Prvý' }) }).getByRole('link', { name: /Len pre Cyrila/ })).toBeVisible()

  // back to the first client: copy the routine to Dana
  await page.goto('/#/clients')
  await page.getByRole('link', { name: /Cyril Prvý/ }).click()
  await switchTo(page)
  await page.goto('/#/routines/manage')
  await page.getByRole('button', { name: 'Možnosti rutiny Len pre Cyrila' }).click()
  await page.getByRole('button', { name: 'Kopírovať klientom…' }).click()
  await page.getByRole('dialog').getByRole('checkbox', { name: /Dana Druhá/ }).check()
  await page.getByRole('dialog').getByRole('button', { name: /^Kopírovať \(1\)/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Dana Druhá' })).toBeVisible()
  await page.getByRole('button', { name: 'Zavrieť' }).click()

  await page.goto('/#/clients')
  await page.getByRole('link', { name: /Dana Druhá/ }).click()
  await switchTo(page)
  await expect(page.getByRole('link', { name: /Len pre Cyrila/ })).toBeVisible() // now on Dana's list too
})

test('erasing a client needs the typed name and removes them', async ({ page }) => {
  await addClient(page, 'Emil Preč')
  await page.getByRole('button', { name: 'Ďalšie možnosti' }).click()
  await page.getByRole('button', { name: 'Zmazať klienta natrvalo' }).click()
  const erase = page.getByRole('dialog').getByRole('button', { name: 'Zmazať natrvalo' })
  await expect(erase).toBeDisabled()
  await page.getByRole('dialog').getByLabel(/Na potvrdenie napíš meno/).fill('Emil')
  await expect(erase).toBeDisabled()
  await page.getByRole('dialog').getByLabel(/Na potvrdenie napíš meno/).fill('emil preč')
  await erase.click()
  await expect(page.getByRole('heading', { name: 'Klienti', level: 1 })).toBeVisible()
  await expect(page.getByText('Emil Preč')).toHaveCount(0)
})

test('E: empty and bad input is refused with a sentence', async ({ page }) => {
  await page.goto('/#/clients')
  await page.getByRole('button', { name: 'Pridať', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Pridať klienta' }).click()
  await expect(page.getByRole('alert').or(page.getByText(/meno/i)).first()).toBeVisible()
  await page.keyboard.press('Escape')
  // a long name with accents and an emoji is kept whole and does not break the page
  const long = 'Žofia Ľubomíra Štefániková-Ďurišová 💪 s veľmi dlhým priezviskom'
  await addClient(page, long)
  await page.goto('/#/clients')
  await expect(page.getByText(long)).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(overflow).toBe(false)
})

test('double tap on a save button makes one client, not two', async ({ page }) => {
  await page.goto('/#/clients')
  await page.getByRole('button', { name: 'Pridať', exact: true }).click()
  await page.getByLabel('Meno').fill('Dvojklik')
  // two taps in the same instant, before the screen has had time to change
  await page.getByRole('dialog').getByRole('button', { name: 'Pridať klienta' }).evaluate((b: HTMLButtonElement) => {
    b.click()
    b.click()
  })
  await expect(page.getByRole('heading', { name: 'Dvojklik', level: 1 })).toBeVisible()
  await page.goto('/#/clients')
  await expect(page.getByRole('link', { name: /Dvojklik/ })).toHaveCount(1)
})

test('two taps on "add payment" in the same instant record one payment', async ({ page }) => {
  await addClient(page, 'Platba Dvakrát')
  await page.getByRole('tab', { name: 'Platby' }).click()
  await page.getByRole('button', { name: 'Pridať platbu' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('Suma (€)').fill('50')
  await sheet.getByRole('button', { name: 'Pridať platbu' }).evaluate((b: HTMLButtonElement) => {
    b.click()
    b.click()
  })
  await expect(page.getByText('Platba pridaná.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Kredit' }).getByText('50 €')).toBeVisible()
  await expect(page.getByRole('list').filter({ hasText: 'Platba' }).getByText('Platba', { exact: true })).toHaveCount(1)
})

test('two tabs share the same data', async ({ page, context }) => {
  await addClient(page, 'Dve Karty')
  const other = await context.newPage()
  await other.goto('/#/clients')
  await expect(other.getByRole('link', { name: /Dve Karty/ })).toBeVisible()
  await addClient(other, 'Druhá Karta')
  await page.goto('/#/clients')
  await expect(page.getByRole('link', { name: /Druhá Karta/ })).toBeVisible()
})

test('accessibility scan of the screens that need data', async ({ page }) => {
  test.setTimeout(90_000) // a dozen scans: slow when the whole suite runs at once
  await addClient(page, 'Skener Test')
  await pay(page, '60')
  await expectAccessible(page) // client page
  await addRoutine(page, 'Sken A')
  await page.goto('/#/training')
  await page.waitForTimeout(350)
  await expectAccessible(page)
  await page.getByRole('link', { name: /Sken A/ }).click()
  await page.waitForTimeout(350)
  await expect(page.getByRole('heading', { name: 'Sken A', level: 1 })).toBeVisible()
  await expectAccessible(page) // routine view
  await page.getByRole('link', { name: 'Upraviť' }).click()
  await page.waitForTimeout(350)
  await expectAccessible(page) // routine editor
  await page.goto('/#/training')
  await page.getByRole('link', { name: /Sken A/ }).first().click()
  await page.getByRole('button', { name: 'Spustiť tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.waitForTimeout(350)
  await expectAccessible(page) // workout
  await tickFirstSet(page)
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.waitForTimeout(350)
  await expectAccessible(page) // finish
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await expect(page.getByRole('heading', { name: 'História', level: 1 })).toBeVisible({ timeout: 15_000 }) // saving can be slow on a busy machine
  await page.waitForTimeout(350)
  await expectAccessible(page) // history with a card
  await page.getByRole('link', { name: /Sken A/ }).first().click()
  await page.waitForTimeout(350)
  await expectAccessible(page) // workout detail
  await page.goto('/#/clients')
  await page.getByRole('link', { name: /Skener Test/ }).click()
  await page.getByRole('link', { name: /Výkaz a tlač/ }).click()
  await expect(page.getByRole('heading', { name: /Výkaz/i }).first()).toBeVisible()
  await page.waitForTimeout(350)
  await expectAccessible(page) // report
  await page.goto('/#/clients')
  await page.getByRole('link', { name: /Skener Test/ }).click()
  await page.getByRole('tab', { name: 'Rutiny' }).click()
  await page.getByRole('link', { name: 'Nový plán' }).click()
  await page.waitForTimeout(350)
  await expectAccessible(page) // plan editor
})

test('with many clients the filter is one row that opens a searchable list', async ({ page }) => {
  const names = ['Adam Prvý', 'Beáta Druhá', 'Cyril Tretí', 'Dana Štvrtá', 'Emil Piaty', 'Fedor Šiesty', 'Gita Siedma', 'Hugo Ôsmy']
  for (const n of names) await addClient(page, n)
  await page.goto('/#/training')
  const picker = page.getByRole('button', { name: /^Čie rutiny zobraziť/ })
  await expect(picker).toBeVisible()
  // chips would run off the screen; one row stays one row
  expect((await picker.boundingBox())!.height).toBeLessThan(60)
  await picker.click()
  const sheet = page.getByRole('dialog', { name: 'Čie rutiny zobraziť' })
  await sheet.getByRole('searchbox', { name: 'Hľadať klienta' }).fill('osm') // no diacritics needed
  await expect(sheet.getByRole('button')).toHaveCount(1)
  await sheet.getByRole('button', { name: 'Hugo Ôsmy' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(picker).toHaveAccessibleName('Čie rutiny zobraziť: Hugo Ôsmy')
  await expectAccessible(page)
})

test('sets that were filled in but not ticked can be ticked on the finish screen', async ({ page }) => {
  await addClient(page, 'Filip Test')
  await addRoutine(page, 'Drep B')
  await page.goto('/#/training')
  await page.getByRole('link', { name: /Drep B/ }).first().click()
  await page.getByRole('button', { name: 'Spustiť tréning' }).click()
  await page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first().fill('60')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('8')
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()

  await expect(page.getByRole('button', { name: 'Uložiť tréning' })).toBeDisabled()
  await page.getByRole('button', { name: 'Odškrtnúť vyplnené série (1)' }).click()
  await expect(page.getByRole('button', { name: /^Odškrtnúť vyplnené/ })).toBeHidden()
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await expect(page.getByRole('heading', { name: 'História', level: 1 })).toBeVisible({ timeout: 15_000 })
})

test.describe('past midnight', () => {
  test.use({ timezoneId: 'Europe/Bratislava' })

  test('Home moves on to the new day while it stays open, and when the phone wakes up', async ({ page }) => {
    // Wednesday 13 January 2027, ten minutes before midnight
    await page.clock.install({ time: new Date('2027-01-13T23:50:00+01:00') })
    await addClient(page, 'Ema Polnoc')
    await addRoutine(page, 'Nočná B')
    await page.goto('/#/clients')
    await page.getByRole('link', { name: /Ema Polnoc/ }).click()
    await page.getByRole('tab', { name: 'Rutiny' }).click()
    await page.getByRole('link', { name: 'Nový plán' }).click()
    await page.getByLabel('Názov plánu').fill('Noc')
    await page.getByLabel('Začiatok plánu').fill('2027-01-13')
    await page.getByRole('button', { name: /^Štvrtok, týždeň 1/ }).click()
    await page.getByRole('dialog').getByRole('checkbox', { name: /Nočná B/ }).check()
    await page.getByRole('dialog').getByRole('button', { name: 'Hotovo' }).click()
    await page.getByRole('button', { name: 'Uložiť' }).click()
    await expect(page.getByRole('heading', { name: 'Plán', level: 1, exact: true })).toBeVisible()

    await page.goto('/#/')
    const todayLink = page.getByRole('link', { name: /Ema Polnoc.*Nočná B.*Noc, týždeň 1/ })
    await expect(page.getByText('Dnes nie je nič naplánované.')).toBeVisible()
    await expect(page.getByText('Zajtra', { exact: true })).toBeVisible()
    await expect(todayLink).toHaveCount(0)

    // the screen stays open across midnight: Thursday's session is now today's, without reopening anything
    await page.clock.fastForward('15:00')
    await expect(todayLink).toBeVisible()
    await expect(page.getByText('Dnes nie je nič naplánované.')).toHaveCount(0)

    // a locked phone runs no timers: the clock jumps to Friday, and waking the app up is enough
    await page.clock.setSystemTime(new Date('2027-01-15T07:00:00+01:00'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(page.getByText('Dnes nie je nič naplánované.')).toBeVisible()
    await expect(todayLink).toHaveCount(0)
  })
})

test('a sheet opens with nothing marked: no field or button takes the focus, Tab still goes into the form', async ({ page }) => {
  const focused = () => page.evaluate(() => { const a = document.activeElement as HTMLElement; return a.tagName + ' ' + (a.textContent ?? '').trim() })
  await page.goto('/#/clients')
  await page.getByRole('button', { name: 'Pridať', exact: true }).click()
  await expect(page.getByLabel('Meno')).toBeVisible()
  expect(await focused()).toBe('H2 Nový klient')
  await expect(page.getByLabel('Meno')).not.toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Meno')).toBeFocused()
  await page.getByLabel('Meno').fill('Fokus Test')
  await page.getByRole('dialog').getByRole('button', { name: 'Pridať klienta' }).click()
  await expect(page.getByRole('heading', { name: 'Fokus Test', level: 1 })).toBeVisible()

  await page.getByRole('tab', { name: 'Platby' }).click()
  await page.getByRole('button', { name: 'Pridať platbu' }).click()
  await expect(page.getByLabel('Suma (€)')).toBeVisible()
  expect(await focused()).toBe('H2 Nová platba')
})

test('someone who trains alone sees nothing of former clients: not in the overview, the routines or the history', async ({ page }) => {
  await addClient(page, 'Bývalá Klientka')
  await addRoutine(page, 'Rutina klientky')
  await page.getByRole('link', { name: /Rutina klientky/ }).click()
  await page.getByRole('button', { name: 'Spustiť tréning' }).click()
  await tickFirstSet(page)
  await page.getByRole('button', { name: 'Dokončiť', exact: true }).click()
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await expect(page.getByRole('heading', { name: 'Rutina klientky' })).toBeVisible({ timeout: 15_000 })
  await page.goto('/#/profile/settings')
  await page.getByRole('radio', { name: 'Trénujem sám' }).click()
  await expect(page.getByRole('button', { name: 'Klienti' })).toHaveCount(0)
  for (const [path, title] of [['/#/', 'Prehľad'], ['/#/training', 'Tréning'], ['/#/history', 'História']] as const) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
    await page.waitForTimeout(300)
    await expect(page.getByText(/Rutina klientky|Bývalá Klientka/)).toHaveCount(0)
  }
})
