import { Linking } from 'react-native'

/**
 * Opent de instellingen van de telefoon (voor tekstgrootte, vanaf Profiel).
 *
 * Linking.openSettings geeft een rejected promise als het toestel het openen
 * weigert (gezien op het Apple-reviewtoestel, build 1.0.0 (2): "Unable to open
 * app settings" als onhandled rejection in Sentry). Deze functie gooit nooit.
 *
 * @returns {Promise<'geopend'|'mislukt'>}
 */
export async function openTelefoonInstellingen() {
  try {
    await Linking.openSettings()
    return 'geopend'
  } catch {
    return 'mislukt'
  }
}
