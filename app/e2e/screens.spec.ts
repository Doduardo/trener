import { expect, expectAccessible, test } from './fixtures'

const HEAD = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"'
const CSV = [
  HEAD,
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","","Squat (Machine)",,"",0,"normal",60,10,,,',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","","Squat (Machine)",,"",1,"normal",60,9,,,',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","","Hollow Hold",,"",0,"normal",,,,45,',
].join('\n')

test('Profile is about you; settings and what belongs to them open from the gear, each with a way back', async ({ page }) => {
  await page.goto('/#/profile')
  await expect(page.getByRole('heading', { name: 'Profil', level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Tento týždeň' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Môj tréning' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Záloha a export|Import/ })).toHaveCount(0)
  await expectAccessible(page)

  await page.getByRole('link', { name: 'Nastavenia' }).click()
  await expect(page.getByRole('heading', { name: 'Nastavenia', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /Záloha a export/ })).toContainText('Zatiaľ nezálohované')
  await expect(page.getByRole('radio', { name: 'Kilogramy (kg)' })).toBeChecked()
  await page.getByRole('radio', { name: 'Libry (lb)' }).click()
  await expectAccessible(page)
  await page.getByRole('link', { name: 'Profil' }).click()
  await expect(page.getByRole('region', { name: 'Tento týždeň' }).getByText('lb')).toBeVisible()

  await page.getByRole('link', { name: 'Nastavenia' }).click()
  await page.getByRole('link', { name: /Záloha a export/ }).click()
  await expect(page.getByRole('heading', { name: 'Záloha a export', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pripraviť zálohu' })).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('link', { name: 'Nastavenia' }).click()
  await page.getByRole('link', { name: /Import/ }).click()
  await expect(page.getByRole('heading', { name: 'Import', level: 1 })).toBeVisible()
  await expect(page.getByLabel('Vybrať súbor CSV s tréningami')).toBeAttached()
})

test('with clients the overview is about them, and your own week and workouts are on the profile', async ({ page }) => {
  await page.goto('/#/')
  // without clients the overview still shows your week
  await expect(page.getByRole('region', { name: 'Tento týždeň' })).toBeVisible()
  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Ala Prvá.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo/)).toBeVisible()

  await page.goto('/#/')
  await expect(page.getByRole('region', { name: 'Posledné tréningy' }).getByText('Ala Prvá').first()).toBeVisible()
  await expect(page.getByRole('region', { name: 'Tento týždeň' })).toHaveCount(0)
  await page.goto('/#/profile')
  await expect(page.getByRole('region', { name: 'Tento týždeň' })).toBeVisible()
  // a client's workout is not mine
  await expect(page.getByText('Ala Prvá')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Posledné tréningy' })).toHaveCount(0)
})

test('Clients can be searched without diacritics, and each row has its own schedule button', async ({ page }) => {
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

  await page.getByRole('button', { name: 'Naplánovať: Žofia Prvá' }).click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Naplánovať tréning' })).toBeVisible()
})

test('the client list shows the next session and can be ordered; the client page has quick actions', async ({ page }) => {
  await page.goto('/#/profile/import')
  const csv = CSV.replace(/Plán A/g, 'Tlak Z')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Zora Prvá.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo/)).toBeVisible()
  await page.goto('/#/profile/import')
  await page.getByLabel('Mená klientov').fill(['Adam Druhý', 'Boris Tretí'].join('\n'))
  await page.getByRole('button', { name: 'Pridať klientov' }).click()

  await page.goto('/#/clients')
  await expect(page.getByLabel('Zoradiť')).toBeVisible()
  await page.getByRole('button', { name: 'Naplánovať: Zora Prvá' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('Dátum').fill(await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toLocaleDateString('sv-SE') }))
  await expect(sheet.getByRole('button', { name: 'Naplánovať', exact: true })).toBeEnabled()
  await page.waitForTimeout(300)
  await sheet.getByRole('button', { name: 'Naplánovať', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const zora = page.getByRole('link', { name: /Zora Prvá/ })
  await expect(zora).toContainText('Zajtra')
  await expect(zora).toContainText('Tlak Z')

  // by default the client with something coming up leads; alphabetical puts Adam first
  const first = () => page.getByRole('list').first().getByRole('link').first()
  await expect(first()).toContainText('Zora Prvá')
  await page.getByLabel('Zoradiť').selectOption({ label: 'Abecedne' })
  await expect(first()).toContainText('Adam Druhý')
  await expectAccessible(page)

  // the client page: quick actions instead of one big button
  await zora.click()
  await expect(page.getByRole('heading', { name: 'Zora Prvá', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Ďalší tréning', level: 2 })).toBeVisible()
  await page.getByRole('button', { name: 'Platba', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Nová platba' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.waitForTimeout(300)
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Rutiny a tréning' }).click()
  await expect(page.getByRole('heading', { name: 'Tréning', level: 1, exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Čie rutiny zobraziť: Zora Prvá' })).toBeVisible()
})

test('History: compact rows that open up, search by exercise, and a month calendar', { tag: '@safari' }, async ({ page }) => {
  await page.goto('/#/profile/import')
  const d = new Date()
  d.setDate(d.getDate() - 2)
  const when = d.toLocaleString('en-US', { month: 'short' }) + ' ' + d.getDate() + ', ' + d.getFullYear() + ', 4:10 PM'
  const csv = CSV.replace(/Dec 9, 2026, 4:10 PM/g, when).replace(/Dec 9, 2026, 5:07 PM/g, when.replace('4:10', '5:07'))
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Hana Prvá.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo/)).toBeVisible()

  await page.goto('/#/history')
  await expect(page.getByRole('heading', { name: 'Plán A', level: 3 })).toBeVisible()
  await expect(page.getByText('2× Squat (Machine)')).toHaveCount(0) // closed by default
  await page.getByRole('button', { name: /^Cviky: Plán A/ }).click()
  await expect(page.getByText('2× Squat (Machine)')).toBeVisible()
  await page.getByRole('button', { name: /^Cviky: Plán A/ }).click()

  const search = page.getByRole('searchbox', { name: 'Hľadať v histórii' })
  await search.fill('hollow')
  await expect(page.getByRole('heading', { name: 'Plán A', level: 3 })).toBeVisible()
  await search.fill('deadlift')
  await expect(page.getByText(/Nič sa nezhoduje/)).toBeVisible()
  await search.fill('')

  await page.getByRole('button', { name: 'Kalendár' }).click()
  if (d.getMonth() !== new Date().getMonth()) await page.getByRole('button', { name: 'Predošlý mesiac' }).click()
  const day = page.getByRole('button', { name: /: 1 tréning$/ })
  await expect(day).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Plán A', level: 3 })).toBeVisible() // the month's workouts below
  await day.click()
  await expect(day).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(300)
  await expectAccessible(page)
})

test('a workout in progress shows its volume and how many sets are done', async ({ page }) => {
  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Metrika Klient.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo/)).toBeVisible()
  await page.goto('/#/training')
  await page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Metrika Klient' }) }).getByRole('link', { name: /Plán A/ }).click()
  await page.getByRole('button', { name: 'Spustiť tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Hotové série: 0 z 3' })).toBeVisible() // the figures roll, their text is for screen readers
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect(page.getByRole('img', { name: 'Hotové série: 1 z 3' })).toBeVisible() // the figures roll, their text is for screen readers
  await expect(page.getByText('600 kg')).toBeVisible()
  await expectAccessible(page)
})

test('Dashboard: the latest workouts of everyone, and the newest can be repeated', async ({ page }) => {
  // two clients with one workout each, so both are "recent" and have something to repeat
  await page.goto('/#/profile/import')
  for (const [name, day] of [['Ala Prvá', 1], ['Boris Druhý', 2]] as const) {
    const csv = CSV.replace(/Dec 9/g, 'Dec ' + (day + 6)).replace(/Plán A/g, 'Tlak ' + day)
    await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: name + '.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await page.getByRole('button', { name: 'Importovať' }).click()
    await expect(page.getByText(/Hotovo/)).toBeVisible()
    await page.goto('/#/profile/import')
  }
  // the dashboard: the latest workouts of everyone, and the newest can be repeated
  await page.goto('/#/')
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  await expectAccessible(page)
  const latest = page.getByRole('region', { name: 'Posledné tréningy' })
  await expect(latest.getByRole('link')).toHaveCount(3) // the three newest of the four
  await page.getByRole('button', { name: 'Zopakovať tento tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await expect(page.locator('main p').filter({ hasText: /^(Ala Prvá|Boris Druhý)$/ })).toBeVisible() // for whoever trained last
})

test('Training tab: routines of everyone, narrowed to one client with the chips, and an empty workout asks for whom', async ({ page }) => {
  await page.goto('/#/profile/import')
  for (const [name, day] of [['Ala Prvá', 1], ['Boris Druhý', 2]] as const) {
    const csv = CSV.replace(/Plán A/g, 'Tlak ' + day)
    await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: name + '.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await page.getByRole('button', { name: 'Importovať' }).click()
    await expect(page.getByText(/Hotovo/)).toBeVisible()
    await page.goto('/#/profile/import')
  }
  await page.goto('/#/training')
  const list = page.getByRole('list', { name: 'Všetky rutiny' })
  await expect(list.getByRole('link')).toHaveCount(2)
  const picker = page.getByRole('button', { name: /^Čie rutiny zobraziť/ })
  await picker.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Ala Prvá' }).click()
  await expect(picker).toHaveAccessibleName('Čie rutiny zobraziť: Ala Prvá')
  await expect(list.getByRole('link')).toHaveCount(1)
  await expect(list.getByRole('link', { name: /Tlak 1/ })).toBeVisible()
  await expectAccessible(page)

  // with everyone chosen, an empty workout asks whose it is
  await picker.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Všetci' }).click()
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Boris Druhý/ }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await expect(page.locator('main p').filter({ hasText: /^Boris Druhý$/ })).toBeVisible()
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
  await sheet.getByLabel('Hodina').selectOption('23')
  await expect(sheet.getByLabel('Minúta').locator('option')).toHaveCount(12) // every five minutes
  await sheet.getByLabel('Minúta').selectOption('55')
  // the button greys out for a moment while the client's routines load, and fades back in
  await expect(sheet.getByRole('button', { name: 'Naplánovať' })).toBeEnabled()
  await page.waitForTimeout(300)
  await expectAccessible(page)
  await sheet.getByRole('button', { name: 'Naplánovať' }).click()
  await expect(page.getByText('Tréning naplánovaný.')).toBeVisible()
  const row = page.getByRole('button', { name: /Zajtra.*23:55.*Plán A.*Plán Klient/ })
  await expect(row).toBeVisible()
  await expect(page.getByText('Dnes nie je nič naplánované.')).toBeVisible()

  // move it to today: it is now in "Dnes", and starts from there
  await row.click()
  await expect(page.getByRole('dialog').getByLabel('Hodina')).toHaveValue('23')
  await expect(page.getByRole('dialog').getByLabel('Minúta')).toHaveValue('55')
  // no email yet: the calendar link still works, and says there is nobody to invite
  await expect(page.getByRole('dialog').getByText(/nemá vyplnený e-mail/)).toBeVisible()
  await page.getByRole('dialog').getByLabel('Dátum').fill(await iso(0))
  await page.getByRole('dialog').getByRole('button', { name: 'Uložiť zmenu' }).click()
  await expect(page.getByRole('link', { name: /Plán Klient.*23:55 · Naplánovaný tréning/ })).toBeVisible()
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
  // the link is built once the saved gym address has been read, which can take a moment on a busy machine
  await expect(link).toHaveAttribute('href', /location=/)
  const href = new URL((await link.getAttribute('href'))!)
  expect(href.origin + href.pathname).toBe('https://calendar.google.com/calendar/render')
  expect(href.searchParams.get('add')).toBe('klient@example.com')
  expect(href.searchParams.get('location')).toBe('ZAUKO GYM, Hlavná 1, Košice')
  expect(href.searchParams.get('dates')).toMatch(/^\d{8}T235500\/\d{8}T005500$/)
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
  await page.goto('/#/training')
  // the open client is "Ja"; the routine belongs to the imported client
  await page.getByRole('list', { name: 'Všetky rutiny' }).getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Cudzí Klient' }) }).getByRole('link', { name: /Plán A/ }).click()
  await page.getByRole('link', { name: 'Upraviť' }).click()
  await expect(page.getByLabel('Názov rutiny')).toHaveValue('Plán A') // loaded
  await page.getByLabel('Názov rutiny').fill('Plán Z')
  await page.getByRole('button', { name: 'Uložiť' }).click()
  await expect(page).toHaveURL(/#\/training$/) // saved
  await page.goto('/#/training')
  await expect(page.getByRole('list', { name: 'Všetky rutiny' }).getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Cudzí Klient' }) }).getByRole('link', { name: /Plán Z/ })).toBeVisible()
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

test('a payment dated in the past pays for the workouts done since, and the credit shows it', async ({ page }) => {
  await page.goto('/#/profile/import')
  const d = new Date()
  d.setDate(d.getDate() - 2)
  const when = d.toLocaleString('en-US', { month: 'short' }) + ' ' + d.getDate() + ', ' + d.getFullYear() + ', 4:10 PM'
  const csv = CSV.replace(/Dec 9, 2026, 4:10 PM/g, when).replace(/Dec 9, 2026, 5:07 PM/g, when.replace('4:10', '5:07'))
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Petra Cenová.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo/)).toBeVisible()

  await page.goto('/#/clients')
  await page.getByRole('link', { name: /Petra Cenová/ }).click()
  await page.getByRole('button', { name: 'Upraviť klienta' }).click()
  await page.getByLabel('Cena za 1 tréning (€)').fill('25')
  await page.getByRole('button', { name: 'Uložiť', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0) // the new price is saved before the payment counts with it

  await page.getByRole('tab', { name: 'Platby' }).click()
  await page.getByRole('button', { name: 'Pridať platbu' }).click()
  const sheet = page.getByRole('dialog', { name: 'Nová platba' })
  await sheet.getByLabel('Suma (€)').fill('100')
  const before = new Date(); before.setDate(before.getDate() - 5)
  await sheet.getByLabel('Dátum').fill(before.toLocaleDateString('sv-SE'))
  const tick = sheet.getByRole('checkbox', { name: /Odpočítať odtrénované tréningy/ })
  await expect(tick).toBeChecked()
  await expect(sheet.getByText(/1 tréning po 25\s€ = 25\s€/)).toBeVisible()
  await sheet.getByRole('button', { name: 'Pridať platbu' }).click()
  await expect(page.getByText('Platba pridaná.')).toBeVisible()
  await expect(page.getByText('Zostáva 3 tréningy').first()).toBeVisible() // 100 € = 4 sessions, one already trained
})

test('archived clients move to their own tab, and come back from it', async ({ page }) => {
  await page.goto('/#/profile/import')
  await page.getByLabel('Mená klientov').fill(['Ala Prvá', 'Boris Druhý'].join('\n'))
  await page.getByRole('button', { name: 'Pridať klientov' }).click()
  await page.goto('/#/clients')
  // nobody archived: no tabs
  await expect(page.getByRole('tab')).toHaveCount(0)
  await page.getByRole('link', { name: /Ala Prvá/ }).first().click()
  await page.getByRole('button', { name: 'Ďalšie možnosti' }).click()
  await page.getByRole('button', { name: 'Archivovať klienta' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Archivovať', exact: true }).click()
  await expect(page.getByRole('tab', { name: /^Aktívni/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('link', { name: /Boris Druhý/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Ala Prvá/ })).toHaveCount(0)
  await page.getByRole('tab', { name: /^Archivovaní/ }).click()
  await expect(page.getByRole('link', { name: /Ala Prvá/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Boris Druhý/ })).toHaveCount(0)
  await expectAccessible(page)
})

test('sticky headers stay below the iPhone status bar', { tag: '@safari' }, async ({ page }) => {
  await page.goto('/#/routines/new')
  await page.addStyleTag({ content: ':root { --safe-top: 47px !important }' })
  const top = (sel: string) => page.evaluate((q) => getComputedStyle(document.querySelector(q)!).top, sel)
  await expect(page.locator('main header.sticky')).toBeVisible()
  expect(await top('main header.sticky')).toBe('47px')
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  expect(await top('main div.sticky')).toBe('47px')
})

test('an exercise in the library opens its detail, and back keeps the search', async ({ page }) => {
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('drep')
  await page.getByRole('link', { name: /^Bulharský drep/ }).click()
  await expect(page.getByRole('heading', { name: 'Bulharský drep' })).toBeVisible()
  await page.getByRole('button', { name: 'Späť' }).click()
  await expect(page.getByLabel('Hľadať cvik')).toHaveValue('drep')
  await expect(page.getByRole('link', { name: /^Bulharský drep/ })).toBeVisible()
})
