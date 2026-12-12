import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // .env.local staat in de repo-root (gedeeld door web en toekomstige app),
  // niet in web/. Zonder envDir zou Vite hem na de monorepo-verhuizing niet vinden.
  envDir: '..',
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    // e2e/ expliciet uitsluiten — Playwright-bestanden gebruiken test.describe()
    // van @playwright/test, niet van Vitest. Zonder deze uitsluiting pikt Vitest
    // de spec-bestanden op en crasht op de onbekende Playwright-API.
    exclude: [
      '**/node_modules/**',
      'e2e/**',
      // Lege .js-stubs — vervangen door .jsx-equivalenten; bevatten geen tests
      'src/test/modalDeelnemen.dubbelSubmit.regressie.test.js',
      'src/test/modalTransactie.dubbelSubmit.regressie.test.js',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**/*.{js,jsx}'],
      // Coverage-gate (TO 9.30): 'niet dalen'. Drempels = gemeten stand, naar
      // beneden afgerond. Verhoog ze in dezelfde PR die de dekking verhoogt.
      // Pagina's en componenten zijn vooral via Playwright-e2e gedekt (telt hier niet mee).
      thresholds: { lines: 40, functions: 26, statements: 40, branches: 29 },
      exclude: ['src/test/**', 'src/main.jsx', 'src/supabaseClient.js', 'src/App.jsx'],
    },
  },
})
