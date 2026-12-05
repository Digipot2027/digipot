import { ActivityIndicator, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { kleuren } from '../thema'

export default function Laden({ label = 'Laden' }) {
  return (
    <SafeAreaView style={stijlen.scherm}>
      <ActivityIndicator size="large" color={kleuren.groen700} accessibilityLabel={label} />
    </SafeAreaView>
  )
}

const stijlen = StyleSheet.create({
  scherm: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: kleuren.grijs50 },
})
