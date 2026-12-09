/**
 * vertaalFout — databaseregels voor namen (traject 13, securityreview L1)
 *
 *   VF-NO-01  CHECK deelnemers_naam_opgeschoond → melding ongeldige tekens
 *   VF-NO-02  CHECK potjes_naam_opgeschoond → melding ongeldige tekens
 *   VF-NO-03  unieke index deelnemers_potje_id_naam_lower_key → "al bezet"
 *   VF-NO-04  bestaande lengte-CHECK geeft nog steeds de te-lang-melding (regressie)
 */
import { describe, it, expect } from 'vitest'
import { vertaalFout } from '../src/vertaalFout'

describe('vertaalFout — naamregels in de database', () => {
  it('VF-NO-01: deelnemers_naam_opgeschoond', () => {
    const fout = { message: 'new row for relation "deelnemers" violates check constraint "deelnemers_naam_opgeschoond"' }
    expect(vertaalFout(fout)).toBe('De naam bevat tekens die niet zijn toegestaan.')
  })

  it('VF-NO-02: potjes_naam_opgeschoond', () => {
    const fout = { message: 'new row for relation "potjes" violates check constraint "potjes_naam_opgeschoond"' }
    expect(vertaalFout(fout)).toBe('De naam bevat tekens die niet zijn toegestaan.')
  })

  it('VF-NO-03: hoofdletterongevoelige unieke index', () => {
    const fout = { message: 'duplicate key value violates unique constraint "deelnemers_potje_id_naam_lower_key"' }
    expect(vertaalFout(fout)).toBe('Deze naam is al bezet in dit potje. Kies een andere naam.')
  })

  it('VF-NO-04: lengte-CHECK blijft de te-lang-melding geven', () => {
    const fout = { message: 'check_violation: deelnemers_naam_check' }
    expect(vertaalFout(fout)).toBe('De naam is te lang. Maximaal 30 tekens toegestaan.')
  })
})
