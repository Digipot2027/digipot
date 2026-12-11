/**
 * berekenEindafrekening.js — eindafrekening bij sluiten van een potje
 *
 * Geëxtraheerd uit berekenSaldi.js bij splitsing (2026-04-17).
 */

import { rond, verzamelPerDeelnemer, wasActiefOp } from './berekenHelpers'

/**
 * Berekent de eindafrekening bij het sluiten van een potje.
 *
 * @param {Array} deelnemers
 * @param {Array} transacties
 * @param {string|null} sluitTijdstip  ISO-timestamp van sluiting (potje.gesloten_op).
 *                                     Als null: huidige tijd (voor preview).
 */
export function berekenEindafrekening(deelnemers, transacties, sluitTijdstip = null) {
  if (!deelnemers || deelnemers.length === 0) {
    return { potTotaal: 0, potUitgaven: 0, potSaldo: 0, deelnemersSaldi: [] }
  }

  const sluitMs = sluitTijdstip
    ? new Date(sluitTijdstip).getTime()
    : Date.now()

  const potTotaal = rond(
    transacties
      .filter(t => t.type === 'storting')
      .reduce((sum, t) => sum + Number(t.bedrag), 0)
  )
  const potUitgaven = rond(
    transacties
      .filter(t => t.type === 'betaling')
      .reduce((sum, t) => sum + Number(t.bedrag), 0)
  )
  const potSaldo = rond(potTotaal - potUitgaven)

  const { gestort, betaald } = verzamelPerDeelnemer(deelnemers, transacties)

  const actieveIds = bepaalActieveIds(deelnemers, sluitMs)

  const totaalBijdrageAfgemelden = deelnemers
    .filter(d => !actieveIds.has(d.id))
    .reduce((sum, d) => sum + rond(gestort[d.id]), 0)

  const totaalIngelegdActieven = deelnemers
    .filter(d => actieveIds.has(d.id))
    .reduce((sum, d) => sum + rond(gestort[d.id]), 0)

  const resterendVoorActieven = rond(potUitgaven - totaalBijdrageAfgemelden)

  const factor = totaalIngelegdActieven > 0
    ? resterendVoorActieven / totaalIngelegdActieven
    : 0

  const deelnemersSaldi = deelnemers.map(d => {
    const g = rond(gestort[d.id])
    const b = rond(betaald[d.id])
    const isActief = actieveIds.has(d.id)
    const nettoBijdrage = isActief ? rond(g * factor) : g
    const verrekening = rond(Math.max(b - nettoBijdrage, -g))
    return { ...d, gestort: g, betaald: b, aandeel: nettoBijdrage, verrekening }
  })

  return { potTotaal, potUitgaven, potSaldo, deelnemersSaldi }
}

/**
 * Bepaalt welke deelnemers bij de eindafrekening als actief tellen.
 *
 * Normaal: wie actief was op het sluitmoment (wasActiefOp).
 *
 * BS-5 (2026-12-11): is niemand actief, dan heeft de laatste afmelding het
 * potje gesloten (trg_sluit_potje_bij_laatste_afmelding, gesloten_op =
 * afgemeld_op). Dan tellen de deelnemer(s) met het laatste afmeldtijdstip
 * (≤ sluitmoment) als actief: zij dragen het restant van de uitgaven. Zonder
 * deze regel kreeg iedereen zijn volledige inleg als bijdrage en werd het
 * niet-uitgegeven virtuele saldo als schuld getoond ("moet bijbetalen")
 * zonder iemand om aan te betalen. Eerder afgemelde deelnemers houden hun
 * vaste bijdrage.
 */
function bepaalActieveIds(deelnemers, sluitMs) {
  const actief = deelnemers.filter(d => wasActiefOp(d, sluitMs))
  if (actief.length > 0) return new Set(actief.map(d => d.id))

  const afgemeldVoorSluiting = deelnemers.filter(d => {
    if (!d.afgemeld_op) return false
    const aangemeldMs = new Date(d.aangemaakt_op).getTime()
    const afgemeldMs = new Date(d.afgemeld_op).getTime()
    return aangemeldMs <= sluitMs && afgemeldMs <= sluitMs
  })
  if (afgemeldVoorSluiting.length === 0) return new Set()

  const laatsteMs = Math.max(...afgemeldVoorSluiting.map(d => new Date(d.afgemeld_op).getTime()))
  return new Set(
    afgemeldVoorSluiting
      .filter(d => new Date(d.afgemeld_op).getTime() === laatsteMs)
      .map(d => d.id)
  )
}
