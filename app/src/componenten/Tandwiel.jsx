import { Pressable, StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { kleuren, maten } from '../thema'

/**
 * Tandwiel naar Instellingen (S1). Volgens CLAUDE.md alleen op Aanmaken,
 * Overzicht en Eindafrekening.
 */
export default function Tandwiel() {
  const router = useRouter()
  return (
    <Pressable
      onPress={() => router.push('/instellingen')}
      accessibilityRole="button"
      accessibilityLabel="Instellingen openen"
      hitSlop={8}
      style={stijlen.knop}
    >
      <Ionicons name="settings-outline" size={24} color={kleuren.grijs600} />
    </Pressable>
  )
}

const stijlen = StyleSheet.create({
  knop: { width: maten.aanraakMinimum, height: maten.aanraakMinimum, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
})
