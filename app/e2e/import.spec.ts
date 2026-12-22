import { expect, expectAccessible, test } from './fixtures'

const HEAD = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"'
const CSV = [
  HEAD,
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","","Squat (Machine)",,"",0,"normal",60,10,,,',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","","Squat (Machine)",,"",1,"normal",60,9,,,',
  '"Plán A","Dec 9, 2026, 4:10 PM","Dec 9, 2026, 5:07 PM","","Hollow Hold",,"",0,"normal",,,,45,',
  '"Plán B","Dec 2, 2026, 4:10 PM","Dec 2, 2026, 5:00 PM","","Squat (Machine)",,"",0,"normal",55,10,,,',
].join('\n')

test('importing a CSV: preview first, then the client has the workouts, and a second import adds nothing', async ({ page }) => {
  await page.goto('/#/profile/import')
  const file = { name: 'Ala Pekárová.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) }
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles(file)

  await expect(page.getByText(/Pridá sa 2 tréningy \(4 sérií\)/)).toBeVisible()
  await expect(page.getByLabel('Meno nového klienta')).toHaveValue('Ala Pekárová')
  await expectAccessible(page)
  // nothing is stored before the confirmation
  await page.goto('/#/clients')
  await expect(page.getByText('Ala Pekárová')).toHaveCount(0)

  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles(file)
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo: 2 tréningy pre klienta Ala Pekárová/)).toBeVisible()
  await page.getByRole('link', { name: 'Otvoriť klienta' }).click()
  await expect(page.getByRole('heading', { name: 'Ala Pekárová', level: 1 })).toBeVisible()

  // the same file again for the same client: nothing new
  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles(file)
  await page.getByLabel('Komu patria tieto tréningy').selectOption({ label: 'Ala Pekárová' })
  await expect(page.getByText(/už tento klient má/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Importovať' })).toBeDisabled()
})

test('a file that is not an export is refused with a sentence', async ({ page }) => {
  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('hello') })
  await expect(page.getByRole('alert').filter({ hasText: /nevyzerá ako export/ })).toBeVisible()
})

test('several clients at once from a list of names', async ({ page }) => {
  await page.goto('/#/profile/import')
  await page.getByLabel('Mená klientov').fill('Ala Testová\nZdenko Skúšobný\n')
  await expect(page.getByText('Pridá sa 2 mená.')).toBeVisible()
  await page.getByRole('button', { name: 'Pridať klientov' }).click()
  await expect(page.getByText(/Pridaných 2 klienti/)).toBeVisible()
  await page.goto('/#/clients')
  await expect(page.getByText('Ala Testová')).toBeVisible()
  await expect(page.getByText('Zdenko Skúšobný')).toBeVisible()
})

test('after an import, a plan can be made from the client history', async ({ page }) => {
  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Plánový Klient.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await page.getByRole('link', { name: 'Otvoriť klienta' }).click()
  await page.getByRole('tab', { name: 'Rutiny' }).click()
  await expect(page.getByRole('heading', { name: 'Rutiny' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Plán A/ })).toBeVisible()
  await page.getByRole('button', { name: 'Plán z histórie' }).click()
  await expect(page.getByRole('textbox', { name: 'Názov plánu' })).toHaveValue('Typický týždeň z histórie')
})

test('the Workout tab lists every routine in one list, opening one shows it first, and starting it trains that client', async ({ page }) => {
  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Klient Domovský.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo: 2 tréningy/)).toBeVisible()

  await page.goto('/#/training')
  const list = page.getByRole('list', { name: 'Všetky rutiny' })
  await expect(list.getByRole('link')).toHaveCount(2) // no folders to open: everything is there
  await expect(list.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Klient Domovský' }) }).getByRole('link', { name: /Plán A/ })).toBeVisible()
  await list.getByRole('link', { name: /Plán A/ }).click()

  // tapping a routine shows it, it does not start
  await expect(page).toHaveURL(/#\/routines\/[^/]+$/)
  await expect(page.getByRole('heading', { name: 'Plán A', level: 1 })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Cviky v rutine' }).getByRole('heading')).not.toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Upraviť' })).toBeVisible()
  await page.getByRole('button', { name: 'Spustiť tréning' }).click()
  await expect(page).toHaveURL(/#\/workout$/)
  await expect(page.getByText('Klient Domovský').first()).toBeVisible()
})

test('History shows every client and can be narrowed to one, and the client page has the same history in a tab', async ({ page }) => {
  await page.goto('/#/profile/import')
  for (const [name, body] of [
    ['Ala Prvá', CSV],
    ['Boris Druhý', CSV.replace(/Plán A/g, 'Plán C').replace(/Plán B/g, 'Plán D')],
  ] as const) {
    await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: name + '.csv', mimeType: 'text/csv', buffer: Buffer.from(body) })
    await page.getByRole('button', { name: 'Importovať' }).click()
    await expect(page.getByText(/Hotovo/)).toBeVisible()
    await page.goto('/#/profile/import')
  }

  await page.goto('/#/history')
  await expect(page.getByRole('heading', { name: 'História', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Čí tréningy zobraziť: Všetci' })).toBeVisible()
  // four workouts, each card says whose it is
  await expect(page.getByRole('link', { name: /Plán A/ })).toHaveCount(1)
  await expect(page.getByRole('link', { name: /Plán C/ })).toHaveCount(1)
  await expect(page.getByRole('link', { name: /Ala Prvá/ })).toHaveCount(2)
  await expectAccessible(page)

  await page.getByRole('button', { name: /^Čí tréningy zobraziť/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Boris Druhý' }).click()
  await expect(page.getByRole('link', { name: /Plán C/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Plán A/ })).toHaveCount(0)
  // the choice is remembered
  await page.reload()
  await expect(page.getByRole('button', { name: 'Čí tréningy zobraziť: Boris Druhý' })).toBeVisible()

  await page.goto('/#/clients')
  await page.getByRole('link', { name: /Ala Prvá/ }).click()
  await expect(page.getByText(/2 tréningy · naposledy/)).toBeVisible()
  await page.getByRole('tab', { name: 'História' }).click()
  await expect(page.getByRole('link', { name: /Plán A/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Plán C/ })).toHaveCount(0)
  await expectAccessible(page)
})

test('a workout that already is a routine shows a link to it instead of "Uložiť ako rutinu"', async ({ page }) => {
  await page.goto('/#/profile/import')
  const file = { name: 'Eva Rutinová.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) }
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles(file)
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo: 2 tréningy/)).toBeVisible()

  // the import made a routine called like the workout, so the workout is already one
  await page.goto('/#/history')
  await page.getByRole('button', { name: /Cviky: Plán A/ }).first().click().catch(() => {})
  await page.getByRole('link', { name: /Plán A/ }).first().click()
  await expect(page.getByRole('link', { name: 'Rutina: Plán A' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Uložiť ako rutinu' })).toHaveCount(0)

  // once the routine is deleted the button comes back
  await page.goto('/#/clients')
  await page.getByRole('link', { name: /Eva Rutinová/ }).click()
  await page.getByRole('button', { name: 'Rutiny a tréning' }).click()
  await expect(page.getByRole('heading', { name: 'Tréning', level: 1, exact: true })).toBeVisible()
  await page.goto('/#/routines/manage')
  await page.getByRole('button', { name: 'Možnosti rutiny Plán A' }).click()
  await page.getByRole('button', { name: 'Zmazať', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Zmazať rutinu' }).click()
  await page.goto('/#/history')
  await page.getByRole('link', { name: /Plán A/ }).first().click()
  await expect(page.getByRole('button', { name: 'Uložiť ako rutinu' })).toBeVisible()
})

test('the month stays at the top of a long history with its number of workouts, and a workout says whose it is', async ({ page }) => {
  await page.goto('/#/profile/import')
  const [head, line] = CSV.split('\n')
  const rows = Array.from({ length: 28 }, (_, i) => line.replace(/^"[^"]*","[^"]*","[^"]*"/, `"Tréning ${i + 1}","Oct ${i + 1}, 2025, 4:10 PM","Oct ${i + 1}, 2025, 5:00 PM"`))
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Dlhá História.csv', mimeType: 'text/csv', buffer: Buffer.from([head, ...rows].join('\n')) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo/)).toBeVisible()
  await page.goto('/#/history')
  const month = page.getByRole('heading', { name: 'október 2025' })
  await expect(page.getByRole('region', { name: 'október 2025' }).getByText('28 tréningov')).toBeVisible()
  await page.getByRole('heading', { name: 'Tréning 10', exact: true }).scrollIntoViewIfNeeded()
  await expect(month).toBeInViewport()
  await page.getByRole('heading', { name: 'Tréning 10', exact: true }).click()
  // the workout opens at its top, and going back returns to the same place in the list
  const owner = page.getByRole('link', { name: 'Dlhá História', exact: true })
  await expect(owner).toBeInViewport()
  await page.getByRole('button', { name: 'Späť na históriu' }).click()
  await expect(page.getByRole('heading', { name: 'Tréning 10', exact: true })).toBeInViewport()
  await page.getByRole('heading', { name: 'Tréning 10', exact: true }).click()
  await owner.click()
  await expect(page.getByRole('heading', { name: 'Dlhá História', level: 1 })).toBeVisible()
})
