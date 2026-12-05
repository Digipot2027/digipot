/**
 * Regels voor het registreren van een transactie (storting of betaling).
 *
 * Gedeeld door web (usePotjeActies) en app (acties/potjeActies), zodat beide
 * precies dezelfde controles doen vóór er iets naar Supabase gaat. De database
 * blijft de echte beveiliging (V2-trigger, RLS); dit is de snelle, vriendelijke
 * eerste lijn.
 *
 * Traject 8 (2026-12-05).
 *
 * @module transactieRegels
 */

/** Foutcodes — gelijk aan de Error-messages die web al gebruikt. */
export const TRANSACTIE_CODES = Object.freeze({
  POTJE_GESLOTEN: 'POTJE_GESLOTEN',
  DEELNEMER_ONTBREEKT: 'DEELNEMER_ONTBREEKT',
  NIET_ACTIEF: 'NIET_ACTIEF',
  SALDO_TE_LAAG: 'SALDO_TE_LAAG',
})

/**
 * Controleert of een transactie mag.
 *
 * @param {object} p
 * @param {object|null} p.deelnemer     - eigen deelnemer-record
 * @param {'storting'|'betaling'} p.type
 * @param {number} p.bedrag
 * @param {number} p.potSaldo           - huidig saldo (berekenSaldi().potSaldo)
 * @param {string} [p.potjeStatus]      - 'open' | 'gesloten'
 * @returns {string|null} foutcode, of null als de transactie mag.
 *   SALDO_TE_LAAG wordt teruggegeven als `SALDO_TE_LAAG:<saldo>` (zelfde
 *   formaat als web en de DB-trigger).
 */
export function controleerTransactie({ deelnemer, type, bedrag, potSaldo, potjeStatus }) {
  if (potjeStatus === 'gesloten') return TRANSACTIE_CODES.POTJE_GESLOTEN
  if (!deelnemer?.id) return TRANSACTIE_CODES.DEELNEMER_ONTBREEKT
  if (deelnemer.actief === false) return TRANSACTIE_CODES.NIET_ACTIEF
  if (type === 'betaling' && bedrag > potSaldo) return `${TRANSACTIE_CODES.SALDO_TE_LAAG}:${potSaldo}`
  return null
}

/**
 * Gebruikerstekst bij een foutcode uit controleerTransactie (of de DB-trigger).
 *
 * @param {string} code - foutcode of Error.message
 * @param {(bedrag: number|string) => string} formatBedrag
 * @returns {string|null} tekst, of null als de code onbekend is (dan logFout gebruiken)
 */
export function meldingVoorTransactieCode(code, formatBedrag) {
  const bericht = String(code ?? '')
  if (bericht.includes(TRANSACTIE_CODES.SALDO_TE_LAAG)) {
    const saldo = bericht.split(':')[1] ?? 0
    return `Het potje heeft niet genoeg saldo. Maximaal beschikbaar: ${formatBedrag(saldo)}.`
  }
  if (bericht.includes(TRANSACTIE_CODES.NIET_ACTIEF)) return 'Je hebt je afgemeld en kunt geen transacties meer invoeren.'
  if (bericht.includes(TRANSACTIE_CODES.POTJE_GESLOTEN)) return 'Dit potje is gesloten.'
  if (bericht.includes(TRANSACTIE_CODES.DEELNEMER_ONTBREEKT)) return 'Je doet niet mee aan dit potje.'
  return null
}

/**
 * Herkent een dubbele insert met dezelfde idempotency-sleutel
 * (unieke index transacties_idempotency_key_unique). Dat betekent: de eerdere
 * poging is al opgeslagen — voor de gebruiker is de transactie dus gelukt.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export function isIdempotentieDuplicaat(error) {
  const tekst = `${error?.message ?? ''} ${error?.details ?? ''}`
  return tekst.includes('transacties_idempotency_key_unique')
}
