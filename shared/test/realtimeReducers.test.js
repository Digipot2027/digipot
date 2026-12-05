import { describe, it, expect } from 'vitest'
import {
  voegDeelnemerToe, werkDeelnemerBij, voegTransactieToe, verwijderTransactie,
} from '../src/realtimeReducers'

const alice = { id: 'a', naam: 'Alice', aangemaakt_op: '2026-12-05T10:00:00Z', actief: true }
const bob   = { id: 'b', naam: 'Bob',   aangemaakt_op: '2026-12-05T11:00:00Z', actief: true }

describe('voegDeelnemerToe', () => {
  it('voegt toe en sorteert op aanmeldmoment', () => {
    expect(voegDeelnemerToe([bob], alice).map(d => d.id)).toEqual(['a', 'b'])
  })
  it('dedupliceert op id (fetch + realtime leveren dezelfde rij)', () => {
    expect(voegDeelnemerToe([alice, bob], { ...alice, naam: 'Alice2' })).toHaveLength(2)
  })
  it('laat de lijst ongemoeid bij een lege payload', () => {
    const lijst = [alice]
    expect(voegDeelnemerToe(lijst, undefined)).toBe(lijst)
  })
})

describe('werkDeelnemerBij', () => {
  it('vervangt alleen de juiste deelnemer', () => {
    const r = werkDeelnemerBij([alice, bob], { ...bob, actief: false })
    expect(r[0]).toBe(alice)
    expect(r[1].actief).toBe(false)
  })
  it('laat de lijst ongemoeid bij een lege payload', () => {
    const lijst = [alice]
    expect(werkDeelnemerBij(lijst, null)).toBe(lijst)
  })
})

describe('voegTransactieToe', () => {
  it('voegt een nieuwe transactie toe', () => {
    expect(voegTransactieToe([{ id: 1 }], { id: 2 })).toEqual([{ id: 1 }, { id: 2 }])
  })
  it('voegt een bestaande transactie niet nog eens toe', () => {
    const lijst = [{ id: 1 }]
    expect(voegTransactieToe(lijst, { id: 1 })).toBe(lijst)
  })
  it('laat de lijst ongemoeid bij een lege payload', () => {
    const lijst = [{ id: 1 }]
    expect(voegTransactieToe(lijst, undefined)).toBe(lijst)
  })
})

describe('verwijderTransactie', () => {
  it('verwijdert op id (SEC-L2: payload.old bevat alleen id)', () => {
    expect(verwijderTransactie([{ id: 1 }, { id: 2 }], { id: 1 })).toEqual([{ id: 2 }])
  })
  it('laat de lijst ongemoeid zonder id', () => {
    const lijst = [{ id: 1 }]
    expect(verwijderTransactie(lijst, {})).toBe(lijst)
  })
})
