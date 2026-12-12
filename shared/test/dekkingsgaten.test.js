/**
 * Dekkingsgaten shared/ (coverage-meting 2026-12-11) — nodig voor de
 * coverage-gate van 100% op shared/ (TO 9.30).
 */
import { describe, it, expect } from 'vitest'
import { heeftGestort } from '@digipot/shared/berekenSaldi'
import { verrijkMijnPotjes } from '@digipot/shared/mijnPotjes'
import { vertaalFout } from '@digipot/shared/vertaalFout'
import { bouwAppleAppSiteAssociation, bouwAssetLinks } from '@digipot/shared/wellKnown'

describe('heeftGestort (afmelden toegestaan?)', () => {
  const saldi = [{ id: 'a', gestort: 10 }, { id: 'b', gestort: 0 }]
  it('true bij een positieve storting', () => expect(heeftGestort(saldi, 'a')).toBe(true))
  it('false bij gestort = 0', () => expect(heeftGestort(saldi, 'b')).toBe(false))
  it('false voor een onbekende deelnemer', () => expect(heeftGestort(saldi, 'x')).toBe(false))
  it('false zonder deelnemer-ID', () => expect(heeftGestort(saldi, undefined)).toBe(false))
})

describe('verrijkMijnPotjes — gesloten potje zonder eigen saldo-regel', () => {
  it('mijnVerrekening is null als ik geen deelnemer van dat potje ben', () => {
    const potjes = [{ id: 'p', status: 'gesloten', gesloten_op: '2026-12-01T00:00:00Z' }]
    const deelnemers = [{ id: 'd', potje_id: 'p', user_id: 'ander', actief: true, aangemaakt_op: '2026-11-30T00:00:00Z' }]
    const [r] = verrijkMijnPotjes(potjes, deelnemers, [], 'gesloten', d => d.user_id === 'ik')
    expect(r.mijnVerrekening).toBeNull()
  })
  it('lege invoer geeft een lege lijst', () => {
    expect(verrijkMijnPotjes(null, null, null, 'open', () => false)).toEqual([])
  })
})

describe('vertaalFout — RLS en onbekende fouten', () => {
  it('42501 geeft de sessiemelding', () => {
    expect(vertaalFout({ message: 'new row violates policy (42501)' })).toBe('Je sessie is niet herkend. Ververs de pagina en probeer opnieuw.')
  })
  it('onbekende fout geeft de algemene melding', () => {
    expect(vertaalFout({ message: 'iets heel anders' })).toBe('Er is iets misgegaan. Probeer het opnieuw.')
  })
  it('fout zonder message gebruikt toString()', () => {
    expect(vertaalFout({ toString: () => 'REQUEST_TIMEOUT' })).not.toBe('Er is iets misgegaan. Probeer het opnieuw.')
  })
})

describe('wellKnown — ontbrekende invoer', () => {
  it('weigert ontbrekend Team ID en bundle ID', () => {
    expect(() => bouwAppleAppSiteAssociation(undefined, 'nl.digipotapp.app')).toThrow('Team ID')
    expect(() => bouwAppleAppSiteAssociation('J6P3R2FVUJ', undefined)).toThrow('bundle ID')
  })
  it('weigert ontbrekende package-naam en vingerafdrukken', () => {
    expect(() => bouwAssetLinks(undefined, [])).toThrow('package-naam')
    expect(() => bouwAssetLinks('nl.digipotapp.app', undefined)).toThrow('SHA-256')
  })
})

import { berekenEindafrekening } from '@digipot/shared/berekenEindafrekening'

describe('berekenEindafrekening — geen actieve deelnemers op het sluitmoment', () => {
  const SLUIT = '2026-12-01T12:00:00Z'
  it('wie ná het sluiten meedeed telt niet als laatste afmelder', () => {
    const deelnemers = [
      { id: 'a', naam: 'A', actief: false, aangemaakt_op: '2026-12-01T10:00:00Z', afgemeld_op: '2026-12-01T11:00:00Z' },
      { id: 'n', naam: 'N', actief: true, aangemaakt_op: '2026-12-01T13:00:00Z', afgemeld_op: null },
    ]
    const transacties = [
      { deelnemer_id: 'a', type: 'storting', bedrag: 20 },
      { deelnemer_id: 'a', type: 'betaling', bedrag: 8 },
    ]
    const r = berekenEindafrekening(deelnemers, transacties, SLUIT)
    expect(Math.round(r.deelnemersSaldi.reduce((t, d) => t + d.verrekening, 0) * 100)).toBe(0)
    const a = r.deelnemersSaldi.find(d => d.id === 'a')
    const n = r.deelnemersSaldi.find(d => d.id === 'n')
    // A is de laatste afmelder vóór sluiting en draagt de uitgaven
    expect(a.aandeel).toBe(8)
    expect(a.verrekening).toBe(0)
    expect(n.verrekening).toBe(0)
  })
})
