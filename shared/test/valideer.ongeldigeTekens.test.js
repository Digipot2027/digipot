/**
 * valideer — ongeldige tekens in namen (traject 13, securityreview L1 / SCHULD E8)
 *
 * Borgt dat potje- en deelnemernamen geen controle-, zero-width- of
 * bidi-tekens kunnen bevatten. Zelfde regel als de CHECK-constraints
 * *_naam_opgeschoond in de database; de client geeft alleen eerder een
 * begrijpelijke melding.
 *
 *   VT-01  gewone namen (ook met accenten en emoji) zijn geldig
 *   VT-02  zero-width space (U+200B) wordt geweigerd
 *   VT-03  right-to-left override (U+202E) wordt geweigerd
 *   VT-04  bidi-isolaten (U+2066–U+2069) en BOM (U+FEFF) worden geweigerd
 *   VT-05  controletekens (tab, newline, U+0000, U+007F) worden geweigerd
 *   VT-06  valideerPotjeNaam geeft de melding voor ongeldige tekens
 *   VT-07  valideerDeelnemerNaam geeft de melding voor ongeldige tekens
 *   VT-08  volgorde: lege naam gaat vóór ongeldige tekens
 *   VT-09  naam die alleen bij hoofdletters verschilt blijft bezet (regressie)
 *   VT-10  niet-string invoer breekt niet
 */
import { describe, it, expect } from 'vitest'
import { bevatOngeldigeTekens, valideerPotjeNaam, valideerDeelnemerNaam } from '../src/valideer'

describe('bevatOngeldigeTekens', () => {
  it('VT-01: gewone namen zijn geldig', () => {
    for (const naam of ['Anna', 'José', 'Zoë de Vries', "D'Artagnan", 'Bram 🍺', 'Kerst-borrel 2026']) {
      expect(bevatOngeldigeTekens(naam)).toBe(false)
    }
  })

  it('VT-02: zero-width space wordt geweigerd', () => {
    expect(bevatOngeldigeTekens('An\u200Bna')).toBe(true)
  })

  it('VT-03: right-to-left override wordt geweigerd', () => {
    expect(bevatOngeldigeTekens('Anna\u202Egnp.exe')).toBe(true)
  })

  it('VT-04: bidi-isolaten en BOM worden geweigerd', () => {
    for (const teken of ['\u2066', '\u2067', '\u2068', '\u2069', '\uFEFF', '\u200E', '\u200F']) {
      expect(bevatOngeldigeTekens(`Anna${teken}`)).toBe(true)
    }
  })

  it('VT-05: controletekens worden geweigerd', () => {
    for (const teken of ['\t', '\n', '\u0000', '\u007F']) {
      expect(bevatOngeldigeTekens(`An${teken}na`)).toBe(true)
    }
  })

  it('VT-10: niet-string invoer breekt niet', () => {
    expect(bevatOngeldigeTekens(null)).toBe(false)
    expect(bevatOngeldigeTekens(undefined)).toBe(false)
  })
})

describe('validatiefuncties met ongeldige tekens', () => {
  it('VT-06: valideerPotjeNaam weigert ongeldige tekens', () => {
    expect(valideerPotjeNaam('Borrel\u202E')).toBe('De naam bevat tekens die niet zijn toegestaan.')
  })

  it('VT-07: valideerDeelnemerNaam weigert ongeldige tekens', () => {
    expect(valideerDeelnemerNaam('An\u200Bna', [])).toBe('Je naam bevat tekens die niet zijn toegestaan.')
  })

  it('VT-08: lege naam gaat vóór ongeldige tekens', () => {
    expect(valideerDeelnemerNaam('   ', [])).toBe('Vul je naam in om deel te nemen.')
    expect(valideerPotjeNaam('  ')).toBe('Geef het potje een naam.')
  })

  it('VT-09: naam die alleen bij hoofdletters verschilt blijft bezet', () => {
    expect(valideerDeelnemerNaam('anna', [{ naam: 'Anna' }]))
      .toBe('Deze naam is al bezet in dit potje. Kies een andere naam.')
  })
})
