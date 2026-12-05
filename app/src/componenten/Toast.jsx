import { useEffect } from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAankondiging } from '../hooks/useAankondiging'
import { kleuren } from '../thema'

/** Duur in ms — zelfde waarden als web (PaginaPotje). */
export const TOAST_DUUR = { info: 5000, ok: 3000, fout: 5000 }

/**
 * Korte bevestiging of foutmelding onderin beeld. Verdwijnt vanzelf.
 * @param {{ toast: {bericht: string, type: 'info'|'ok'|'fout'}|null, onWeg: Function }} props
 */
export default function Toast({ toast, onWeg }) {
  const insets = useSafeAreaInsets()
  useAankondiging(toast?.bericht)

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(onWeg, TOAST_DUUR[toast.type] ?? TOAST_DUUR.info)
    return () => clearTimeout(timer)
  }, [toast, onWeg])

  if (!toast) return null
  const achtergrond = toast.type === 'fout' ? kleuren.rood : toast.type === 'ok' ? kleuren.groen700 : kleuren.grijs900
  return (
    <View
      pointerEvents="none"
      style={[stijlen.toast, { bottom: insets.bottom + 16, backgroundColor: achtergrond }]}
      accessibilityRole={toast.type === 'fout' ? 'alert' : 'text'}
      accessibilityLiveRegion={toast.type === 'fout' ? 'assertive' : 'polite'}
    >
      <Text style={stijlen.tekst}>{toast.bericht}</Text>
    </View>
  )
}

const stijlen = StyleSheet.create({
  toast: { position: 'absolute', left: 16, right: 16, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16 },
  tekst: { color: kleuren.wit, fontSize: 16, textAlign: 'center' },
})
