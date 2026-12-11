/**
 * Regressie BS-5 (2026-12-11) — laatste afmelder sluit het potje.
 *
 * Bevinding (TestFlight 1.0.0 (2), potje "Test 3"): één deelnemer stort €35,
 * betaalt €24,50 en meldt zich af. De trigger trg_sluit_potje_bij_laatste_afmelding
 * sluit het potje met gesloten_op = afgemeld_op. Omdat "afmelden op hetzelfde
 * moment als sluiting telt als afgemeld", was er niemand actief: de deelnemer
 * kreeg zijn volledige inleg als bijdrage (€35) en de eindafrekening toonde
 * "−€10,50, moet bijbetalen", terwijl er niemand is om aan te betalen
 * ("Alles vereffend"). Het niet-uitgegeven virtuele saldo werd als schuld getoond.
 *
 * Regel (nieuw): is bij sluiting niemand actief, dan tellen de deelnemer(s) met
 * het laatste afmeldtijdstip als actief. Zij dragen het restant van de uitgaven.
 * Eerder afgemelde deelnemers houden hun vaste bijdrage (volledige inleg).
 * Invariant: som van alle verrekeningen = 0 (geen geld dat verdwijnt of ontstaat).
 */
import { describe, it, expect } from 'vitest'
import { berekenEindafrekening } from '@digipot/shared/berekenEindafrekening'
import { berekenVereffening } from '@digipot/shared/berekenVereffening'

const t = (u, m = 0) => new Date(Date.UTC(2026, 11, 11, u, m)).toISOString()
const som = saldi => Math.round(saldi.reduce((s, d) => s + d.verrekening, 0) * 100) / 100

describe('berekenEindafrekening — BS-5: laatste afmelder sluit het potje', () => {
  it('scenario "Test 3": één deelnemer, €35 gestort, €24,50 betaald → verrekening 0', () => {
    const sluit = t(14, 18)
    const deelnemers = [
      { id: 'r', naam: 'Radboud', aangemaakt_op: t(14, 0), actief: false, afgemeld_op: sluit },
    ]
    const txs = [
      { id: 's1', type: 'storting', deelnemer_id: 'r', bedrag: '35.00', aangemaakt_op: t(14, 5) },
      { id: 'b1', type: 'betaling', deelnemer_id: 'r', bedrag: '24.50', aangemaakt_op: t(14, 10) },
    ]
    const r = berekenEindafrekening(deelnemers, txs, sluit)
    const radboud = r.deelnemersSaldi[0]
    expect(radboud.gestort).toBe(35)
    expect(radboud.betaald).toBe(24.5)
    expect(radboud.aandeel).toBe(24.5)
    expect(radboud.verrekening).toBe(0)
    expect(berekenVereffening(r.deelnemersSaldi)).toEqual([])
  })

  it('twee deelnemers, A eerder afgemeld, B laatste afmelder → B draagt restant, som = 0', () => {
    const sluit = t(20)
    const deelnemers = [
      { id: 'a', naam: 'A', aangemaakt_op: t(18), actief: false, afgemeld_op: t(19) },
      { id: 'b', naam: 'B', aangemaakt_op: t(18), actief: false, afgemeld_op: sluit },
    ]
    const txs = [
      { id: 's1', type: 'storting', deelnemer_id: 'a', bedrag: 50, aangemaakt_op: t(18, 5) },
      { id: 's2', type: 'storting', deelnemer_id: 'b', bedrag: 50, aangemaakt_op: t(18, 5) },
      { id: 'b1', type: 'betaling', deelnemer_id: 'a', bedrag: 40, aangemaakt_op: t(18, 30) },
      { id: 'b2', type: 'betaling', deelnemer_id: 'b', bedrag: 20, aangemaakt_op: t(19, 30) },
    ]
    const r = berekenEindafrekening(deelnemers, txs, sluit)
    const a = r.deelnemersSaldi.find(d => d.id === 'a')
    const b = r.deelnemersSaldi.find(d => d.id === 'b')
    // A eerder afgemeld: vaste bijdrage 50 → 40 − 50 = −10
    expect(a.aandeel).toBe(50)
    expect(a.verrekening).toBe(-10)
    // B laatste afmelder: restant 60 − 50 = 10 → 20 − 10 = +10
    expect(b.aandeel).toBe(10)
    expect(b.verrekening).toBe(10)
    expect(som(r.deelnemersSaldi)).toBe(0)
    expect(berekenVereffening(r.deelnemersSaldi)).toEqual([{ van: 'A', aan: 'B', bedrag: 10 }])
  })

  it('er is nog een actieve deelnemer → bestaande regel blijft: afmelder op sluitmoment telt als afgemeld', () => {
    const sluit = t(20)
    const deelnemers = [
      { id: 'a', naam: 'A', aangemaakt_op: t(18), actief: true, afgemeld_op: null },
      { id: 'b', naam: 'B', aangemaakt_op: t(18), actief: false, afgemeld_op: sluit },
    ]
    const txs = [
      { id: 's1', type: 'storting', deelnemer_id: 'a', bedrag: 20, aangemaakt_op: t(18, 5) },
      { id: 's2', type: 'storting', deelnemer_id: 'b', bedrag: 20, aangemaakt_op: t(18, 5) },
      { id: 'b1', type: 'betaling', deelnemer_id: 'a', bedrag: 24, aangemaakt_op: t(19) },
    ]
    const r = berekenEindafrekening(deelnemers, txs, sluit)
    expect(r.deelnemersSaldi.find(d => d.id === 'b').verrekening).toBe(-20)
    expect(r.deelnemersSaldi.find(d => d.id === 'a').verrekening).toBe(20)
  })

  it('niemand heeft iets uitgegeven, laatste afmelder → verrekening 0 (geen fantoomschuld)', () => {
    const sluit = t(20)
    const deelnemers = [
      { id: 'a', naam: 'A', aangemaakt_op: t(18), actief: false, afgemeld_op: sluit },
    ]
    const txs = [{ id: 's1', type: 'storting', deelnemer_id: 'a', bedrag: 10, aangemaakt_op: t(18, 5) }]
    const r = berekenEindafrekening(deelnemers, txs, sluit)
    expect(r.deelnemersSaldi[0].verrekening).toBe(0)
  })

  it('afmeldtijdstip als Supabase-string met microseconden → zelfde uitkomst', () => {
    const sluit = '2026-12-11T14:18:34.123456+00:00'
    const deelnemers = [
      { id: 'r', naam: 'R', aangemaakt_op: '2026-12-11T14:00:00+00:00', actief: false, afgemeld_op: sluit },
    ]
    const txs = [
      { id: 's1', type: 'storting', deelnemer_id: 'r', bedrag: '35.00', aangemaakt_op: '2026-12-11T14:05:00+00:00' },
      { id: 'b1', type: 'betaling', deelnemer_id: 'r', bedrag: '24.50', aangemaakt_op: '2026-12-11T14:10:00+00:00' },
    ]
    const r = berekenEindafrekening(deelnemers, txs, sluit)
    expect(r.deelnemersSaldi[0].verrekening).toBe(0)
  })
})
