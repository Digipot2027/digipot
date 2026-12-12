import { useState, useCallback, useEffect, useRef } from 'react'
import { View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { randomUUID } from 'expo-crypto'
import { supabase } from '../supabaseClient'
import { usePotje } from '../hooks/usePotje'
import { deelnemen } from '../acties/potjeActies'
import { verwerkDeelname } from '../acties/verwerkDeelname'
import { logMelding } from '../utils/logMelding'
import Laden from '../componenten/Laden'
import Melding from '../componenten/Melding'
import Knop from '../componenten/Knop'
import Toast from '../componenten/Toast'
import SchermDeelnemer from './SchermDeelnemer'
import SchermOverzicht from './SchermOverzicht'
import SchermEindafrekening from './SchermEindafrekening'
import { kleuren, maten } from '../thema'

/**
 * Route `/potje/:id` — kiest het juiste scherm, net als web PaginaPotje:
 *   gesloten        → Scherm 5 Eindafrekening
 *   geen deelnemer  → Scherm 2 Deelnemer (daarna naar Storten)
 *   anders          → Scherm 4 Overzicht
 */
export default function SchermPotje({ potjeId }) {
  const router = useRouter()
  const p = usePotje(potjeId)
  const [toast, setToast] = useState(null)
  const verbergToast = useCallback(() => setToast(null), [])
  const toonToast = useCallback((bericht, type = 'info') => setToast({ bericht, type, id: Date.now() }), [])

  // Melding bij herstel van de verbinding (zelfde als web)
  const vorigeOnline = useRef(p.online)
  useEffect(() => {
    if (!vorigeOnline.current && p.online) {
      logMelding('succes_verbinding_hersteld', { component: 'SchermPotje' })
      toonToast('Verbinding hersteld.', 'ok')
    }
    vorigeOnline.current = p.online
  }, [p.online, toonToast])

  const { setDeelnemer, herlaad } = p
  const handleDeelnemen = useCallback(async naam => {
    const nieuw = await deelnemen({ supabase, potjeId, naam, nieuwId: randomUUID() })
    logMelding('succes_deelgenomen', { component: 'SchermPotje' })
    verwerkDeelname({
      nieuw, setDeelnemer, herlaad,
      naarStorten: () => router.push(`/potje/${potjeId}/storten`),
    })
  }, [potjeId, router, setDeelnemer, herlaad])

  if (p.laden) return <Laden label="Potje laden" />

  if (p.fout) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: kleuren.grijs50 }}>
        <View style={{ padding: maten.marge }}>
          <Melding variant="fout" dringend>{p.fout}</Melding>
          <Knop label="Nieuw potje maken" variant="secundair" onPress={() => router.replace('/')} />
        </View>
      </SafeAreaView>
    )
  }

  let scherm
  if (p.potje?.status === 'gesloten') {
    scherm = <SchermEindafrekening potje={p.potje} deelnemers={p.deelnemers} transacties={p.transacties}
      verversen={p.verversen} herlaad={p.herlaad} />
  } else if (!p.deelnemer) {
    scherm = <SchermDeelnemer potje={p.potje} deelnemers={p.deelnemers} onDeelnemen={handleDeelnemen} />
  } else {
    scherm = (
      <SchermOverzicht
        potjeId={potjeId}
        potje={p.potje}
        deelnemers={p.deelnemers}
        transacties={p.transacties}
        ikzelf={p.deelnemer}
        online={p.online}
        verversen={p.verversen}
        herlaad={p.herlaad}
        setDeelnemer={p.setDeelnemer}
        setDeelnemers={p.setDeelnemers}
        toonToast={toonToast}
      />
    )
  }

  return (
    <View style={{ flex: 1 }}>
      {scherm}
      <Toast toast={toast} onWeg={verbergToast} />
    </View>
  )
}
