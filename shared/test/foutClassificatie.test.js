import { describe, it, expect } from 'vitest'
import { naarError, bepaalFoutCode, isGebruikersFout } from '../src/foutClassificatie'

describe('naarError', () => {
  it('laat een Error-instantie ongemoeid', () => {
    const e = new Error('x')
    expect(naarError(e)).toBe(e)
  })

  it('zet een Supabase plain object om met code, hint en details', () => {
    const e = naarError({ code: '42501', message: 'permission denied', hint: 'h', details: 'd' })
    expect(e).toBeInstanceOf(Error)
    expect(e.message).toBe('permission denied')
    expect(e.supabaseCode).toBe('42501')
    expect(e.supabaseHint).toBe('h')
    expect(e.supabaseDetails).toBe('d')
  })

  it('valt terug op code als message ontbreekt', () => {
    expect(naarError({ code: 'PGRST116' }).message).toBe('PGRST116')
  })

  it('valt terug op JSON als message en code ontbreken', () => {
    expect(naarError({ foo: 1 }).message).toBe('{"foo":1}')
  })
})

describe('bepaalFoutCode', () => {
  it.each([
    ['SALDO_TE_LAAG', 'SALDO_TE_LAAG'],
    ['NIET_ACTIEF', 'NIET_ACTIEF'],
    ['NIET_GESTORT: afmelden kan pas na een storting', 'NIET_GESTORT'],
    ['POTJE_GESLOTEN: afmelden kan alleen in een open potje', 'POTJE_GESLOTEN'],
    ['duplicate key value violates unique constraint "deelnemers_potje_id_user_id_key"', 'DUPLICATE_DEELNEMER'],
    ['REQUEST_TIMEOUT', 'REQUEST_TIMEOUT'],
    ['duplicate key value violates unique constraint "deelnemers_potje_id_naam"', 'DUPLICATE_NAAM'],
    ['duplicate key value violates unique constraint "deelnemers_potje_id_device"', 'DUPLICATE_DEVICE'],
    ['duplicate key value violates unique constraint "x"', 'DUPLICATE_KEY'],
    ['PGRST116', 'PGRST116'],
    ['JSON object requested, multiple (or no) rows returned', 'PGRST116'],
    ['Cannot coerce the result to a single JSON object', 'PGRST116'],
    ['new row violates row-level security policy', 'RLS'],
    ['TypeError: Failed to fetch', 'NETWERK'],
    ['NetworkError when attempting', 'NETWERK'],
    ['JWT expired', 'JWT'],
    ['42501', '42501'],
    ['iets anders', 'ONBEKEND'],
  ])('%s → %s', (bericht, code) => {
    expect(bepaalFoutCode(bericht)).toBe(code)
  })

  it('geeft nooit (een deel van) het foutbericht terug — geen PII naar analytics', () => {
    expect(bepaalFoutCode('Jan Jansen heeft €12,50')).toBe('ONBEKEND')
  })
})

describe('isGebruikersFout', () => {
  it.each([
    'SALDO_TE_LAAG', 'NIET_ACTIEF', 'NIET_GESTORT', 'POTJE_GESLOTEN', 'REQUEST_TIMEOUT', 'duplicate key x', 'PGRST116',
    'row-level security', 'JSON object requested, multiple (or no) rows returned',
    'Cannot coerce the result to a single JSON object',
  ])('"%s" is een gebruikersfout (niet naar Sentry)', bericht => {
    expect(isGebruikersFout(bericht)).toBe(true)
  })

  it.each(['42501', 'JWT expired', 'Failed to fetch', 'onbekend'])(
    '"%s" is een bug (wel naar Sentry)', bericht => {
      expect(isGebruikersFout(bericht)).toBe(false)
    }
  )
})
