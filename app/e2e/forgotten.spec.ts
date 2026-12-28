import { expect, expectAccessible, test } from './fixtures'

test('a workout left running says so, and is saved with the time of its last set', { tag: '@safari' }, async ({ page }) => {
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('kliky')
  await page.getByRole('checkbox', { name: /^Kliky/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('10')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect(page.getByText(/Tréning stále beží/)).toHaveCount(0)

  // two days pass: the workout started 48 hours ago and its only set was ticked 50 minutes later
  await page.waitForTimeout(500)
  await page.evaluate(
    () =>
      new Promise<void>((done, fail) => {
        const open = indexedDB.open('coach-log')
        open.onerror = () => fail(open.error)
        open.onsuccess = () => {
          const start = Date.now() - 48 * 3_600_000
          const tx = open.result.transaction(['workouts', 'workout_sets'], 'readwrite')
          const each = (store: string, change: (row: Record<string, unknown>) => void) => {
            tx.objectStore(store).openCursor().onsuccess = (e) => {
              const c = (e.target as IDBRequest<IDBCursorWithValue | null>).result
              if (!c) return
              const row = c.value
              change(row)
              c.update(row)
              c.continue()
            }
          }
          each('workouts', (w) => Object.assign(w, { started_at: start, rest_ends_at: null }))
          each('workout_sets', (s) => Object.assign(s, { completed_at: start + 50 * 60_000 }))
          tx.oncomplete = () => (open.result.close(), done())
          tx.onerror = () => fail(tx.error)
        }
      }),
  )
  await page.goto('/#/')
  await page.reload()
  // the strip on every other screen
  await expect(page.getByText('Stále beží. Nezabudni ho ukončiť.')).toBeVisible()
  await page.getByRole('button', { name: /Späť do prebiehajúceho tréningu/ }).click()
  await expect(page.getByText(/Tréning stále beží, hoci už 47 h 10 min/)).toBeVisible()
  await expectAccessible(page)
  await page.screenshot({ path: 'test-results/forgotten-workout.png' })
  await page.getByRole('button', { name: 'Ukončiť tréning' }).click()
  await expect(page.getByText(/Trvanie počítame po poslednú odškrtnutú sériu/)).toBeVisible()
  await expect(page.locator('dl').getByText('50 min')).toBeVisible()
  await expectAccessible(page)
  await page.screenshot({ path: 'test-results/forgotten-finish.png' })
  await page.getByRole('button', { name: 'Uložiť tréning' }).click()
  await expect(page).toHaveURL(/#\/history$/)
  await page.locator('a[href*="#/history/"]').first().click()
  await expect(page.getByText(/50 min/).first()).toBeVisible()
})
