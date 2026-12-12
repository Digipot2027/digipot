import { useState } from 'react'
import { View, Text, TextInput, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { randomUUID } from 'expo-crypto'
import { valideerPotjeNaam, schoonNaamOp } from '@digipot/shared/valideer'
import { metTimeout } from '@digipot/shared/requestTimeout'
import { MAX_NAAM, STANDAARD_VALUTA } from '@digipot/shared/constants'
import { supabase, sessieKlaar } from '../supabaseClient'
import { logFout } from '../utils/logFout'
import { logMelding } from '../utils/logMelding'
import Knop from '../componenten/Knop'
import Kaart from '../componenten/Kaart'
import Tandwiel from '../componenten/Tandwiel'
import { kleuren, maten } from '../thema'
import { ZICHTBAAR_LABEL } from '../utils/toegankelijkheid'

/**
 * Scherm 1 — Aanmaken (app).
 *
 * Functioneel gelijk aan web PaginaNieuwPotje: naam invoeren, valideren met
 * @digipot/shared/valideer, potje aanmaken met een client-side UUID, daarna
 * naar het potje. Tandwiel rechtsboven naar Instellingen (S1).
 */
export default function SchermAanmaken() {
  const router = useRouter()
  const [naam, setNaam] = useState('')
  const [laden, setLaden] = useState(false)
  const [fout, setFout] = useState('')

  async function handleAanmaken() {
    if (laden) return // double-submit guard (A17)
    setFout('')

    const validatieFout = valideerPotjeNaam(naam, { maxNaam: MAX_NAAM })
    if (validatieFout) {
      setFout(validatieFout)
      return
    }

    setLaden(true)
    try {
      await sessieKlaar
      const nieuweId = randomUUID()
      const { error } = await metTimeout(
        supabase.from('potjes').insert({ id: nieuweId, naam: schoonNaamOp(naam), valuta: STANDAARD_VALUTA })
      )
      if (error) throw error

      logMelding('succes_potje_aangemaakt', { component: 'SchermAanmaken' })
      router.push(`/potje/${nieuweId}`)
      setNaam('')
    } catch (error) {
      setFout(logFout(error, { component: 'SchermAanmaken', actie: 'aanmaken' }))
    } finally {
      setLaden(false)
    }
  }

  return (
    <SafeAreaView style={stijlen.scherm} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={stijlen.vul} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={stijlen.inhoud} keyboardShouldPersistTaps="handled">
          <Kaart>
            <View style={stijlen.kopRij}>
              <Text style={stijlen.titel} accessibilityRole="header">Digipot</Text>
              <Tandwiel />
            </View>
            <Text style={stijlen.subtitel}>
              Start een nieuw groepspotje en deel de link met je vrienden.
            </Text>

            <Text style={stijlen.label} nativeID="label-naam" {...ZICHTBAAR_LABEL}>Naam van het potje</Text>
            <TextInput
              style={[stijlen.input, fout ? stijlen.inputFout : null]}
              value={naam}
              onChangeText={tekst => { setNaam(tekst); setFout('') }}
              placeholder="bijv. vrijmibo"
              placeholderTextColor={kleuren.grijs500}
              maxLength={MAX_NAAM}
              autoFocus
              autoCorrect={false}
              autoComplete="off"
              returnKeyType="done"
              onSubmitEditing={handleAanmaken}
              accessibilityLabel="Naam van het potje"
              accessibilityLabelledBy="label-naam"
              accessibilityHint={`Maximaal ${MAX_NAAM} tekens`}
            />
            <Text style={stijlen.teller} accessibilityLabel={`${naam.length} van ${MAX_NAAM} tekens`}>
              {naam.length}/{MAX_NAAM}
            </Text>
            {fout ? (
              <Text style={stijlen.foutTekst} accessibilityRole="alert" accessibilityLiveRegion="assertive">
                {fout}
              </Text>
            ) : null}

            <View style={stijlen.knopRuimte}>
              <Knop
                label={laden ? 'Bezig...' : 'Potje aanmaken'}
                onPress={handleAanmaken}
                uitgeschakeld={!schoonNaamOp(naam)}
                bezig={laden}
              />
            </View>
          </Kaart>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const stijlen = StyleSheet.create({
  scherm: { flex: 1, backgroundColor: kleuren.grijs50 },
  vul: { flex: 1 },
  inhoud: { padding: maten.marge, flexGrow: 1, justifyContent: 'center' },
  kopRij: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titel: { fontSize: 28, fontWeight: '700', color: kleuren.grijs900, marginBottom: 4 },
  subtitel: { fontSize: 16, color: kleuren.grijs600, marginBottom: 20, lineHeight: 22 },
  label: { fontSize: 15, fontWeight: '600', color: kleuren.grijs900, marginBottom: 6 },
  input: {
    minHeight: maten.aanraakMinimum,
    borderWidth: 1.5,
    borderColor: kleuren.grijs500, // 4.6:1 — rand van invoerveld (WCAG 1.4.11)
    borderRadius: maten.radius,
    paddingHorizontal: 12,
    fontSize: 17,
    color: kleuren.grijs900,
    backgroundColor: kleuren.wit,
  },
  inputFout: { borderColor: kleuren.rood },
  teller: { alignSelf: 'flex-end', fontSize: 13, color: kleuren.grijs500, marginTop: 4 },
  foutTekst: { color: '#b91c1c', fontSize: 15, marginTop: 4 },
  knopRuimte: { marginTop: 16 },
})
