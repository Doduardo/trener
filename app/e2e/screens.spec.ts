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
  await page.getByRole('button', { name: 'Metrika Klient (1)' }).click()
  await page.getByRole('button', { name: 'Začať rutinu' }).first().click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await expect(page.getByText('0 / 3')).toBeVisible()
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect(page.getByText('1 / 3')).toBeVisible()
  await expect(page.getByText('600 kg')).toBeVisible()
  await expectAccessible(page)
})
