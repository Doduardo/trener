import { defineConfig, devices } from '@playwright/test'

// The tests run against the production build, served locally: that is what the phone gets, service worker included.
// Two builds: the local-only app (no server configured, no login) for most tests, and the signed-in app with the
// real project address, whose network is replaced by a fake server in the test (e2e/sync.spec.ts).
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { ...devices['Pixel 7'], locale: 'sk-SK', reducedMotion: 'reduce', trace: 'retain-on-failure', serviceWorkers: 'allow' },
  projects: [
    { name: 'phone', testIgnore: /sync\.spec/, use: { browserName: 'chromium', baseURL: 'http://localhost:4179' } },
    // Safari's engine (WebKit) on an iPhone 13: needs `npx playwright install webkit` once. It runs only the tests
    // tagged @safari (the main flow and what Safari does its own way); IPHONE_ALL=1 runs the whole set on it
    { name: 'iphone', testIgnore: /sync\.spec/, grep: process.env.IPHONE_ALL ? undefined : /@safari/, use: { ...devices['iPhone 13'], locale: 'sk-SK', reducedMotion: 'reduce', baseURL: 'http://localhost:4179' } },
    { name: 'signed-in', testMatch: /sync\.spec/, use: { browserName: 'chromium', baseURL: 'http://localhost:4180' } },
  ],
  webServer: [
    {
      command: 'npx vite build --outDir dist-e2e-local && npx vite preview --outDir dist-e2e-local --port 4179 --strictPort --bypass-lock',
      env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
      url: 'http://localhost:4179',
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: 'npx vite build --outDir dist-e2e-signed && npx vite preview --outDir dist-e2e-signed --port 4180 --strictPort --bypass-lock',
      // a made-up public key (the test replaces the browser's push service), so the notification setting is offered
      env: { VITE_VAPID_PUBLIC_KEY: 'BND22MrTzeOWtSz-GGY3ubfMeI5FpRVISOTizhB6oFGMGjrOiRhfBhy_F6gAOB4qzMAcw6wijVY2IQbLmkYWvCs' },
      url: 'http://localhost:4180',
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
})
