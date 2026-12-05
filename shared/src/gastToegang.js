/**
 * Potje openen als je (nog) geen deelnemer bent.
 *
 * Sinds traject 11 (SCHULD I9) mag je potjes, deelnemers en transacties alleen
 * lezen als je deelnemer bent. Wie een link heeft maar nog niet meedoet, krijgt
 * het potje via de RPC `potje_voor_deelname(id)`: potjegegevens en de namen van
 * de deelnemers, zonder bedragen. Deze functie zet dat antwoord om naar de
 * vorm die usePotje (web en app) gebruikt.
 *
 * @module gastToegang
 */

/** Naam van de RPC in Supabase. */
export const GAST_RPC = 'potje_voor_deelname'

/**
 * @param {unknown} info - antwoord van potje_voor_deelname (of null)
 * @returns {{ potje: object, deelnemers: object[], transacties: [] } | null}
 *   null als het potje niet bestaat of het antwoord onbruikbaar is
 */
export function naarGastWeergave(info) {
  if (!info || typeof info !== 'object') return null
  const potje = info.potje
  if (!potje || typeof potje.id !== 'string') return null
  const deelnemers = Array.isArray(info.deelnemers)
    ? info.deelnemers.filter(d => d && typeof d.id === 'string' && typeof d.naam === 'string')
    : []
  return { potje, deelnemers, transacties: [] }
}

/**
 * Is dit de fout "potje niet gevonden" van .single() (PGRST116)? Na traject 11
 * betekent dat óók "je bent geen deelnemer" — dan volgt de gast-route.
 * @param {unknown} error
 */
export function isNietGevonden(error) {
  return error?.code === 'PGRST116' || String(error?.message ?? '').includes('PGRST116')
}
