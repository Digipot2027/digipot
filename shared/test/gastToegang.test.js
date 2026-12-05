import { describe, it, expect } from 'vitest'
import { naarGastWeergave, isNietGevonden, GAST_RPC } from '../src/gastToegang'

const potje = { id: 'p1', naam: 'Vrijmibo', status: 'open', valuta: 'EUR' }

describe('naarGastWeergave', () => {
  it('geeft potje, deelnemers en een lege transactielijst', () => {
    const r = naarGastWeergave({ potje, deelnemers: [{ id: 'd1', naam: 'Jan', actief: true }] })
    expect(r).toEqual({ potje, deelnemers: [{ id: 'd1', naam: 'Jan', actief: true }], transacties: [] })
  })
  it('geeft nooit bedragen door: transacties altijd leeg', () => {
    expect(naarGastWeergave({ potje, deelnemers: [], transacties: [{ bedrag: 10 }] }).transacties).toEqual([])
  })
  it.each([[null], [undefined], ['x'], [{}], [{ potje: {} }], [{ potje: { id: 5 } }]])('null bij onbruikbaar antwoord %o', i => {
    expect(naarGastWeergave(i)).toBeNull()
  })
  it('filtert ongeldige deelnemers en vangt een ontbrekende lijst op', () => {
    expect(naarGastWeergave({ potje, deelnemers: [null, { id: 'd1' }, { id: 'd2', naam: 'A' }] }).deelnemers).toEqual([{ id: 'd2', naam: 'A' }])
    expect(naarGastWeergave({ potje }).deelnemers).toEqual([])
  })
  it('RPC-naam', () => expect(GAST_RPC).toBe('potje_voor_deelname'))
})

describe('isNietGevonden', () => {
  it.each([
    [{ code: 'PGRST116' }, true],
    [{ message: 'JSON object requested... PGRST116' }, true],
    [{ code: '42501' }, false],
    [null, false],
  ])('%o → %s', (e, v) => expect(isNietGevonden(e)).toBe(v))
})
