/**
 * e2eOmgeving — e2e-tests mogen nooit tegen productie draaien (traject 13).
 *
 *   EO-01  productie-URL → Error, run stopt
 *   EO-02  lege URL → Error met uitleg
 *   EO-03  URL van het testproject → doorgelaten
 */
import { describe, it, expect } from 'vitest'
import { laadE2eOmgeving, PRODUCTIE_REF } from '../../e2e/omgeving.js'

const opties = { laadBestand: false }

describe('laadE2eOmgeving', () => {
  it('EO-01: weigert de productie-URL', () => {
    const env = { VITE_SUPABASE_URL: `https://${PRODUCTIE_REF}.supabase.co` }
    expect(() => laadE2eOmgeving(env, opties)).toThrow(/PRODUCTIE/)
  })
  it('EO-02: weigert een ontbrekende URL', () => {
    expect(() => laadE2eOmgeving({}, opties)).toThrow(/ontbreekt/)
  })
  it('EO-03: laat het testproject door', () => {
    const url = 'https://xmeekhevvgagbcxdkvuy.supabase.co'
    expect(laadE2eOmgeving({ VITE_SUPABASE_URL: url }, opties)).toBe(url)
  })
})
