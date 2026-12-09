/**
 * naamOpschonen.test.js — traject 14 (UX-review 2026-12-09)
 *
 * De app-schermen hebben (nog) geen render-tests (React Native, zie TO §3a).
 * Deze bronscan borgt dat elk scherm dat een naam opslaat of verstuurt
 * schoonNaamOp() uit @digipot/shared/valideer gebruikt en niet alleen .trim().
 * Het gedrag van schoonNaamOp zelf staat in shared/test (SN-01..07).
 *
 *   NO-01  Aanmaken, Deelnemer en Profiel importeren schoonNaamOp
 *   NO-02  geen naam.trim() meer in deze schermen
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const map = resolve(dirname(fileURLToPath(import.meta.url)), '../src/schermen')
const schermen = ['SchermAanmaken.jsx', 'SchermDeelnemer.jsx', 'SchermProfiel.jsx']

describe.each(schermen)('%s', (bestand) => {
  const bron = readFileSync(resolve(map, bestand), 'utf8')

  it('NO-01: importeert schoonNaamOp uit @digipot/shared/valideer', () => {
    expect(bron).toMatch(/import \{[^}]*schoonNaamOp[^}]*\} from '@digipot\/shared\/valideer'/)
  })

  it('NO-02: gebruikt geen naam.trim() meer', () => {
    expect(bron).not.toMatch(/\bnaam\.trim\(\)/)
  })
})
