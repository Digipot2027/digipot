import { defineConfig } from 'vitest/config'

// Gedeelde logica is platformonafhankelijk: tests draaien in een kale Node-omgeving.
// Daarmee wordt ook afgedwongen dat shared/ geen browser-API's (window, document,
// localStorage) gebruikt — die bestaan niet in React Native.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['test/**/*.test.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**'],
      // Coverage-gate (TO 9.30): shared/ bevat de geld- en regellogica voor web en
      // app en moet volledig gedekt zijn. Onbereikbare vangnetten zijn met een
      // /* v8 ignore */ + reden uitgesloten; branches 99% door twee verdedigende
      // takken in berekenEindafrekening/berekenVereffening (zie TO §18).
      thresholds: { lines: 100, functions: 100, statements: 99, branches: 99 },
    },
  },
})
