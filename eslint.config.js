import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['**/dist', '**/coverage', '**/node_modules', 'web/playwright-report', 'web/test-results', 'app/.expo', 'app/ios', 'app/android', 'app/build']),

  // ── React/browser code (web/src/) ───────────────────────────────────────────
  {
    files: ['web/src/**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },

  // ── Gedeelde logica (shared/) ──────────────────────────────────────────────
  // Platformonafhankelijk: draait zowel in de browser (web) als in React Native
  // (app). Daarom bewust GEEN browser-globals — `window`, `document`,
  // `localStorage` e.d. geven hier een lint-fout (no-undef).
  {
    files: ['shared/src/**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      // Timers bestaan in browser én React Native; overige host-API's niet.
      globals: { ...globals.es2021, setTimeout: 'readonly', clearTimeout: 'readonly' },
      parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },
  {
    files: ['shared/test/**/*.js', 'shared/vitest.config.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.node, ...globals.vitest },
      parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },

  // ── Native app (app/src/) ───────────────────────────────────────────────────
  // React Native: géén browser-globals. `window`, `document`, `localStorage`,
  // `navigator` geven hier een lint-fout (no-undef) — gebruik de platformlaag in
  // app/src/utils/ (SecureStore, Share, Linking). Zo kan bijv. deelLink nooit
  // per ongeluk window.location gebruiken.
  {
    files: ['app/src/**/*.{js,jsx}'],
    extends: [js.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.es2021,
        __DEV__: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
      },
      parserOptions: { ecmaVersion: 'latest', ecmaFeatures: { jsx: true }, sourceType: 'module' },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },
  {
    files: ['app/test/**/*.js', 'app/vitest.config.mjs'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.node, ...globals.vitest },
      parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },
  // Expo-config wordt door de Expo CLI met require() geladen (CommonJS, Node).
  {
    files: ['app/app.config.js', 'app/config/**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: globals.node,
    },
  },

  // ── App-e2e (Maestro, traject 15) ─────────────────────────────────────────
  // Maestro-scripts draaien in GraalJS (geen Node, geen browser). Maestro levert
  // http, json en output; --env-waarden en runScript.env worden globals.
  {
    files: ['app/e2e/scripts/**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2015,
      sourceType: 'script',
      globals: {
        http: 'readonly', json: 'readonly', output: 'writable', maestro: 'readonly',
        SUPABASE_URL: 'readonly', SUPABASE_ANON_KEY: 'readonly', ACTIE: 'readonly',
      },
    },
  },
  {
    files: ['app/e2e/**/*.mjs'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.node,
      parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    },
  },

  // ── Node.js scripts (scripts/) ─────────────────────────────────────────────
  // Deze bestanden draaien in Node.js (CI, lokale tooling) — geen browser-globals.
  {
    files: ['scripts/**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.node,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },
])
