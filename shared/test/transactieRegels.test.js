import { describe, it, expect } from 'vitest'
import {
  controleerTransactie, meldingVoorTransactieCode, isIdempotentieDuplicaat, TRANSACTIE_CODES,
} from '../src/transactieRegels'
import { formatBedrag } from '../src/formatBedrag'
import { SNELBEDRAGEN } from '../src/constants'

const ik = { id: 'd1', actief: true }
const fmt = b => formatBedrag(b, 'EUR')

describe('controleerTransactie', () => {
  it('staat een storting toe', () => {
    expect(controleerTransactie({ deelnemer: ik, type: 'storting', bedrag: 999.99, potSaldo: 0, potjeStatus: 'open' })).toBeNull()
  })
  it('staat een betaling tot en met het saldo toe', () => {
    expect(controleerTransactie({ deelnemer: ik, type: 'betaling', bedrag: 10, potSaldo: 10 })).toBeNull()
  })
  it('weigert een betaling boven het saldo met het saldo in de code', () => {
    expect(controleerTransactie({ deelnemer: ik, type: 'betaling', bedrag: 10.01, potSaldo: 10 })).toBe('SALDO_TE_LAAG:10')
  })
  it('storting boven saldo is geen probleem', () => {
    expect(controleerTransactie({ deelnemer: ik, type: 'storting', bedrag: 50, potSaldo: 0 })).toBeNull()
  })
  it('weigert zonder deelnemer', () => {
    expect(controleerTransactie({ deelnemer: null, type: 'storting', bedrag: 5, potSaldo: 0 })).toBe(TRANSACTIE_CODES.DEELNEMER_ONTBREEKT)
  })
  it('weigert een afgemelde deelnemer', () => {
    expect(controleerTransactie({ deelnemer: { id: 'd1', actief: false }, type: 'storting', bedrag: 5, potSaldo: 0 })).toBe('NIET_ACTIEF')
  })
  it('weigert bij een gesloten potje (gaat voor alle andere regels)', () => {
    expect(controleerTransactie({ deelnemer: null, type: 'betaling', bedrag: 99, potSaldo: 0, potjeStatus: 'gesloten' })).toBe('POTJE_GESLOTEN')
  })
})

describe('meldingVoorTransactieCode', () => {
  it('SALDO_TE_LAAG toont het beschikbare saldo', () => {
    expect(meldingVoorTransactieCode('SALDO_TE_LAAG:12.5', fmt)).toBe(`Het potje heeft niet genoeg saldo. Maximaal beschikbaar: ${fmt(12.5)}.`)
  })
  it('SALDO_TE_LAAG zonder bedrag toont €0,00', () => {
    expect(meldingVoorTransactieCode('SALDO_TE_LAAG', fmt)).toContain(fmt(0))
  })
  it.each([
    ['NIET_ACTIEF', 'Je hebt je afgemeld en kunt geen transacties meer invoeren.'],
    ['POTJE_GESLOTEN', 'Dit potje is gesloten.'],
    ['DEELNEMER_ONTBREEKT', 'Je doet niet mee aan dit potje.'],
  ])('%s', (code, tekst) => expect(meldingVoorTransactieCode(code, fmt)).toBe(tekst))
  it('geeft null bij een onbekende fout', () => {
    expect(meldingVoorTransactieCode('Failed to fetch', fmt)).toBeNull()
    expect(meldingVoorTransactieCode(undefined, fmt)).toBeNull()
  })
})

describe('isIdempotentieDuplicaat', () => {
  it('herkent de unieke index op idempotency_key', () => {
    expect(isIdempotentieDuplicaat({ message: 'duplicate key value violates unique constraint "transacties_idempotency_key_unique"' })).toBe(true)
    expect(isIdempotentieDuplicaat({ message: 'x', details: 'transacties_idempotency_key_unique' })).toBe(true)
  })
  it('andere duplicaten zijn geen idempotentie-duplicaat', () => {
    expect(isIdempotentieDuplicaat({ message: 'duplicate key value violates unique constraint "deelnemers_potje_id_naam"' })).toBe(false)
    expect(isIdempotentieDuplicaat(null)).toBe(false)
  })
})

describe('SNELBEDRAGEN', () => {
  it('zijn 5, 10, 20, 50 en onveranderbaar', () => {
    expect(SNELBEDRAGEN).toEqual([5, 10, 20, 50])
    expect(Object.isFrozen(SNELBEDRAGEN)).toBe(true)
  })
})
