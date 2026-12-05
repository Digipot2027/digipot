import { View, Text, Pressable, StyleSheet } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { kleuren } from '../thema'

/** Rij in een navigatielijst (Instellingen, potjeslijsten). */
export default function NavRij({ icoon, icoonKleur = kleuren.grijs600, titel, sub, rechts, onPress, toegankelijkLabel, laatste = false }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={toegankelijkLabel ?? [titel, sub].filter(Boolean).join(', ')}
      style={({ pressed }) => [stijlen.rij, !laatste && stijlen.scheiding, pressed && stijlen.ingedrukt]}
    >
      {icoon ? <Ionicons name={icoon} size={22} color={icoonKleur} /> : null}
      <View style={stijlen.midden}>
        <Text style={stijlen.titel}>{titel}</Text>
        {sub ? <Text style={stijlen.sub}>{sub}</Text> : null}
      </View>
      {rechts}
      <Ionicons name="chevron-forward" size={18} color={kleuren.grijs500} />
    </Pressable>
  )
}

const stijlen = StyleSheet.create({
  rij: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10 },
  scheiding: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: kleuren.grijs200 },
  ingedrukt: { opacity: 0.7 },
  midden: { flex: 1 },
  titel: { fontSize: 17, fontWeight: '600', color: kleuren.grijs900 },
  sub: { fontSize: 14, color: kleuren.grijs600, marginTop: 2 },
})
