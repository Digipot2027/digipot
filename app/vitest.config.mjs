import { defineConfig } from 'vitest/config'

// Unit tests voor de platformlaag van de app (opslag, logging, delen, config).
// Native modules (expo-secure-store, react-native, Sentry, PostHog) worden per
// test gemockt; er draait geen React Native-runtime. Schermen en hooks met
// Supabase/realtime worden later met e2e (Maestro) gedekt — zie TO §18.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['test/**/*.test.js'],
    setupFiles: './test/setup.js',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**/*.{js,jsx}', 'config/**'],
      // Coverage-gate (TO 9.30): 'niet dalen', zelfde regel als web. Sinds TO 9.30
      // telt alle app-code mee (eerder alleen utils/config: vertekend 95%).
      // Schermen en hooks worden vooral via Maestro gedekt (telt hier niet mee).
      thresholds: { lines: 21, functions: 17, statements: 21, branches: 16 },
    },
  },
})
