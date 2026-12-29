import type { Page } from '@playwright/test'
import { expect, expectAccessible, test } from './fixtures'

const HEAD = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"'
const row = (title: string, day: number, exercise: string, kg: number, reps: number) => `"${title}","Oct ${day}, 2026, 4:10 PM","Oct ${day}, 2026, 5:07 PM","","${exercise}",,"",0,"normal",${kg},${reps},,,`
const CSV = [
  HEAD,
  ...[[1, 20], [5, 40], [9, 30]].map(([d, kg]) => row('Fullbody A', d, 'Squat (Machine)', kg, 10)),
  ...[[2, 100], [6, 110], [10, 150]].map(([d, kg]) => row('Fullbody B', d, 'Leg Press (Machine)', kg, 12)),
].join('\n')

async function openReport(page: Page) {
  await page.goto('/#/profile/import')
  await page.getByLabel('Vybrať súbor CSV s tréningami').setInputFiles({ name: 'Skúšobný Klient.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) })
  await page.getByRole('button', { name: 'Importovať' }).click()
  await page.getByRole('link', { name: 'Otvoriť klienta' }).click()
  await page.getByRole('link', { name: /Výkaz a tlač/ }).click()
}

test('the report has a page per workout, a total, and keeps the note with the client', async ({ page }) => {
  await openReport(page)
  const paper = page.getByRole('region', { name: 'Náhľad výkazu' })
  await expect(paper.getByRole('heading', { level: 2 })).toHaveText(['Fullbody A', 'Fullbody B', 'Celkový výkon'])
  const squat = paper.getByRole('article').first()
  await expect(squat).toContainText('+50 %')
  await expect(squat).toContainText('Začiatok: 20 kg × 10, teraz: 30 kg × 10')
  await expect(squat).toContainText('Najvyššia váha: 40 kg × 10 (5. 10.)')
  await expect(paper).toContainText('1. okt 2026 až 10. okt 2026')
  await expect(paper).toContainText('za 6 tréningov')
  await expect(paper.getByRole('heading', { name: 'Poznámky trénera' })).toHaveCount(0)

  await page.getByLabel('Nadpis poznámky').fill('Nadpis na skúšku')
  await page.getByLabel('Poznámka trénera').fill('Prvý odsek.\n\nDruhý odsek.')
  await expect(paper.getByRole('heading', { name: 'Poznámky trénera' })).toBeVisible()
  await expectAccessible(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  const tooLong = page.getByRole('alert').filter({ hasText: 'nezmestí' })
  await expect(tooLong).toHaveCount(0)
  await page.getByLabel('Poznámka trénera').fill(Array(30).fill('Riadok').join('\n'))
  await expect(tooLong).toBeVisible()
  await page.getByLabel('Poznámka trénera').fill('Prvý odsek.\n\nDruhý odsek.')
  await expect(tooLong).toHaveCount(0)

  await page.reload()
  await expect(page.getByLabel('Poznámka trénera')).toHaveValue('Prvý odsek.\n\nDruhý odsek.')
  await expect(paper).toContainText('Druhý odsek.')
})

for (const [where, width] of [['a phone', 412], ['a computer', 1280]] as const) {
  test('it prints one A4 sheet per page, from the edge of the paper, on ' + where, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await openReport(page)
    const paper = page.getByRole('region', { name: 'Náhľad výkazu' })
    await expect(paper).toBeVisible()
    const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1')
    expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(3)
    // the same layout as on paper: the first sheet starts in the corner
    await page.emulateMedia({ media: 'print' })
    await page.setViewportSize({ width: 794, height: 1122 })
    expect(await paper.locator('section').first().evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height] })).toEqual([0, 0, 794, 1122])
  })
}

test('the logo from settings is on the report, and without it the name of the gym', async ({ page }) => {
  await page.goto('/#/profile/settings')
  await page.getByLabel('Názov fitka').fill('Skúšobné fitko')
  const picker = page.getByLabel('Vybrať obrázok loga')
  await picker.setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') })
  await expect(page.getByRole('alert').filter({ hasText: 'nepodarilo načítať' })).toBeVisible()
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="500"><rect width="2000" height="500" fill="#222"/></svg>'
  await picker.setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) })
  const shown = page.getByRole('img', { name: 'Logo fitka' })
  await expect(shown).toBeVisible()
  expect(await shown.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([780, 195])
  await expectAccessible(page)

  await openReport(page)
  const paper = page.getByRole('region', { name: 'Náhľad výkazu' })
  await expect(paper.getByRole('img', { name: 'Skúšobné fitko' })).toHaveCount(3)
  await page.getByLabel('Logo fitka v hlavičke').uncheck()
  await expect(paper.getByRole('img', { name: 'Skúšobné fitko' })).toHaveCount(0)
  await expect(paper.getByText('Skúšobné fitko')).toHaveCount(6)
})
