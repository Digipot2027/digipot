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
      include: ['src/utils/**', 'config/**'],
    },
  },
})
