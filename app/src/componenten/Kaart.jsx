import { View, StyleSheet } from 'react-native'
import { kleuren, maten } from '../thema'

export default function Kaart({ children, style }) {
  return <View style={[stijlen.kaart, style]}>{children}</View>
}

const stijlen = StyleSheet.create({
  kaart: {
    backgroundColor: kleuren.wit,
    borderRadius: maten.radius,
    padding: maten.marge,
    marginBottom: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: kleuren.grijs200,
  },
})
