/**
 * e2eOmgeving — e2e-tests mogen nooit tegen productie draaien en de sleutels
 * moeten bij het testproject horen (traject 13).
 *
 *   EO-01  productie-URL → Error, run stopt
 *   EO-02  lege URL → Error met uitleg
 *   EO-03  testproject met juiste sleutels → doorgelaten
 *   EO-04  anon-sleutel in de service-plek → Error (rol anon i.p.v. service_role)
 *   EO-05  sleutels omgewisseld → Error op beide
 *   EO-06  sleutel van een ander project → Error
 *   EO-07  ontbrekende service-sleutel → Error
 *   EO-08  nieuwe sleutelvormen (sb_publishable_/sb_secret_) → doorgelaten
 *   EO-09  foutmelding bevat nooit de sleutel zelf
 */
import { describe, it, expect } from 'vitest'
import { laadE2eOmgeving, PRODUCTIE_REF } from '../../e2e/omgeving.js'

const TEST_REF = 'xmeekhevvgagbcxdkvuy'
const URL_TEST = `https://${TEST_REF}.supabase.co`
const base64url = (tekst) => btoa(tekst).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const jwt = (claims) => 'eyJhbGciOiJIUzI1NiJ9.' + base64url(JSON.stringify(claims)) + '.handtekening'
const ANON = jwt({ role: 'anon', ref: TEST_REF })
const SERVICE = jwt({ role: 'service_role', ref: TEST_REF })
const opties = { laadBestand: false }
const env = (extra = {}) => ({
  VITE_SUPABASE_URL: URL_TEST, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, ...extra,
})

describe('laadE2eOmgeving', () => {
  it('EO-01: weigert de productie-URL', () => {
    expect(() => laadE2eOmgeving(env({ VITE_SUPABASE_URL: `https://${PRODUCTIE_REF}.supabase.co` }), opties))
      .toThrow(/PRODUCTIE/)
  })
  it('EO-02: weigert een ontbrekende URL', () => {
    expect(() => laadE2eOmgeving({}, opties)).toThrow(/ontbreekt/)
  })
  it('EO-03: laat het testproject met juiste sleutels door', () => {
    expect(laadE2eOmgeving(env(), opties)).toBe(URL_TEST)
  })
  it('EO-04: anon-sleutel op de service-plek', () => {
    expect(() => laadE2eOmgeving(env({ SUPABASE_SERVICE_ROLE_KEY: ANON }), opties))
      .toThrow(/SUPABASE_SERVICE_ROLE_KEY heeft rol "anon"/)
  })
  it('EO-05: sleutels omgewisseld', () => {
    const fout = (() => { try { laadE2eOmgeving(env({ VITE_SUPABASE_ANON_KEY: SERVICE, SUPABASE_SERVICE_ROLE_KEY: ANON }), opties) } catch (e) { return e.message } })()
    expect(fout).toMatch(/VITE_SUPABASE_ANON_KEY heeft rol "service_role"/)
    expect(fout).toMatch(/SUPABASE_SERVICE_ROLE_KEY heeft rol "anon"/)
  })
  it('EO-06: sleutel van een ander project', () => {
    expect(() => laadE2eOmgeving(env({ VITE_SUPABASE_ANON_KEY: jwt({ role: 'anon', ref: 'anderproject' }) }), opties))
      .toThrow(/hoort bij project anderproject/)
  })
  it('EO-07: ontbrekende service-sleutel', () => {
    expect(() => laadE2eOmgeving(env({ SUPABASE_SERVICE_ROLE_KEY: '' }), opties)).toThrow(/E2E_SUPABASE_SERVICE_ROLE_KEY/)
  })
  it('EO-08: nieuwe sleutelvormen', () => {
    expect(laadE2eOmgeving(env({ VITE_SUPABASE_ANON_KEY: 'sb_publishable_x', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_y' }), opties)).toBe(URL_TEST)
    expect(() => laadE2eOmgeving(env({ SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_x' }), opties)).toThrow(/sb_secret_/)
  })
  it('EO-09: foutmelding bevat nooit de sleutel', () => {
    try { laadE2eOmgeving(env({ SUPABASE_SERVICE_ROLE_KEY: ANON }), opties) } catch (e) {
      expect(e.message).not.toContain(ANON)
    }
  })
})
