/**
 * Pure state-reducers voor Supabase Realtime-events op een potje.
 *
 * Gedeeld door web (web/src/hooks/usePotje.js) en app (app/src/hooks/usePotje.js),
 * zodat deduplicatie en sortering op beide platforms identiek zijn.
 *
 * Alle functies zijn defensief: een ontbrekende rij (bijv. payload.new is
 * undefined bij een DELETE-event) laat de bestaande lijst ongemoeid.
 *
 * Traject 7 (2026-12-05): ongewijzigd verplaatst uit usePotje.js.
 *
 * @module realtimeReducers
 */

/**
 * Voegt een deelnemer toe (of vervangt hem bij hetzelfde id) en sorteert op aanmeldmoment.
 * @param {object[]} lijst
 * @param {object|undefined} nieuw
 * @returns {object[]}
 */
export function voegDeelnemerToe(lijst, nieuw) {
  if (!nieuw?.id) return lijst
  return [...lijst.filter(d => d.id !== nieuw.id), nieuw].sort(
    (a, b) => new Date(a.aangemaakt_op) - new Date(b.aangemaakt_op)
  )
}

/**
 * Vervangt een bestaande deelnemer (bijv. actief → false bij afmelden).
 * @param {object[]} lijst
 * @param {object|undefined} bijgewerkt
 * @returns {object[]}
 */
export function werkDeelnemerBij(lijst, bijgewerkt) {
  if (!bijgewerkt?.id) return lijst
  return lijst.map(d => d.id === bijgewerkt.id ? bijgewerkt : d)
}

/**
 * Voegt een transactie toe als die nog niet bestaat (fetch + realtime kunnen
 * dezelfde rij twee keer leveren — root cause UI-dubbelpost 2026-04-13).
 * @param {object[]} lijst
 * @param {object|undefined} nieuw
 * @returns {object[]}
 */
export function voegTransactieToe(lijst, nieuw) {
  if (!nieuw?.id) return lijst
  return lijst.some(t => t.id === nieuw.id) ? lijst : [...lijst, nieuw]
}

/**
 * Verwijdert een transactie. Bij actieve RLS bevat een DELETE-payload alleen
 * payload.old.id (SEC-L2).
 * @param {object[]} lijst
 * @param {object|undefined} oud
 * @returns {object[]}
 */
export function verwijderTransactie(lijst, oud) {
  if (!oud?.id) return lijst
  return lijst.filter(t => t.id !== oud.id)
}
