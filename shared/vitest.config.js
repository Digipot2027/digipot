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
    },
  },
})
