import { defineConfig, devices } from '@playwright/test'

/** scripts/check.sh starts one server for all parts and passes its address. */
const url = process.env.E2E_URL ?? 'http://localhost:4173'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'line',
  outputDir: `test-results/${process.env.E2E_PART ?? 'all'}`,
  // The hint to install the app has its own test.
  use: { storageState: { cookies: [], origins: [{ origin: url, localStorage: [{ name: 'install-later', value: '1' }] }] }, baseURL: url, locale: 'de-DE', trace: 'retain-on-failure' },
webServer: process.env.E2E_URL ? undefined : { command: 'pnpm exec vite build && pnpm exec vite preview --port 4173 --strictPort', url, reuseExistingServer: false },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 15'], browserName: 'webkit' }, testIgnore: /wide|cloud/ },
    { name: 'klein', use: { ...devices['iPhone SE (3rd gen)'], browserName: 'webkit' }, testMatch: /learn/ },
    { name: 'chrome', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } }, testMatch: /wide|a11y|offline/, grepInvert: /installing/ },
    // Needs a build with VITE_SUPABASE_URL=https://example.supabase.co, see scripts/check.sh.
    { name: 'cloud', use: { ...devices['iPhone 15'], browserName: 'webkit' }, testMatch: /cloud/ },
    { name: 'ipad', use: { ...devices['iPad Pro 11 landscape'], browserName: 'webkit' }, testMatch: /wide/ },
  ],
})
