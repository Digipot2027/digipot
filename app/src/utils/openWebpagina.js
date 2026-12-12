import { Linking } from 'react-native'

/**
 * Opent een vaste webpagina (privacyverklaring, hulp en contact) in de browser.
 *
 * Linking.openURL geeft een rejected promise als iOS of Android weigert de
 * browser te openen (bijv. Safari afgeschermd via Schermtijd of MDM). Zonder
 * afvangen werd dat een onhandled rejection in Sentry en zag de gebruiker niets
 * (Sentry DIGIPOT-APP, build 1.0.0 (2)). Deze functie gooit nooit.
 *
 * Alleen https-adressen: voorkomt dat een fout geconfigureerde constante een
 * ander schema (javascript:, tel:, custom app) opent.
 *
 * @param {string} url  Volledige https-URL
 * @returns {Promise<'geopend'|'mislukt'|'ongeldig'>}
 */
export async function openWebpagina(url) {
  if (typeof url !== 'string' || !url.startsWith('https://')) return 'ongeldig'
  try {
    await Linking.openURL(url)
    return 'geopend'
  } catch {
    return 'mislukt'
  }
}

/**
 * Leesbaar adres voor in een foutmelding: zonder https:// en zonder slash aan
 * het eind, zodat de gebruiker het zelf in de browser kan typen.
 *
 * @param {string} url
 * @returns {string}
 */
export function leesbaarAdres(url) {
  return String(url ?? '').replace(/^https:\/\//, '').replace(/\/$/, '')
}
