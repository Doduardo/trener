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
  await page.goto('/#/profile')
  const file = { name: 'Ala Pekárová.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) }
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles(file)

  await expect(page.getByText(/Pridá sa 2 tréningy \(4 sérií\)/)).toBeVisible()
  await expect(page.getByLabel('Meno nového klienta')).toHaveValue('Ala Pekárová')
  await expectAccessible(page)
  // nothing is stored before the confirmation
  await page.goto('/#/clients')
  await expect(page.getByText('Ala Pekárová')).toHaveCount(0)

  await page.goto('/#/profile')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles(file)
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo: 2 tréningy pre klienta Ala Pekárová/)).toBeVisible()
  await page.getByRole('link', { name: 'Otvoriť klienta' }).click()
  await expect(page.getByRole('heading', { name: 'Ala Pekárová', level: 1 })).toBeVisible()

  // the same file again for the same client: nothing new
  await page.goto('/#/profile')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles(file)
  await page.getByLabel('Komu patria tieto tréningy').selectOption({ label: 'Ala Pekárová' })
  await expect(page.getByText(/už tento klient má/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Importovať' })).toBeDisabled()
})

test('a file that is not an export is refused with a sentence', async ({ page }) => {
  await page.goto('/#/profile')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('hello') })
  await expect(page.getByRole('alert').filter({ hasText: /nevyzerá ako export/ })).toBeVisible()
})

test('several clients at once from a list of names', async ({ page }) => {
  await page.goto('/#/profile')
  await page.getByLabel('Mená klientov').fill('Ala Testová\nZdenko Skúšobný\n')
  await expect(page.getByText('Pridá sa 2 mená.')).toBeVisible()
  await page.getByRole('button', { name: 'Pridať klientov' }).click()
  await expect(page.getByText(/Pridaných 2 klienti/)).toBeVisible()
  await page.goto('/#/clients')
  await expect(page.getByText('Ala Testová')).toBeVisible()
  await expect(page.getByText('Zdenko Skúšobný')).toBeVisible()
})

test('after an import, a plan can be made from the client history', async ({ page }) => {
  await page.goto('/#/profile')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Plánový Klient.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await page.getByRole('link', { name: 'Otvoriť klienta' }).click()
  await expect(page.getByRole('heading', { name: 'Rutiny' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Plán A/ })).toBeVisible()
  await page.getByRole('button', { name: 'Plán z histórie' }).click()
  await expect(page.getByRole('textbox', { name: 'Názov plánu' })).toHaveValue('Typický týždeň z histórie')
})

test('the Workout tab lists routines by client, and starting one trains that client', async ({ page }) => {
  await page.goto('/#/profile')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Klient Domovský.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await expect(page.getByText(/Hotovo: 2 tréningy/)).toBeVisible()

  await page.goto('/#/')
  const folder = page.getByRole('button', { name: /Klient Domovský \(2\)/ })
  await expect(folder).toHaveAttribute('aria-expanded', 'false') // not the client being trained, so closed
  await folder.click()
  await expect(folder).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('region', { name: 'Rutiny: Klient Domovský' }).getByRole('button', { name: 'Začať rutinu' }).first().click()
  await expect(page).toHaveURL(/#\/workout$/)
  await expect(page.getByText('Klient Domovský').first()).toBeVisible()
})
