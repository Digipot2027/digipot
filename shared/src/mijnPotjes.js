/**
 * Verrijkt een lijst potjes voor de schermen Open potjes (S2) en Gesloten potjes (S3).
 *
 * Gedeeld door web en app, zodat saldo en "mijn verrekening" overal hetzelfde
 * berekend worden. Welke deelnemer "ik" ben, bepaalt de aanroeper:
 *   - app: deelnemers met user_id = auth.uid() (betrouwbaar, sinds traject 9)
 *   - web: device_id / profielnaam (bestaand gedrag)
 *
 * Traject 9 (2026-12-05).
 *
 * @module mijnPotjes
 */
import { berekenSaldi } from './berekenSaldi'
import { berekenEindafrekening } from './berekenEindafrekening'

/**
 * @param {object[]} potjes        - rijen uit `potjes`
 * @param {object[]} deelnemers    - alle deelnemers van deze potjes
 * @param {object[]} transacties   - alle transacties van deze potjes
 * @param {'open'|'gesloten'} status
 * @param {(deelnemer: object) => boolean} isMijnDeelnemer
 * @returns {object[]} potjes met (open) aantalDeelnemers + potSaldo,
 *                     (gesloten) mijnVerrekening (number|null)
 */
export function verrijkMijnPotjes(potjes, deelnemers, transacties, status, isMijnDeelnemer) {
  return (potjes ?? []).map(potje => {
    const pd = (deelnemers ?? []).filter(d => d.potje_id === potje.id)
    const pt = (transacties ?? []).filter(t => t.potje_id === potje.id)

    if (status === 'open') {
      return { ...potje, aantalDeelnemers: pd.length, potSaldo: berekenSaldi(pd, pt).potSaldo }
    }

    const saldi = berekenEindafrekening(pd, pt, potje.gesloten_op)
    const ik = pd.find(isMijnDeelnemer)
    const mijnVerrekening = ik ? (saldi.deelnemersSaldi.find(s => s.id === ik.id)?.verrekening ?? null) : null
    return { ...potje, mijnVerrekening }
  })
}
