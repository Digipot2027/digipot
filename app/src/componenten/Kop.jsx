import { View, Text, Pressable, StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'
import { kleuren, maten } from '../thema'

/**
 * Schermkop met terugknop (en optioneel tandwiel) — voor S1–S4.
 * De terugknop valt terug op `/` als er geen vorig scherm is (bijv. na een deeplink).
 */
export default function Kop({ titel, terug = true }) {
  const router = useRouter()
  return (
    <View style={stijlen.kop}>
      {terug && (
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          accessibilityRole="button"
          accessibilityLabel="Terug"
          hitSlop={8}
          style={stijlen.knop}
        >
          <Ionicons name="chevron-back" size={26} color={kleuren.grijs900} />
        </Pressable>
      )}
      <Text style={stijlen.titel} accessibilityRole="header">{titel}</Text>
    </View>
  )
}

const stijlen = StyleSheet.create({
  kop: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 12, paddingHorizontal: maten.marge, paddingTop: 8 },
  knop: { width: maten.aanraakMinimum, height: maten.aanraakMinimum, alignItems: 'center', justifyContent: 'center', marginLeft: -12 },
  titel: { fontSize: 26, fontWeight: '700', color: kleuren.grijs900, flexShrink: 1 },
})
