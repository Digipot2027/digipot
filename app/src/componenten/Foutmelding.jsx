import { Text, StyleSheet } from 'react-native'
import { useAankondiging } from '../hooks/useAankondiging'

/**
 * Foutmelding onder een veld of knop; wordt op iOS en Android voorgelezen.
 * `selecteerbaar`: tekst kan worden gekopieerd (bijv. een webadres dat de
 * gebruiker zelf in de browser moet invoeren).
 */
export default function Foutmelding({ children, nativeID, selecteerbaar = false }) {
  useAankondiging(typeof children === 'string' ? children : null)
  if (!children) return null
  return (
    <Text nativeID={nativeID} style={stijlen.tekst} accessibilityRole="alert" accessibilityLiveRegion="assertive" selectable={selecteerbaar}>
      {children}
    </Text>
  )
}

// #b91c1c op wit: 6,5:1 (WCAG 1.4.3)
const stijlen = StyleSheet.create({ tekst: { color: '#b91c1c', fontSize: 15, marginTop: 6 } })
