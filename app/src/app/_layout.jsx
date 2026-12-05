import { useEffect } from 'react'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { Text, View, StyleSheet } from 'react-native'
import * as Sentry from '@sentry/react-native'
import { startSentry } from '../utils/sentry'
import { logFout } from '../utils/logFout'
import Knop from '../componenten/Knop'
import { kleuren, maten } from '../thema'

startSentry()

function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: kleuren.grijs50 },
        }}
      />
    </SafeAreaProvider>
  )
}

export default Sentry.wrap(RootLayout)

/**
 * Vangnet voor onverwachte renderfouten (equivalent van web ErrorBoundary).
 * Expo Router toont dit in plaats van een crash.
 */
export function ErrorBoundary({ error, retry }) {
  // Eén keer per fout loggen, niet bij elke render
  useEffect(() => {
    logFout(error, { component: 'ErrorBoundary', actie: 'render' })
  }, [error])

  return (
    <SafeAreaView style={stijlen.scherm}>
      <View style={stijlen.inhoud}>
        <Text style={stijlen.titel} accessibilityRole="header">Er is iets misgegaan</Text>
        <Text style={stijlen.tekst}>Probeer het opnieuw. Blijft het misgaan, sluit de app dan af en open hem opnieuw.</Text>
        <Knop label="Opnieuw proberen" onPress={retry} />
      </View>
    </SafeAreaView>
  )
}

const stijlen = StyleSheet.create({
  scherm: { flex: 1, backgroundColor: kleuren.grijs50 },
  inhoud: { padding: maten.marge, gap: 12 },
  titel: { fontSize: 22, fontWeight: '700', color: kleuren.grijs900 },
  tekst: { fontSize: 16, color: kleuren.grijs600, lineHeight: 22 },
})
