/**
 * Regressietest securityreview M1 — e2e-tests nooit tegen productie.
 *
 * controleerTestomgeving() (web/e2e/testomgeving.js) is het vangnet dat
 * playwright.config.js, global-setup en global-teardown aanroepen vóórdat er
 * testaccounts of testpotjes worden aangemaakt of opgeruimd.
 */
import { describe, it, expect } from 'vitest'
import {
  controleerTestomgeving,
  PRODUCTIE_REF,
  TEST_REF,
  TEST_HOST,
  TESTOMGEVING_BESTAND,
} from '../../e2e/testomgeving.js'

function env(overrides = {}) {
  return {
    VITE_SUPABASE_URL: `https://${TEST_REF}.supabase.co`,
    VITE_SUPABASE_ANON_KEY: 'anon-sleutel',
    SUPABASE_SERVICE_ROLE_KEY: 'service-sleutel',
    ...overrides,
  }
}

describe('controleerTestomgeving (M1)', () => {
  it('accepteert de testdatabase en geeft de project-ref terug', () => {
    expect(controleerTestomgeving(env())).toEqual({
      url: `https://${TEST_REF}.supabase.co`,
      ref: TEST_REF,
    })
  })

  it('weigert de productiedatabase', () => {
    expect(() =>
      controleerTestomgeving(env({ VITE_SUPABASE_URL: `https://${PRODUCTIE_REF}.supabase.co` }))
    ).toThrow(/productiedatabase/)
  })

  it('weigert productie ook met hoofdletters, pad of slash erachter', () => {
    expect(() =>
      controleerTestomgeving(env({ VITE_SUPABASE_URL: `HTTPS://${PRODUCTIE_REF.toUpperCase()}.SUPABASE.CO/rest/v1/` }))
    ).toThrow(/productiedatabase/)
  })

  it.each(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'])(
    'weigert als %s ontbreekt of leeg is, met verwijzing naar het lokale bestand',
    (naam) => {
      expect(() => controleerTestomgeving(env({ [naam]: undefined }))).toThrow(naam)
      expect(() => controleerTestomgeving(env({ [naam]: '   ' }))).toThrow(TESTOMGEVING_BESTAND)
    }
  )

  it('noemt alle ontbrekende variabelen tegelijk', () => {
    expect(() => controleerTestomgeving({})).toThrow(
      /VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY/
    )
  })

  it('weigert een ongeldige URL', () => {
    expect(() => controleerTestomgeving(env({ VITE_SUPABASE_URL: 'geen-url' }))).toThrow(/geen geldige URL/)
  })

  it.each([
    ['een eigen domein (bijv. voor productie)', 'https://api.digipotapp.nl'],
    ['een ander Supabase-project', 'https://abcdefghijklmnopqrst.supabase.co'],
    ['een host die de test-ref alleen bevat', `https://${TEST_REF}.supabase.co.aanvaller.nl`],
    ['een subdomein vóór de test-host', `https://x.${TEST_REF}.supabase.co`],
    ['localhost', 'http://localhost:54321'],
  ])('weigert %s (allowlist, traject 14)', (_omschrijving, url) => {
    expect(() => controleerTestomgeving(env({ VITE_SUPABASE_URL: url }))).toThrow(/alleen tegen de testdatabase/)
  })

  it('accepteert de test-host ook met hoofdletters en pad', () => {
    expect(controleerTestomgeving(env({ VITE_SUPABASE_URL: `HTTPS://${TEST_REF.toUpperCase()}.SUPABASE.CO/rest/v1/` })).ref).toBe(TEST_REF)
  })

  it('test-host is vastgezet op het project Digipot-test', () => {
    expect(TEST_HOST).toBe('xmeekhevvgagbcxdkvuy.supabase.co')
  })

  it('productie-ref komt overeen met het bekende productieproject', () => {
    // Wijzigt het productieproject, dan moet dit vangnet mee — bewust vastgezet.
    expect(PRODUCTIE_REF).toBe('aqeuehfjgnpytfibncwy')
  })
})
