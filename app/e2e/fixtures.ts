import AxeBuilder from '@axe-core/playwright'
import { expect, test as base } from '@playwright/test'
import type { Page } from '@playwright/test'

/** Every test fails on a console error, a page error or a failed request of the app itself. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('console', (m) => m.type() === 'error' && problems.push('console: ' + m.text()))
      page.on('pageerror', (e) => problems.push('pageerror: ' + e.message))
      page.on('response', (r) => r.status() >= 500 && problems.push('http ' + r.status() + ' ' + r.url()))
      await use(problems)
      expect(problems, 'errors seen while the test ran').toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

/** No serious or critical accessibility problem on the current screen. */
export async function expectAccessible(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(bad.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ') + ' [' + (n.any[0]?.message ?? '') + '] ' + n.html.slice(0, 120)).slice(0, 3).join(' | '))).toEqual([])
}

/** Run something against the app's own data layer, for setting up state a user would take a long time to click together. */
export async function seed<T>(page: Page, fn: string): Promise<T> {
  // The production build has no module paths to import, so the helpers are reached through the app's own IndexedDB
  return page.evaluate(fn) as Promise<T>
}
