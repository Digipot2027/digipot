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
 *   VT-06  valideerPotjeNaam accepteert een naam met onzichtbare tekens (worden opgeschoond, traject 14)
 *   VT-07  valideerDeelnemerNaam accepteert een naam met onzichtbare tekens (traject 14)
 *   VT-08  volgorde: lege naam gaat vóór ongeldige tekens
 *   VT-09  naam die alleen bij hoofdletters verschilt blijft bezet (regressie)
 *   VT-10  niet-string invoer breekt niet
 *
 * Traject 14: schoonNaamOp haalt onzichtbare tekens stil weg (UX-review 2026-12-09)
 *   SN-01  zero-width-, bidi- en BOM-tekens verdwijnen
 *   SN-02  tab en regeleinde worden een spatie, daarna trimmen
 *   SN-03  gewone namen (accenten, emoji, apostrof) blijven ongewijzigd
 *   SN-04  uitkomst voldoet altijd aan de databaseregel (geen ongeldige tekens, getrimd)
 *   SN-05  naam van alleen onzichtbare tekens wordt leeg → melding "lege naam"
 *   SN-06  'An\u200Bna' botst met bestaande 'Anna' (geen look-alike-naam)
 *   SN-07  niet-string invoer geeft lege string
 */
import { describe, it, expect } from 'vitest'
import { bevatOngeldigeTekens, valideerPotjeNaam, valideerDeelnemerNaam, schoonNaamOp } from '../src/valideer'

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
  it('VT-06: valideerPotjeNaam accepteert onzichtbare tekens (worden opgeschoond)', () => {
    expect(valideerPotjeNaam('Borrel\u202E')).toBeNull()
  })

  it('VT-07: valideerDeelnemerNaam accepteert onzichtbare tekens (worden opgeschoond)', () => {
    expect(valideerDeelnemerNaam('An\u200Bna', [])).toBeNull()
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

describe('schoonNaamOp (traject 14)', () => {
  it('SN-01: zero-width-, bidi- en BOM-tekens verdwijnen', () => {
    expect(schoonNaamOp('\uFEFFAn\u200Bna\u202E')).toBe('Anna')
    expect(schoonNaamOp('\u2066Bram\u2069\u200E')).toBe('Bram')
  })

  it('SN-02: tab en regeleinde worden een spatie, daarna trimmen', () => {
    expect(schoonNaamOp('Jan\tPiet')).toBe('Jan Piet')
    expect(schoonNaamOp('  Kerstborrel\n')).toBe('Kerstborrel')
  })

  it('SN-03: gewone namen blijven ongewijzigd', () => {
    for (const naam of ['Anna', 'José', 'Zoë de Vries', "D'Artagnan", 'Bram 🍺', 'Kerst-borrel 2026']) {
      expect(schoonNaamOp(naam)).toBe(naam)
    }
  })

  it('SN-04: uitkomst voldoet altijd aan de databaseregel', () => {
    const lastig = ' \u0000A\u0085n\u200Dn\u202Aa\u2068\u007F\uFEFF '
    const schoon = schoonNaamOp(lastig)
    expect(bevatOngeldigeTekens(schoon)).toBe(false)
    expect(schoon).toBe(schoon.trim())
  })

  it('SN-05: naam van alleen onzichtbare tekens geeft de melding voor een lege naam', () => {
    expect(valideerDeelnemerNaam('\u200B\u200B', [])).toBe('Vul je naam in om deel te nemen.')
    expect(valideerPotjeNaam('\uFEFF')).toBe('Geef het potje een naam.')
  })

  it('SN-06: naam met onzichtbaar teken botst met de zichtbare gelijke naam', () => {
    expect(valideerDeelnemerNaam('An\u200Bna', [{ naam: 'Anna' }]))
      .toBe('Deze naam is al bezet in dit potje. Kies een andere naam.')
  })

  it('SN-07: niet-string invoer geeft lege string', () => {
    expect(schoonNaamOp(null)).toBe('')
    expect(schoonNaamOp(undefined)).toBe('')
  })
})
