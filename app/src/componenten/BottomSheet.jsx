import { Modal, View, Text, Pressable, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { kleuren, maten } from '../thema'

/**
 * Bottom sheet op basis van de native Modal — equivalent van de web-modals.
 *
 * - Tik op de achtergrond of Android-terugknop sluit (tenzij `bezig`).
 * - accessibilityViewIsModal: VoiceOver blijft binnen de sheet (WCAG 2.4.3).
 * - Titel is een header, zodat screenreaders hem als eerste voorlezen.
 */
export default function BottomSheet({ zichtbaar, titel, onSluiten, bezig = false, children }) {
  const insets = useSafeAreaInsets()
  const sluit = () => { if (!bezig) onSluiten() }

  return (
    <Modal visible={zichtbaar} transparent animationType="slide" onRequestClose={sluit} statusBarTranslucent>
      <KeyboardAvoidingView style={stijlen.vul} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable
          style={stijlen.achtergrond}
          onPress={sluit}
          accessibilityRole="button"
          accessibilityLabel="Sluiten"
          importantForAccessibility="no"
        />
        <View style={[stijlen.sheet, { paddingBottom: insets.bottom + 16 }]} accessibilityViewIsModal>
          <View style={stijlen.handvat} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
            <Text style={stijlen.titel} accessibilityRole="header">{titel}</Text>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const stijlen = StyleSheet.create({
  vul: { flex: 1, justifyContent: 'flex-end' },
  achtergrond: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(17,24,39,0.5)' },
  sheet: {
    backgroundColor: kleuren.wit,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: maten.marge,
    paddingTop: 8,
    maxHeight: '90%',
  },
  handvat: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: kleuren.grijs200, marginBottom: 12 },
  titel: { fontSize: 20, fontWeight: '700', color: kleuren.grijs900, marginBottom: 12 },
})
