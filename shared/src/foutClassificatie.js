/**
 * Platformonafhankelijke foutclassificatie voor Digipot.
 *
 * Gedeeld door web (web/src/utils/logFout.js) en app (app/src/utils/logFout.js).
 * Beide platforms hebben een eigen logFout (Sentry browser vs. Sentry React Native),
 * maar de beslissing "is dit een bug of een verwachte gebruikerssituatie" en de
 * foutcode voor PostHog mogen nooit uiteenlopen. Daarom staat die logica hier.
 *
 * Traject 7 (2026-12-05): ongewijzigd verplaatst uit web/src/utils/logFout.js.
 *
 * @module foutClassificatie
 */

/**
 * Zet een fout om naar een echte Error-instantie.
 *
 * Supabase geeft soms een plain object terug: { code, details, hint, message }.
 * Sentry kan alleen echte Error-instanties correct rapporteren.
 *
 * @param {unknown} error
 * @returns {Error} Error met optioneel supabaseCode/supabaseHint/supabaseDetails
 */
export function naarError(error) {
  if (error instanceof Error) return error
  return Object.assign(
    new Error(error?.message || error?.code || JSON.stringify(error)),
    { supabaseCode: error?.code, supabaseHint: error?.hint, supabaseDetails: error?.details }
  )
}

/**
 * Bepaalt een korte foutcode voor PostHog-rapportages op basis van het foutbericht.
 * Geeft altijd een vaste string terug — nooit (een deel van) het foutbericht zelf,
 * zodat er geen PII naar analytics kan lekken.
 *
 * @param {string} bericht
 * @returns {string}
 */
export function bepaalFoutCode(bericht) {
  if (bericht.includes('SALDO_TE_LAAG'))   return 'SALDO_TE_LAAG'
  if (bericht.includes('NIET_ACTIEF'))     return 'NIET_ACTIEF'
  if (bericht.includes('NIET_GESTORT'))    return 'NIET_GESTORT'
  if (bericht.includes('POTJE_GESLOTEN'))  return 'POTJE_GESLOTEN'
  if (bericht.includes('REQUEST_TIMEOUT')) return 'REQUEST_TIMEOUT'
  if (bericht.includes('duplicate key') && bericht.includes('deelnemers_potje_id_naam'))
                                           return 'DUPLICATE_NAAM'
  if (bericht.includes('duplicate key') && bericht.includes('deelnemers_potje_id_device'))
                                           return 'DUPLICATE_DEVICE'
  if (bericht.includes('duplicate key') && bericht.includes('deelnemers_potje_id_user_id'))
                                           return 'DUPLICATE_DEELNEMER'
  if (bericht.includes('duplicate key'))   return 'DUPLICATE_KEY'
  if (bericht.includes('PGRST116'))        return 'PGRST116'
  if (bericht.includes('JSON object requested, multiple (or no) rows returned'))
                                           return 'PGRST116'
  if (bericht.includes('Cannot coerce the result to a single JSON object'))
                                           return 'PGRST116'
  if (bericht.includes('row-level security')) return 'RLS'
  if (bericht.includes('fetch') || bericht.includes('NetworkError')) return 'NETWERK'
  if (bericht.includes('JWT'))             return 'JWT'
  if (bericht.includes('42501'))           return '42501'
  return 'ONBEKEND'
}

/**
 * Bekende gebruikersfouten worden niet naar Sentry gestuurd — dit zijn verwachte
 * validatiefouten of gebruikerssituaties, geen bugs.
 *
 * - PGRST116: .single() vond nul of meer rijen — verouderde potje-link na opruimen.
 * - row-level security: verouderde sessie — verwacht gedrag.
 * - '42501' is bewust GEEN uitsluiting (A18, 2026-04-20): dat zijn bugs.
 * - REQUEST_TIMEOUT: netwerkprobleem aan gebruikerskant.
 * - NIET_ACTIEF / NIET_GESTORT / POTJE_GESLOTEN: regels van de RPC's sluit_potje
 *   en meld_af (traject 12) — verwachte situaties, geen bugs.
 *
 * @param {string} bericht
 * @returns {boolean}
 */
export function isGebruikersFout(bericht) {
  return (
    bericht.includes('SALDO_TE_LAAG') ||
    bericht.includes('NIET_ACTIEF') ||
    bericht.includes('NIET_GESTORT') ||
    bericht.includes('POTJE_GESLOTEN') ||
    bericht.includes('REQUEST_TIMEOUT') ||
    bericht.includes('duplicate key') ||
    bericht.includes('PGRST116') ||
    bericht.includes('row-level security') ||
    bericht.includes('JSON object requested, multiple (or no) rows returned') ||
    bericht.includes('Cannot coerce the result to a single JSON object')
  )
}
