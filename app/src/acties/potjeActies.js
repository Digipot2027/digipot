import { metTimeout } from '@digipot/shared/requestTimeout'
import { controleerTransactie, isIdempotentieDuplicaat } from '@digipot/shared/transactieRegels'

/**
 * Schrijfacties op één potje (app) — equivalent van web usePotjeActies.
 *
 * Pure async functies zonder React: de Supabase-client en ID's worden
 * meegegeven, zodat alles met een nep-client te testen is
 * (app/test/potjeActies.test.js). Schermen doen de UI (laden, meldingen).
 *
 * Fouten worden gegooid als Error; een regelfout heeft als message een code
 * uit @digipot/shared/transactieRegels (zelfde codes als web).
 */

/**
 * Doe mee aan een potje.
 * @returns {Promise<object>} het nieuwe deelnemer-record (optimistisch)
 */
export async function deelnemen({ supabase, potjeId, naam, nieuwId }) {
  const { data: { user } } = await supabase.auth.getUser()
  const userId = user?.id ?? null
  // Zonder sessie weigert RLS (SEC-A2) — duidelijker om het hier al te melden
  if (!userId) throw new Error('JWT ontbreekt: geen anonieme sessie')

  const record = { id: nieuwId, potje_id: potjeId, naam, user_id: userId }
  const { error } = await metTimeout(supabase.from('deelnemers').insert(record))
  if (error) throw error

  return { ...record, actief: true, aangemaakt_op: new Date().toISOString(), afgemeld_op: null }
}

/**
 * Registreer een storting of betaling.
 *
 * Idempotent: met dezelfde `idempotencyKey` wordt een transactie hooguit één
 * keer opgeslagen (unieke index op deelnemer_id + idempotency_key). Komt een
 * herhaalpoging na een time-out op die index stuk, dan was de eerste poging al
 * gelukt — dat telt als succes.
 *
 * @returns {Promise<{ dubbel: boolean }>}
 */
export async function registreerTransactie({
  supabase, potjeId, deelnemer, type, bedrag, potSaldo, potjeStatus, idempotencyKey,
}) {
  const regelFout = controleerTransactie({ deelnemer, type, bedrag, potSaldo, potjeStatus })
  if (regelFout) throw new Error(regelFout)

  const { error } = await metTimeout(supabase.from('transacties').insert({
    potje_id: potjeId,
    deelnemer_id: deelnemer.id,
    type,
    bedrag,
    idempotency_key: idempotencyKey,
  }))
  if (error) {
    if (isIdempotentieDuplicaat(error)) return { dubbel: true }
    throw error
  }
  return { dubbel: false }
}

/** Sluit het potje (alleen als het nog open is). */
export async function sluitPotje({ supabase, potjeId, deelnemer }) {
  if (!deelnemer?.id) throw new Error('DEELNEMER_ONTBREEKT')
  if (deelnemer.actief === false) throw new Error('NIET_ACTIEF')
  const { error } = await metTimeout(
    supabase
      .from('potjes')
      .update({ status: 'gesloten', gesloten_op: new Date().toISOString(), gesloten_door: deelnemer.id })
      .eq('id', potjeId)
      .eq('status', 'open')
  )
  if (error) throw error
}

/**
 * Meld je af. Geeft het bijgewerkte record terug, of null als het record er
 * niet (meer) is.
 */
export async function meldAf({ supabase, deelnemer }) {
  if (!deelnemer?.id) throw new Error('DEELNEMER_ONTBREEKT')
  const { data, error } = await metTimeout(
    supabase
      .from('deelnemers')
      .update({ actief: false, afgemeld_op: new Date().toISOString() })
      .eq('id', deelnemer.id)
      .select()
      .maybeSingle()
  )
  if (error) throw error
  return data ?? null
}
