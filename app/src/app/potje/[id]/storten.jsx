import { useLocalSearchParams } from 'expo-router'
import { potjeIdUitRoute } from '../../../utils/potjeIdUitRoute'
import SchermStorten from '../../../schermen/SchermStorten'
import SchermOngeldigeLink from '../../../schermen/SchermOngeldigeLink'

/** Route `/potje/:id/storten` — Scherm 3: Storten/Inleggen. */
export default function RouteStorten() {
  const potjeId = potjeIdUitRoute(useLocalSearchParams().id)
  if (!potjeId) return <SchermOngeldigeLink />
  return <SchermStorten key={potjeId} potjeId={potjeId} />
}
