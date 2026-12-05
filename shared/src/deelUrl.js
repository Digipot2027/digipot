/**
 * Deellinks naar een potje.
 *
 * De native app heeft geen window.location: een gedeelde link moet altijd naar
 * het vaste productiedomein wijzen, zodat genodigden zonder app de webversie
 * openen (en later, met universal links / App Links, direct de app).
 *
 * Traject 7 (2026-12-05).
 *
 * @module deelUrl
 */
import { UUID_V4_PATROON } from './constants'

/** Productie-URL van de webversie (zonder slash aan het eind). */
export const PRODUCTIE_URL = 'https://digipotapp.nl'

/** Privacyverklaring (vereist door App Store en Google Play). */
export const PRIVACY_URL = `${PRODUCTIE_URL}/privacy`

/** Supportpagina (vereist door de App Store). */
export const SUPPORT_URL = `${PRODUCTIE_URL}/support`

/**
 * Bouwt de publieke link naar een potje.
 *
 * Valideert het ID als UUID v4, zodat er nooit willekeurige tekst (bijv. uit een
 * gemanipuleerde deeplink) in een gedeelde link of share-tekst terechtkomt.
 *
 * @param {string} potjeId
 * @returns {string|null} Volledige URL, of null bij een ongeldig ID
 */
export function bouwPotjeUrl(potjeId) {
  if (typeof potjeId !== 'string' || !UUID_V4_PATROON.test(potjeId)) return null
  return `${PRODUCTIE_URL}/potje/${potjeId.toLowerCase()}`
}
