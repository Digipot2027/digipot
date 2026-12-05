import { UUID_V4_PATROON } from '@digipot/shared/constants'

/**
 * Haalt het potje-ID uit de route-parameter en valideert het als UUID v4.
 * Het ID kan via een externe deeplink binnenkomen: ongeldige invoer mag nooit
 * Supabase, een realtime-filter of een deellink bereiken.
 *
 * @param {string|string[]|undefined} id - useLocalSearchParams().id
 * @returns {string|null} genormaliseerd (kleine letters) ID of null
 */
export function potjeIdUitRoute(id) {
  const waarde = Array.isArray(id) ? id[0] : id
  if (typeof waarde !== 'string' || !UUID_V4_PATROON.test(waarde)) return null
  return waarde.toLowerCase()
}
