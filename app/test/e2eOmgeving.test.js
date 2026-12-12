import { describe, it, expect, afterEach } from 'vitest'
import { createRequire } from 'module'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'
import * as webTestomgeving from '../../web/e2e/testomgeving.js'

const require = createRequire(import.meta.url)
const __dirname = dirname(fileURLToPath(import.meta.url))
const {
  PRODUCTIE_REF, TEST_HOST, isE2eBuild, controleerE2eBuild, zonderTelemetrie,
} = require('../config/e2eOmgeving.js')

const TEST_URL = `https://${TEST_HOST}`
const PROD_URL = `https://${PRODUCTIE_REF}.supabase.co`

/** Laadt app.config.js opnieuw met een schone module-cache en de gegeven env. */
function laadAppConfig(env) {
  const bewaard = { ...process.env }
  for (const k of ['DIGIPOT_E2E', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'APP_SENTRY_DSN',
    'VITE_POSTHOG_KEY', 'VITE_POSTHOG_HOST', 'SUPABASE_SERVICE_ROLE_KEY']) delete process.env[k]
  Object.assign(process.env, env)
  const pad = require.resolve('../app.config.js')
  delete require.cache[pad]
  try {
    return require(pad)({ config: {} })
  } finally {
    delete require.cache[pad]
    for (const k of Object.keys(process.env)) if (!(k in bewaard)) delete process.env[k]
    Object.assign(process.env, bewaard)
  }
}

describe('e2eOmgeving — vangnet e2e-build app (traject 15, securityreview M1)', () => {
  afterEach(() => { delete process.env.DIGIPOT_E2E })

  it('E2E-A1: alleen DIGIPOT_E2E=1 telt als e2e-build', () => {
    expect(isE2eBuild({ DIGIPOT_E2E: '1' })).toBe(true)
    expect(isE2eBuild({ DIGIPOT_E2E: 'true' })).toBe(false)
    expect(isE2eBuild({})).toBe(false)
  })

  it('E2E-A2: accepteert alleen de host van Digipot-test', () => {
    expect(controleerE2eBuild({ VITE_SUPABASE_URL: TEST_URL, VITE_SUPABASE_ANON_KEY: 'x' }))
      .toEqual({ host: TEST_HOST })
    expect(controleerE2eBuild({ VITE_SUPABASE_URL: TEST_URL.toUpperCase(), VITE_SUPABASE_ANON_KEY: 'x' }))
      .toEqual({ host: TEST_HOST })
  })

  it('E2E-A3: weigert productie met een eigen melding', () => {
    expect(() => controleerE2eBuild({ VITE_SUPABASE_URL: PROD_URL, VITE_SUPABASE_ANON_KEY: 'x' }))
      .toThrow(/productiedatabase/)
  })

  it('E2E-A4: weigert elke andere host (allowlist, ook look-alikes)', () => {
    for (const url of [
      'https://api.digipotapp.nl',
      `https://${TEST_HOST}.evil.example`,
      `https://evil-${TEST_HOST}`,
    ]) {
      expect(() => controleerE2eBuild({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: 'x' }))
        .toThrow(/alleen met/)
    }
  })

  it('E2E-A5: weigert ontbrekende of ongeldige waarden', () => {
    expect(() => controleerE2eBuild({ VITE_SUPABASE_ANON_KEY: 'x' })).toThrow(/VITE_SUPABASE_URL ontbreekt/)
    expect(() => controleerE2eBuild({ VITE_SUPABASE_URL: TEST_URL, VITE_SUPABASE_ANON_KEY: '  ' }))
      .toThrow(/VITE_SUPABASE_ANON_KEY ontbreekt/)
    expect(() => controleerE2eBuild({ VITE_SUPABASE_URL: 'geen url', VITE_SUPABASE_ANON_KEY: 'x' }))
      .toThrow(/geen geldige URL/)
  })

  it('E2E-A6: haalt Sentry en PostHog weg, laat Supabase staan', () => {
    expect(zonderTelemetrie({
      supabaseUrl: 'u', supabaseAnonKey: 'k', sentryDsn: 'd', posthogKey: 'p', posthogHost: 'h',
    })).toEqual({ supabaseUrl: 'u', supabaseAnonKey: 'k' })
  })

  it('E2E-A7: dezelfde allowlist als de web-e2e en het Maestro-script', () => {
    expect(TEST_HOST).toBe(webTestomgeving.TEST_HOST)
    expect(PRODUCTIE_REF).toBe(webTestomgeving.PRODUCTIE_REF)
    const script = readFileSync(resolve(__dirname, '../e2e/scripts/tweedeDeelnemer.js'), 'utf8')
    expect(script).toContain(`'${TEST_HOST}'`)
  })
})

describe('app.config — e2e-build', () => {
  it('E2E-B1: e2e-build tegen Digipot-test bevat geen Sentry, PostHog of service-sleutel', () => {
    const cfg = laadAppConfig({
      DIGIPOT_E2E: '1',
      VITE_SUPABASE_URL: TEST_URL,
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_test',
      APP_SENTRY_DSN: 'https://abc@sentry.example/1',
      VITE_POSTHOG_KEY: 'phc_test',
      VITE_POSTHOG_HOST: 'https://eu.posthog.com',
      SUPABASE_SERVICE_ROLE_KEY: 'GEHEIM',
    })
    expect(cfg.extra.supabaseUrl).toBe(TEST_URL)
    expect(cfg.extra).not.toHaveProperty('sentryDsn')
    expect(cfg.extra).not.toHaveProperty('posthogKey')
    expect(cfg.extra).not.toHaveProperty('posthogHost')
    expect(JSON.stringify(cfg)).not.toContain('GEHEIM')
  })

  it('E2E-B2: e2e-build tegen productie stopt al bij het laden van de config', () => {
    expect(() => laadAppConfig({
      DIGIPOT_E2E: '1', VITE_SUPABASE_URL: PROD_URL, VITE_SUPABASE_ANON_KEY: 'sb_publishable_test',
    })).toThrow(/productiedatabase/)
  })

  it('E2E-B3: gewone build houdt Sentry (geen regressie)', () => {
    const cfg = laadAppConfig({
      VITE_SUPABASE_URL: PROD_URL,
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_test',
      APP_SENTRY_DSN: 'https://abc@sentry.example/1',
    })
    expect(cfg.extra.sentryDsn).toBe('https://abc@sentry.example/1')
  })
})
