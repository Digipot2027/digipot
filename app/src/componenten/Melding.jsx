import { View, Text, StyleSheet } from 'react-native'
import { kleuren, maten } from '../thema'
import { useAankondiging } from '../hooks/useAankondiging'

const VARIANTEN = {
  info:  { achtergrond: kleuren.grijs100,    tekst: kleuren.grijs900, rand: kleuren.grijs200 },
  let:   { achtergrond: kleuren.oranjeLicht, tekst: kleuren.oranje700, rand: kleuren.oranjeRand },
  fout:  { achtergrond: kleuren.roodLicht,   tekst: '#991b1b',         rand: '#fecaca' },
}

/**
 * Informatieve melding. `dringend` → screenreader leest hem direct voor
 * (accessibilityLiveRegion 'assertive' op Android, role 'alert').
 */
export default function Melding({ children, variant = 'info', dringend = false }) {
  const v = VARIANTEN[variant] ?? VARIANTEN.info
  // iOS kent geen live regions: dringende meldingen expliciet laten voorlezen
  useAankondiging(dringend && typeof children === 'string' ? children : null)
  return (
    <View
      accessibilityRole={dringend ? 'alert' : 'text'}
      accessibilityLiveRegion={dringend ? 'assertive' : 'polite'}
      style={[stijlen.melding, { backgroundColor: v.achtergrond, borderColor: v.rand }]}
    >
      <Text style={[stijlen.tekst, { color: v.tekst }]}>{children}</Text>
    </View>
  )
}

const stijlen = StyleSheet.create({
  melding: { borderWidth: 1, borderRadius: maten.radius, padding: 12, marginBottom: 12 },
  tekst: { fontSize: 15, lineHeight: 21 },
})
