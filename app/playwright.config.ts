import { defineConfig, devices } from '@playwright/test'

// The tests run against the production build, served locally: that is what the phone gets, service worker included.
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4179', ...devices['Pixel 7'], trace: 'retain-on-failure', serviceWorkers: 'allow' },
  projects: [{ name: 'phone', use: { browserName: 'chromium' } }],
  webServer: { command: 'npx vite build && npx vite preview --port 4179 --strictPort', url: 'http://localhost:4179', reuseExistingServer: false, timeout: 120_000 },
})
