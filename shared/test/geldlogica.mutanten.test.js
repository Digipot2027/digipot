/**
 * Geldlogica — tests op gaten die mutation testing (Stryker, 2026-12-12) vond
 *
 * Bij elke test staat welke kunstmatige fout (mutant) hij vangt. Vóór deze
 * tests overleefden die mutanten: de code kon zo kapot zonder dat een test
 * faalde. TO 9.32.
 *
 *   GM-01..03  berekenVereffening: sortering crediteuren én debiteuren (grootste eerst), drempels, tekort zonder crash
 *   GM-04..05  berekenVereffening: restant van precies € 0,01 wordt nog verrekend
 *   GM-06      berekenEindafrekening: potTotaal / potUitgaven / potSaldo
 *   GM-07      berekenEindafrekening/berekenSaldi: null-deelnemers
 *   GM-08..10  BS-5 (laatste afmelder): alleen wie vóór/op het sluitmoment afmeldde telt
 *   GM-11..13  berekenHelpers: rond(-0), onbekende deelnemer, wasActiefOp
 */
import { describe, it, expect } from 'vitest'
import { berekenVereffening } from '@digipot/shared/berekenVereffening'
import { berekenEindafrekening } from '@digipot/shared/berekenEindafrekening'
import { berekenSaldi } from '@digipot/shared/berekenSaldi'
import { rond, verzamelPerDeelnemer, wasActiefOp } from '@digipot/shared/berekenHelpers'

const s = (naam, verrekening) => ({ naam, verrekening })
const t = (uur, min = 0) => new Date(Date.UTC(2026, 11, 12, uur, min)).toISOString()

describe('berekenVereffening — volgorde en drempels', () => {
  it('GM-01: koppelt grootste crediteur aan grootste debiteur → minimaal aantal overboekingen', () => {
    // Zonder sortering (mutant) worden het 3 overboekingen i.p.v. 2.
    const r = berekenVereffening([s('A', 5), s('B', 20), s('C', -20), s('D', -5)])
    expect(r).toEqual([
      { van: 'C', aan: 'B', bedrag: 20 },
      { van: 'D', aan: 'A', bedrag: 5 },
    ])
  })

  it('GM-01b: ook debiteuren grootste eerst, ongeacht invoervolgorde', () => {
    const r = berekenVereffening([s('A', 20), s('B', 5), s('C', -5), s('D', -20)])
    expect(r).toEqual([
      { van: 'D', aan: 'A', bedrag: 20 },
      { van: 'C', aan: 'B', bedrag: 5 },
    ])
  })

  it('GM-02: saldo van precies ± € 0,005 telt niet als crediteur of debiteur', () => {
    // Mutanten `>= 0.005` / `<= -0.005` maakten hier een overboeking van € 0,01.
    expect(berekenVereffening([s('A', 0.005), s('B', -1)])).toEqual([])
    expect(berekenVereffening([s('A', 1), s('B', -0.005)])).toEqual([])
  })

  it('GM-03: meer schuld dan tegoed (tekorten verdwijnen) → alleen het tegoed, geen crash', () => {
    // Mutant `ci <= cred.length` las voorbij het einde van de lijst.
    expect(berekenVereffening([s('A', 10), s('B', -15)])).toEqual([{ van: 'B', aan: 'A', bedrag: 10 }])
    expect(berekenVereffening([s('A', 15), s('B', -10)])).toEqual([{ van: 'B', aan: 'A', bedrag: 10 }])
  })

  it('GM-04: crediteur houdt precies € 0,01 over → die cent wordt nog verrekend', () => {
    // Mutant `cred.bedrag <= 0.01` sloeg de crediteur te vroeg over.
    expect(berekenVereffening([s('A', 10.01), s('C', -10), s('D', -0.01)])).toEqual([
      { van: 'C', aan: 'A', bedrag: 10 },
      { van: 'D', aan: 'A', bedrag: 0.01 },
    ])
  })

  it('GM-05: debiteur houdt precies € 0,01 over → die cent wordt nog verrekend', () => {
    expect(berekenVereffening([s('A', 10), s('B', 0.01), s('C', -10.01)])).toEqual([
      { van: 'C', aan: 'A', bedrag: 10 },
      { van: 'C', aan: 'B', bedrag: 0.01 },
    ])
  })
})

describe('berekenEindafrekening — pottotalen', () => {
  it('GM-06: potTotaal, potUitgaven en potSaldo (saldo = gestort − betaald)', () => {
    const deelnemers = [{ id: 'a', naam: 'A', aangemaakt_op: t(10) }, { id: 'b', naam: 'B', aangemaakt_op: t(10) }]
    const txs = [
      { type: 'storting', deelnemer_id: 'a', bedrag: '30.00' },
      { type: 'storting', deelnemer_id: 'b', bedrag: 20 },
      { type: 'betaling', deelnemer_id: 'a', bedrag: 12.5 },
    ]
    const r = berekenEindafrekening(deelnemers, txs, t(12))
    expect(r.potTotaal).toBe(50)
    expect(r.potUitgaven).toBe(12.5)
    expect(r.potSaldo).toBe(37.5)
  })

  it('GM-07: null of lege deelnemers → nulresultaat, geen crash', () => {
    const leeg = { potTotaal: 0, potUitgaven: 0, potSaldo: 0, deelnemersSaldi: [] }
    expect(berekenEindafrekening(null, [], t(12))).toEqual(leeg)
    expect(berekenEindafrekening([], [{ type: 'storting', bedrag: 5 }], t(12))).toEqual(leeg)
    expect(berekenSaldi(null, [])).toEqual(leeg)
    expect(berekenSaldi([], [{ type: 'storting', bedrag: 5 }])).toEqual(leeg)
  })
})

describe('berekenEindafrekening — BS-5: wie telt als laatste afmelder', () => {
  // A meldt eerst af, B als laatste (sluit het potje). Beiden storten 50,
  // samen 60 uitgegeven. B draagt het restant: 60 − 50 = 10 → B: 20 − 10 = +10.
  const basis = [
    { id: 'a', naam: 'A', aangemaakt_op: t(18), actief: false, afgemeld_op: t(19) },
    { id: 'b', naam: 'B', aangemaakt_op: t(18), actief: false, afgemeld_op: t(20) },
  ]
  const txs = [
    { type: 'storting', deelnemer_id: 'a', bedrag: 50 },
    { type: 'storting', deelnemer_id: 'b', bedrag: 50 },
    { type: 'betaling', deelnemer_id: 'a', bedrag: 40 },
    { type: 'betaling', deelnemer_id: 'b', bedrag: 20 },
  ]
  const verrekening = (r, id) => r.deelnemersSaldi.find(d => d.id === id).verrekening

  it('GM-08: deelnemer die ná het sluiten meedeed en weer afmeldde is géén laatste afmelder', () => {
    // Mutanten op `aangemeldMs <= sluitMs && afgemeldMs <= sluitMs` maakten L de restantdrager.
    const laat = { id: 'l', naam: 'L', aangemaakt_op: t(21), actief: false, afgemeld_op: t(22) }
    const r = berekenEindafrekening([...basis, laat], txs, t(20))
    expect(verrekening(r, 'a')).toBe(-10)
    expect(verrekening(r, 'b')).toBe(10)
    expect(verrekening(r, 'l')).toBe(0)
  })

  it('GM-09: deelnemer die ná het sluiten meedeed (niet afgemeld) verstoort BS-5 niet', () => {
    // Borgt dat een late deelnemer zonder afmelding de restantdrager niet verandert.
    const laat = { id: 'l', naam: 'L', aangemaakt_op: t(21), actief: true, afgemeld_op: null }
    const r = berekenEindafrekening([...basis, laat], txs, t(20))
    expect(verrekening(r, 'b')).toBe(10)
    expect(r.deelnemersSaldi.reduce((som, d) => som + d.verrekening, 0)).toBe(0)
  })

  it('GM-10: aangemeld én afgemeld op precies het sluitmoment → telt als laatste afmelder', () => {
    // Mutant `aangemeldMs < sluitMs` sloot deze deelnemer uit.
    const enige = [{ id: 'x', naam: 'X', aangemaakt_op: t(20), actief: false, afgemeld_op: t(20) }]
    const r = berekenEindafrekening(enige, [
      { type: 'storting', deelnemer_id: 'x', bedrag: 35 },
      { type: 'betaling', deelnemer_id: 'x', bedrag: 24.5 },
    ], t(20))
    expect(r.deelnemersSaldi[0].aandeel).toBe(24.5)
    expect(r.deelnemersSaldi[0].verrekening).toBe(0)
  })
})

describe('berekenHelpers', () => {
  it('GM-11: rond geeft nooit −0 (zou als "−€ 0,00" kunnen verschijnen)', () => {
    expect(Object.is(rond(-0.001), 0)).toBe(true)
    expect(Object.is(rond(-0), 0)).toBe(true)
    expect(rond(-0.006)).toBe(-0.01)
  })

  it('GM-12: transacties van onbekende deelnemers komen niet in de totalen per deelnemer', () => {
    const { gestort, betaald } = verzamelPerDeelnemer([{ id: 'a' }], [
      { type: 'storting', deelnemer_id: 'a', bedrag: 10 },
      { type: 'storting', deelnemer_id: 'onbekend', bedrag: 99 },
      { type: 'betaling', deelnemer_id: 'onbekend', bedrag: 5 },
    ])
    expect(gestort).toEqual({ a: 10 })
    expect(betaald).toEqual({ a: 0 })
  })

  it('GM-13: wasActiefOp — afgemeld ná het tijdstip = nog actief, op/vóór = niet', () => {
    const d = { aangemaakt_op: t(10), afgemeld_op: t(12) }
    expect(wasActiefOp(d, Date.parse(t(11)))).toBe(true)
    expect(wasActiefOp(d, Date.parse(t(12)))).toBe(false)
    expect(wasActiefOp(d, Date.parse(t(13)))).toBe(false)
    expect(wasActiefOp({ aangemaakt_op: t(10) }, Date.parse(t(9)))).toBe(false)
  })
})
