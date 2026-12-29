import { expect, test } from './fixtures'

test('set rows are low, yet the fields and the tick take a tap over the whole row', async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('drep s činkou')
  await page.getByRole('checkbox', { name: /Drep s činkou/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  await page.getByRole('button', { name: 'Pridať sériu' }).click()
  const rows = page.locator('.set-row')
  await expect(rows).toHaveCount(2)
  const y = async (i: number) => (await rows.nth(i).boundingBox())!.y
  await expect.poll(async () => Math.round((await y(1)) - (await y(0)))).toBe(44)

  const box = (await rows.first().boundingBox())!
  const weight = rows.first().getByRole('textbox').first()
  const field = (await weight.boundingBox())!
  // just inside the row's edge, above the drawn field
  await page.mouse.click(field.x + field.width / 2, box.y + 2)
  await expect(weight).toBeFocused()
  await page.keyboard.type('60')
  await rows.first().getByRole('textbox').nth(1).fill('8')
  const tick = rows.first().getByRole('checkbox')
  const t = (await tick.boundingBox())!
  await page.mouse.click(t.x + t.width / 2, box.y + box.height - 2)
  await expect(tick).toBeChecked()
})
