import { describe, it, expect } from 'vitest'
import { verrijkMijnPotjes } from '../src/mijnPotjes'

const potje = (id, extra = {}) => ({ id, naam: id, valuta: 'EUR', ...extra })
const dn = (id, potje_id, user_id, extra = {}) => ({ id, potje_id, user_id, naam: id, actief: true, aangemaakt_op: '2026-12-05T10:00:00Z', ...extra })
const tx = (id, potje_id, deelnemer_id, type, bedrag) => ({ id, potje_id, deelnemer_id, type, bedrag, aangemaakt_op: '2026-12-05T11:00:00Z' })

describe('verrijkMijnPotjes — open', () => {
  it('telt deelnemers en berekent het saldo per potje', () => {
    const r = verrijkMijnPotjes(
      [potje('p1'), potje('p2')],
      [dn('a', 'p1', 'u1'), dn('b', 'p1', 'u2'), dn('c', 'p2', 'u1')],
      [tx(1, 'p1', 'a', 'storting', 20), tx(2, 'p1', 'b', 'storting', '10.50'), tx(3, 'p1', 'a', 'betaling', 5)],
      'open', d => d.user_id === 'u1',
    )
    expect(r[0]).toMatchObject({ id: 'p1', aantalDeelnemers: 2, potSaldo: 25.5 })
    expect(r[1]).toMatchObject({ id: 'p2', aantalDeelnemers: 1, potSaldo: 0 })
  })
})

describe('verrijkMijnPotjes — gesloten', () => {
  const gesloten = potje('p1', { status: 'gesloten', gesloten_op: '2026-12-05T12:00:00Z' })
  const deelnemers = [dn('a', 'p1', 'u1'), dn('b', 'p1', 'u2')]
  const transacties = [tx(1, 'p1', 'a', 'storting', 20), tx(2, 'p1', 'b', 'storting', 20), tx(3, 'p1', 'a', 'betaling', 30)]

  it('geeft mijn verrekening (scenario: ik betaalde 30, iedereen stortte 20)', () => {
    const [r] = verrijkMijnPotjes([gesloten], deelnemers, transacties, 'gesloten', d => d.user_id === 'u1')
    expect(r.mijnVerrekening).toBeCloseTo(15, 2)
  })
  it('geeft de verrekening van de ander als die "ik" is', () => {
    const [r] = verrijkMijnPotjes([gesloten], deelnemers, transacties, 'gesloten', d => d.user_id === 'u2')
    expect(r.mijnVerrekening).toBeCloseTo(-15, 2)
  })
  it('geeft null als ik geen deelnemer ben', () => {
    const [r] = verrijkMijnPotjes([gesloten], deelnemers, transacties, 'gesloten', () => false)
    expect(r.mijnVerrekening).toBeNull()
  })
})

describe('verrijkMijnPotjes — randgevallen', () => {
  it('lege of ontbrekende invoer', () => {
    expect(verrijkMijnPotjes(null, null, null, 'open', () => false)).toEqual([])
    expect(verrijkMijnPotjes([potje('p1')], null, null, 'open', () => false)[0]).toMatchObject({ aantalDeelnemers: 0, potSaldo: 0 })
  })
})
