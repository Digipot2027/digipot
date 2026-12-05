import { useLocalSearchParams } from 'expo-router'
import { UUID_V4_PATROON } from '@digipot/shared/constants'
import SchermOverzicht from '../../schermen/SchermOverzicht'
import SchermOngeldigeLink from '../../schermen/SchermOngeldigeLink'

/**
 * Route `/potje/:id` — Scherm 4: Overzicht.
 *
 * Het ID komt uit de URL (ook via een deeplink van buiten de app) en wordt
 * daarom eerst gevalideerd als UUID v4: ongeldige invoer bereikt Supabase,
 * de realtime-filter en de deellink nooit.
 */
export default function RoutePotje() {
  const { id } = useLocalSearchParams()
  const potjeId = Array.isArray(id) ? id[0] : id
  if (typeof potjeId !== 'string' || !UUID_V4_PATROON.test(potjeId)) {
    return <SchermOngeldigeLink />
  }
  return <SchermOverzicht key={potjeId} potjeId={potjeId.toLowerCase()} />
}
