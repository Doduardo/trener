import { expect, expectAccessible, test } from './fixtures'

const HEAD = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"'
const CSV = [
  HEAD,
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","","Squat (Machine)",,"",0,"normal",60,10,,,',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","","Squat (Machine)",,"",1,"normal",60,9,,,',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","","Hollow Hold",,"",0,"normal",,,,45,',
].join('\n')

test('Profile is a short list, and each row opens its own screen with a way back', async ({ page }) => {
  await page.goto('/#/profile')
  await expect(page.getByRole('heading', { name: 'Profil', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /Záloha a export/ })).toContainText('Zatiaľ nezálohované')
  await expectAccessible(page)

  await page.getByRole('link', { name: /Jednotky a tréning/ }).click()
  await expect(page.getByRole('heading', { name: 'Jednotky a tréning', level: 1 })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Kilogramy (kg)' })).toBeChecked()
  await page.getByRole('radio', { name: 'Libry (lb)' }).click()
  await expectAccessible(page)
  await page.getByRole('link', { name: 'Profil' }).click()
  await expect(page.getByRole('link', { name: /Jednotky a tréning/ })).toContainText('lb')

  await page.getByRole('link', { name: /Záloha a export/ }).click()
  await expect(page.getByRole('heading', { name: 'Záloha a export', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pripraviť zálohu' })).toBeVisible()
  await expectAccessible(page)

  await page.goto('/#/profile')
  await page.getByRole('link', { name: /Import/ }).click()
  await expect(page.getByRole('heading', { name: 'Import', level: 1 })).toBeVisible()
  await expect(page.getByLabel('Vybrať súbor CSV s tréningami')).toBeAttached()
})

test('Clients can be searched without diacritics, and the play button switches to that client', async ({ page }) => {
  await page.goto('/#/profile/import')
  await page.getByLabel('Mená klientov').fill(['Žofia Prvá', 'Adam Druhý', 'Boris Tretí', 'Cyril Štvrtý', 'Dana Piata', 'Emil Šiesty'].join('\n'))
  await page.getByRole('button', { name: 'Pridať klientov' }).click()
  await page.goto('/#/clients')
  await expect(page.getByRole('link', { name: /Adam Druhý/ })).toBeVisible()

  await page.getByRole('searchbox', { name: 'Hľadať klienta' }).fill('zofia')
  await expect(page.getByRole('link', { name: /Žofia Prvá/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Adam Druhý/ })).toHaveCount(0)
  await page.getByRole('searchbox', { name: 'Hľadať klienta' }).fill('nikto taky')
  await expect(page.getByText(/Nikto sa nezhoduje/)).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('searchbox', { name: 'Hľadať klienta' }).fill('zofia')

  await page.getByRole('button', { name: 'Trénovať: Žofia Prvá' }).click()
  await expect(page.getByRole('heading', { name: 'Tréning', level: 1, exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Žofia Prvá/ }).first()).toBeVisible()
})

test('a workout in progress shows its volume and how many sets are done', async ({ page }) => {
  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Metrika Klient.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo/)).toBeVisible()
  await page.goto('/#/')
  await page.getByRole('link', { name: /Metrika Klient.*Plán A/ }).click()
  await page.getByRole('button', { name: 'Spustiť tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await expect(page.getByText('0 / 3')).toBeVisible()
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect(page.getByText('1 / 3')).toBeVisible()
  await expect(page.getByText('600 kg')).toBeVisible()
  await expectAccessible(page)
})

test('Training tab: today across clients, repeat the last workout, and switch with the recent chips', async ({ page }) => {
  // two clients with one workout each, so both are "recent" and have something to repeat
  await page.goto('/#/profile/import')
  for (const [name, day] of [['Ala Prvá', 1], ['Boris Druhý', 2]] as const) {
    const csv = CSV.replace(/Dec 9/g, 'Dec ' + (day + 6)).replace(/Plán A/g, 'Tlak ' + day)
    await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: name + '.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await page.getByRole('button', { name: 'Importovať' }).click()
    await expect(page.getByText(/Hotovo/)).toBeVisible()
    await page.goto('/#/profile/import')
  }
  await page.goto('/#/')
  const chips = page.getByRole('group', { name: 'Nedávni klienti' })
  await expect(chips.getByRole('button', { name: 'Boris Druhý' })).toHaveAttribute('aria-pressed', 'false')
  await chips.getByRole('button', { name: 'Ala Prvá' }).click()
  await expect(chips.getByRole('button', { name: 'Ala Prvá' })).toHaveAttribute('aria-pressed', 'true')
  await expectAccessible(page)

  // repeat the last workout of the chosen client
  await expect(page.getByText('Tlak 1').first()).toBeVisible()
  await page.getByRole('button', { name: 'Zopakovať tento tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await expect(page.getByText('Tréning: Ala Prvá')).toBeVisible()
  await expect(page.getByText('Squat (Machine)')).toBeVisible()
  await expect(page.getByText('0 / 3')).toBeVisible()
})

test('a single workout can be scheduled for a day, shows up on that day, can be moved and cancelled', async ({ page }) => {
  await page.goto('/#/profile/settings')
  await page.getByLabel('Názov fitka').fill('ZAUKO GYM')
  await page.getByLabel('Adresa fitka').fill('Hlavná 1, Košice')
  await page.waitForTimeout(300) // saved as you type
  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Plán Klient.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo/)).toBeVisible()
  const iso = (offset: number) =>
    page.evaluate((o) => {
      const d = new Date()
      d.setDate(d.getDate() + o)
      return d.toLocaleDateString('sv-SE')
    }, offset)

  // schedule it for tomorrow from the Training tab
  await page.goto('/#/')
  await page.getByRole('button', { name: 'Naplánovať' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('Klient').selectOption({ label: 'Plán Klient' })
  await expect(sheet.getByLabel('Rutina')).toContainText('Plán A')
  await sheet.getByLabel('Dátum').fill(await iso(1))
  await sheet.getByLabel('Hodina').selectOption('17')
  await expect(sheet.getByLabel('Minúta').locator('option')).toHaveCount(12) // every five minutes
  await sheet.getByLabel('Minúta').selectOption('35')
  // the button greys out for a moment while the client's routines load, and fades back in
  await expect(sheet.getByRole('button', { name: 'Naplánovať' })).toBeEnabled()
  await page.waitForTimeout(300)
  await expectAccessible(page)
  await sheet.getByRole('button', { name: 'Naplánovať' }).click()
  await expect(page.getByText('Tréning naplánovaný.')).toBeVisible()
  const row = page.getByRole('button', { name: /Zajtra.*17:35.*Plán A.*Plán Klient/ })
  await expect(row).toBeVisible()
  await expect(page.getByText('Dnes nie je nič naplánované.')).toBeVisible()

  // move it to today: it is now in "Dnes", and starts from there
  await row.click()
  await expect(page.getByRole('dialog').getByLabel('Hodina')).toHaveValue('17')
  await expect(page.getByRole('dialog').getByLabel('Minúta')).toHaveValue('35')
  // no email yet: the calendar link still works, and says there is nobody to invite
  await expect(page.getByRole('dialog').getByText(/nemá vyplnený e-mail/)).toBeVisible()
  await page.getByRole('dialog').getByLabel('Dátum').fill(await iso(0))
  await page.getByRole('dialog').getByRole('button', { name: 'Uložiť zmenu' }).click()
  await expect(page.getByRole('link', { name: /Plán Klient.*17:35 · Naplánovaný tréning/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Zajtra/ })).toHaveCount(0)

  // the client page lists it, and keeps it out of the multi-week plans
  await page.goto('/#/clients')
  await page.getByRole('link', { name: /Plán Klient/ }).click()
  await page.getByRole('tab', { name: 'Rutiny' }).click()
  await expect(page.getByRole('heading', { name: 'Naplánované tréningy' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Plán A/ })).toBeVisible()
  await expect(page.getByText(/Zatiaľ žiadny plán/)).toBeVisible()
  await expectAccessible(page)

  // with an email on the client, the calendar link carries the time and invites that address
  await page.getByRole('button', { name: 'Upraviť klienta' }).click()
  await page.getByRole('dialog').getByLabel('E-mail').fill('nie-email')
  await page.getByRole('dialog').getByRole('button', { name: 'Uložiť' }).click()
  await expect(page.getByText(/Zadaj e-mail v tvare/)).toBeVisible()
  await page.getByRole('dialog').getByLabel('E-mail').fill('Klient@Example.com')
  await page.getByRole('dialog').getByRole('button', { name: 'Uložiť' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: /Plán A/ }).first().click()
  const link = page.getByRole('dialog').getByRole('link', { name: 'Pridať do Google Kalendára' })
  const href = new URL((await link.getAttribute('href'))!)
  expect(href.origin + href.pathname).toBe('https://calendar.google.com/calendar/render')
  expect(href.searchParams.get('add')).toBe('klient@example.com')
  expect(href.searchParams.get('location')).toBe('ZAUKO GYM, Hlavná 1, Košice')
  expect(href.searchParams.get('dates')).toMatch(/^\d{8}T173500\/\d{8}T183500$/)
  expect(href.searchParams.get('text')).toBe('Tréning: Plán A (Plán Klient)')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(page.getByRole('dialog').getByText('Ako pozvaný hosť sa predvyplní klient@example.com.')).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Uložiť zmenu' })).toBeEnabled()
  await page.waitForTimeout(300)
  await expectAccessible(page)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // schedule another from here (the client is fixed), then cancel it
  await page.getByRole('button', { name: 'Naplánovať tréning' }).click()
  await expect(page.getByRole('dialog').getByLabel('Klient')).toHaveCount(0)
  await page.getByRole('dialog').getByLabel('Dátum').fill(await iso(3))
  await page.getByRole('dialog').getByRole('button', { name: 'Naplánovať' }).click()
  await expect(page.getByText('Tréning naplánovaný.')).toBeVisible()
  const second = page.getByRole('button', { name: new RegExp('Plán A') })
  await expect(second).toHaveCount(2)
  await second.last().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Zrušiť naplánovanie' }).click()
  await expect(page.getByText('Naplánovanie zrušené.')).toBeVisible()
  await expect(second).toHaveCount(1)
})

test("editing another client's routine keeps it with that client", async ({ page }) => {
  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Cudzí Klient.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo/)).toBeVisible()
  await page.goto('/#/')
  // the open client is "Ja"; the routine belongs to the imported client
  await page.getByRole('list', { name: 'Všetky rutiny' }).getByRole('link', { name: /Cudzí Klient.*Plán A/ }).click()
  await page.getByRole('link', { name: 'Upraviť' }).click()
  await expect(page.getByLabel('Názov rutiny')).toHaveValue('Plán A') // loaded
  await page.getByLabel('Názov rutiny').fill('Plán Z')
  await page.getByRole('button', { name: 'Uložiť' }).click()
  await expect(page).toHaveURL(/#\/routines$/) // saved
  await page.goto('/#/')
  await expect(page.getByRole('list', { name: 'Všetky rutiny' }).getByRole('link', { name: /Cudzí Klient.*Plán Z/ })).toBeVisible()
})

test('a past date writes the workout into the history instead of planning it', async ({ page }) => {
  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Minulý Klient.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo/)).toBeVisible()
  const yesterday = await page.evaluate(() => {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    return d.toLocaleDateString('sv-SE')
  })
  await page.goto('/#/')
  await page.getByRole('button', { name: 'Naplánovať' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('Klient').selectOption({ label: 'Minulý Klient' })
  await expect(sheet.getByRole('button', { name: 'Naplánovať' })).toBeVisible()
  await sheet.getByLabel('Dátum').fill(yesterday) // a past day is allowed
  await expect(sheet.getByText(/Tento čas už uplynul/)).toBeVisible()
  await expect(sheet.getByRole('link', { name: 'Pridať do Google Kalendára' })).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Zapísať odtrénovaný tréning' }).click()
  await expect(page.getByText('Tréning zapísaný do histórie.')).toBeVisible()
  await page.goto('/#/history')
  await expect(page.getByRole('link', { name: /Plán A/ })).toHaveCount(2) // the imported one and this one
})
