/**
 * Sluiten en afmelden via de database (traject 12, SCHULD I11).
 *
 * Tot traject 12 deden web en app hier een directe UPDATE op `potjes` en
 * `deelnemers`, met tijdstippen van de klok van het toestel. De database dwingt
 * de regels nu zelf af in twee RPC's (`sluit_potje`, `meld_af`) en zet de tijd
 * met now(). Directe UPDATE is ingetrokken.
 *
 * De Supabase-client wordt meegegeven (geen import): `shared/` blijft vrij van
 * Supabase, en web en app gebruiken exact dezelfde aanroep.
 *
 * Foutcodes uit de database (in error.message):
 *   NIET_ACTIEF     — sluiten door een niet-actieve of niet-deelnemer; afmelden als je al afgemeld bent
 *   POTJE_GESLOTEN  — afmelden in een gesloten potje
 *   NIET_GESTORT    — afmelden zonder storting
 *
 * @module potjeSchrijfacties
 */

import { metTimeout } from './requestTimeout'

/** Naam van de RPC die een potje sluit. */
export const SLUIT_POTJE_RPC = 'sluit_potje'

/** Naam van de RPC die de eigen deelnemer afmeldt. */
export const MELD_AF_RPC = 'meld_af'

/**
 * Sluit een open potje. Idempotent: een al gesloten potje geeft geen fout.
 *
 * @param {{ rpc: Function }} supabase
 * @param {string} potjeId
 * @returns {Promise<void>}
 */
export async function sluitPotjeInDatabase(supabase, potjeId) {
  const { error } = await metTimeout(supabase.rpc(SLUIT_POTJE_RPC, { p_potje_id: potjeId }))
  if (error) throw error
}

/**
 * Meldt de eigen deelnemer af.
 *
 * @param {{ rpc: Function }} supabase
 * @param {string} deelnemerId
 * @returns {Promise<object|null>} bijgewerkt deelnemer-record, of null als het
 *   record niet (meer) van deze sessie is
 */
export async function meldAfInDatabase(supabase, deelnemerId) {
  const { data, error } = await metTimeout(
    supabase.rpc(MELD_AF_RPC, { p_deelnemer_id: deelnemerId }).maybeSingle()
  )
  if (error) throw error
  return data ?? null
}
