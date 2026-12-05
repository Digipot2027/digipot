import { Linking } from 'react-native'

export const TIKKIE_APP_URL = 'tikkie://'
export const TIKKIE_WEB_URL = 'https://tikkie.me'

/**
 * Opent de Tikkie-app; is die er niet, dan tikkie.me in de browser.
 *
 * Bewust Linking.openURL en géén canOpenURL: canOpenURL vereist op iOS dat
 * 'tikkie' in LSApplicationQueriesSchemes staat, wat in Expo Go niet kan.
 * openURL faalt (reject) als geen app het schema afhandelt — dan de fallback.
 *
 * @returns {Promise<'app'|'web'|'mislukt'>}
 */
export async function openTikkie() {
  try {
    await Linking.openURL(TIKKIE_APP_URL)
    return 'app'
  } catch {
    try {
      await Linking.openURL(TIKKIE_WEB_URL)
      return 'web'
    } catch {
      return 'mislukt'
    }
  }
}
