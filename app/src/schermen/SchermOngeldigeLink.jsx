import { View, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import Melding from '../componenten/Melding'
import Knop from '../componenten/Knop'
import { kleuren, maten } from '../thema'

/** Getoond bij een potje-link met een ongeldig ID (equivalent van web 404). */
export default function SchermOngeldigeLink() {
  const router = useRouter()
  return (
    <SafeAreaView style={stijlen.scherm}>
      <View style={stijlen.inhoud}>
        <Melding variant="fout" dringend>Dit potje bestaat niet. Controleer de link.</Melding>
        <Knop label="Nieuw potje maken" variant="secundair" onPress={() => router.replace('/')} />
      </View>
    </SafeAreaView>
  )
}

const stijlen = StyleSheet.create({
  scherm: { flex: 1, backgroundColor: kleuren.grijs50 },
  inhoud: { padding: maten.marge },
})
