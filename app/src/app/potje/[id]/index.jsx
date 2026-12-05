import { useLocalSearchParams } from 'expo-router'
import { potjeIdUitRoute } from '../../../utils/potjeIdUitRoute'
import SchermPotje from '../../../schermen/SchermPotje'
import SchermOngeldigeLink from '../../../schermen/SchermOngeldigeLink'

/** Route `/potje/:id` — Deelnemer, Overzicht of Eindafrekening (zie SchermPotje). */
export default function RoutePotje() {
  const potjeId = potjeIdUitRoute(useLocalSearchParams().id)
  if (!potjeId) return <SchermOngeldigeLink />
  return <SchermPotje key={potjeId} potjeId={potjeId} />
}
