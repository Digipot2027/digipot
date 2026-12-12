import { useCallback, useState } from 'react'
import { Text, StyleSheet, ScrollView } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter, useFocusEffect } from 'expo-router'
import Constants from 'expo-constants'
import { PROFIEL_NAAM_KEY } from '@digipot/shared/constants'
import { PRIVACY_URL, SUPPORT_URL } from '@digipot/shared/deelUrl'
import { getItem } from '../utils/storage'
import { openWebpagina, leesbaarAdres } from '../utils/openWebpagina'
import { logMelding } from '../utils/logMelding'
import Foutmelding from '../componenten/Foutmelding'
import Kop from '../componenten/Kop'
import Kaart from '../componenten/Kaart'
import NavRij from '../componenten/NavRij'
import { kleuren, maten } from '../thema'

/** S1 — Instellingen (app). Zelfde indeling als web PaginaInstellingen. */
export default function SchermInstellingen() {
  const router = useRouter()
  const [profielNaam, setProfielNaam] = useState('')
  const [linkFout, setLinkFout] = useState('')
  // Opnieuw lezen bij terugkeer uit Profiel
  useFocusEffect(useCallback(() => { setProfielNaam(getItem(PROFIEL_NAAM_KEY)?.trim() || '') }, []))

  // iOS/Android kan het openen van de browser weigeren (bijv. Safari afgeschermd).
  // Dan het adres tonen, zodat de gebruiker het zelf kan intypen.
  async function openPagina(url, actie) {
    setLinkFout('')
    const r = await openWebpagina(url)
    if (r !== 'geopend') {
      setLinkFout(`De pagina kon niet worden geopend. Ga in je browser naar ${leesbaarAdres(url)}.`)
      logMelding('fout_webpagina_openen_mislukt', { component: 'SchermInstellingen', actie })
    }
  }

  return (
    <SafeAreaView style={stijlen.scherm} edges={['top', 'bottom']}>
      <Kop titel="Instellingen" />
      <ScrollView contentContainerStyle={stijlen.inhoud}>
        <Kaart>
          <NavRij icoon="ellipse" icoonKleur={kleuren.groen700} titel="Open potjes"
            sub="Potjes waar je actief aan deelneemt" onPress={() => router.push('/instellingen/open')} />
          <NavRij icoon="lock-closed-outline" titel="Gesloten potjes"
            sub="Afgeronde potjes en eindafrekeningen" onPress={() => router.push('/instellingen/gesloten')} />
          <NavRij icoon="person-outline" titel="Profiel"
            sub={profielNaam ? `Naam: ${profielNaam}` : 'Nog geen naam ingesteld'}
            onPress={() => router.push('/instellingen/profiel')} laatste />
        </Kaart>
        <Kaart>
          <NavRij icoon="shield-checkmark-outline" titel="Privacyverklaring"
            sub="Welke gegevens Digipot gebruikt" onPress={() => openPagina(PRIVACY_URL, 'privacy')}
            toegankelijkLabel="Privacyverklaring, opent in de browser" />
          <NavRij icoon="help-circle-outline" titel="Hulp en contact"
            sub="Vragen of problemen melden" onPress={() => openPagina(SUPPORT_URL, 'support')}
            toegankelijkLabel="Hulp en contact, opent in de browser" laatste />
          <Foutmelding selecteerbaar>{linkFout}</Foutmelding>
        </Kaart>
        <Text style={stijlen.versie}>Digipot {Constants.expoConfig?.version ?? ''}</Text>
      </ScrollView>
    </SafeAreaView>
  )
}

const stijlen = StyleSheet.create({
  scherm: { flex: 1, backgroundColor: kleuren.grijs50 },
  inhoud: { padding: maten.marge, paddingTop: 0 },
  versie: { textAlign: 'center', color: kleuren.grijs600, fontSize: 13, marginTop: 8 },
})
