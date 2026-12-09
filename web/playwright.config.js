import { defineConfig, devices } from '@playwright/test'
import { laadTestomgeving } from './e2e/testomgeving.js'

// M1: altijd de testdatabase (Digipot-test), nooit productie. Stopt de run
// direct als de omgeving ontbreekt of naar productie wijst.
laadTestomgeving()

// Eigen poort voor de e2e-server: een gewone `npm run dev` op 5173 praat met
// productie (.env.local) en mag nooit hergebruikt worden.
const E2E_POORT = 5174
const E2E_URL = `http://localhost:${E2E_POORT}`

const isCI = !!process.env.CI

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.js',
  globalTeardown: './e2e/global-teardown.js',
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: 1,
  reporter: [
    ['html', { open: 'never' }],
    ['list'],
    ['json', { outputFile: 'test-results/e2e-resultaat.json' }],
  ],

  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? E2E_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
    locale: 'nl-NL',
  },

  projects: isCI
    ? [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }]
    : [
        { name: 'chromium',       use: { ...devices['Desktop Chrome'] } },
        { name: 'webkit',         use: { ...devices['Desktop Safari'] } },
        { name: 'mobile-safari',  use: { ...devices['iPhone 14'] } },
        { name: 'android-chrome', use: { ...devices['Pixel 7'] } },
        { name: 'firefox',        use: { ...devices['Desktop Firefox'] } },
      ],

  webServer: {
    command: `npm run dev -- --port ${E2E_POORT} --strictPort`,
    url: E2E_URL,
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },
})
