import { useState, useRef } from 'react'
import { View, Text, TextInput, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { valideerDeelnemerNaam, schoonNaamOp } from '@digipot/shared/valideer'
import { MAX_NAAM, MAX_DEELNEMERS, PROFIEL_NAAM_KEY } from '@digipot/shared/constants'
import { getItem } from '../utils/storage'
import { logFout } from '../utils/logFout'
import { logMelding } from '../utils/logMelding'
import Kaart from '../componenten/Kaart'
import Knop from '../componenten/Knop'
import Foutmelding from '../componenten/Foutmelding'
import { kleuren, maten } from '../thema'
import { ZICHTBAAR_LABEL } from '../utils/toegankelijkheid'

/**
 * Scherm 2 — Deelnemer (app). Equivalent van web ModalDeelnemen: naam kiezen,
 * valideren met @digipot/shared/valideer (uniek, max. 30 tekens, max. 20 deelnemers).
 * In de app een volledig scherm i.p.v. een modal: de gebruiker moet hier eerst
 * doorheen voordat het Overzicht verschijnt.
 */
export default function SchermDeelnemer({ potje, deelnemers, onDeelnemen }) {
  // Naam uit Profiel (S4) alvast invullen, net als web
  const [profielNaam] = useState(() => schoonNaamOp(getItem(PROFIEL_NAAM_KEY)))
  const [naam, setNaam] = useState(profielNaam)
  const [laden, setLaden] = useState(false)
  const [fout, setFout] = useState('')
  const bezigRef = useRef(false) // A17: dubbele submit

  async function handleMeedoen() {
    setFout('')
    const validatieFout = valideerDeelnemerNaam(naam, deelnemers, { maxNaam: MAX_NAAM, maxDeelnemers: MAX_DEELNEMERS })
    if (validatieFout) {
      setFout(validatieFout)
      logMelding('fout_validatie_deelnemen', { component: 'SchermDeelnemer', actie: validatieFout })
      return
    }
    if (bezigRef.current) return
    bezigRef.current = true
    setLaden(true)
    try {
      await onDeelnemen(schoonNaamOp(naam))
    } catch (e) {
      setFout(logFout(e, { component: 'SchermDeelnemer', actie: 'deelnemen' }))
    } finally {
      bezigRef.current = false
      setLaden(false)
    }
  }

  return (
    <SafeAreaView style={stijlen.scherm} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={stijlen.vul} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={stijlen.inhoud} keyboardShouldPersistTaps="handled">
          <Kaart>
            <Text style={stijlen.titel} accessibilityRole="header">Meedoen aan {potje?.naam}</Text>
            <View style={stijlen.lijst}>
              <Text style={stijlen.punt}>• Leg geld in de pot</Text>
              <Text style={stijlen.punt}>• Registreer wat de groep uitgeeft</Text>
              <Text style={stijlen.punt}>• Aan het eind zie je wie wat terugkrijgt</Text>
            </View>

            <Text style={stijlen.label} nativeID="label-deelnemer" {...ZICHTBAAR_LABEL}>Jouw naam</Text>
            <TextInput
              style={[stijlen.input, fout ? stijlen.inputFout : null]}
              value={naam}
              onChangeText={t => { setNaam(t); setFout('') }}
              placeholder="bijv. Jan"
              placeholderTextColor={kleuren.grijs500}
              maxLength={MAX_NAAM}
              autoFocus={!profielNaam}
              autoCorrect={false}
              autoComplete="nickname"
              textContentType="nickname"
              returnKeyType="done"
              onSubmitEditing={handleMeedoen}
              accessibilityLabel="Jouw naam"
              accessibilityLabelledBy="label-deelnemer"
              accessibilityHint={`Maximaal ${MAX_NAAM} tekens`}
            />
            <Text style={stijlen.teller} accessibilityLabel={`${naam.length} van ${MAX_NAAM} tekens`}>
              {naam.length}/{MAX_NAAM}
            </Text>
            {profielNaam && !fout && naam === profielNaam ? (
              <Text style={stijlen.hint}>Uit je profiel. Je kunt de naam aanpassen.</Text>
            ) : null}
            <Foutmelding>{fout}</Foutmelding>

            <View style={stijlen.ruimte}>
              <Knop label={laden ? 'Bezig...' : 'Meedoen'} onPress={handleMeedoen} uitgeschakeld={!schoonNaamOp(naam)} bezig={laden} />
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
  titel: { fontSize: 24, fontWeight: '700', color: kleuren.grijs900, marginBottom: 12 },
  lijst: { marginBottom: 16, gap: 4 },
  punt: { fontSize: 16, color: kleuren.grijs600 },
  label: { fontSize: 15, fontWeight: '600', color: kleuren.grijs900, marginBottom: 6 },
  input: {
    minHeight: maten.aanraakMinimum, borderWidth: 1.5, borderColor: kleuren.grijs500, borderRadius: maten.radius,
    paddingHorizontal: 12, fontSize: 17, color: kleuren.grijs900, backgroundColor: kleuren.wit,
  },
  inputFout: { borderColor: kleuren.rood },
  hint: { fontSize: 14, color: kleuren.grijs600, marginTop: 2 },
  teller: { alignSelf: 'flex-end', fontSize: 13, color: kleuren.grijs500, marginTop: 4 },
  ruimte: { marginTop: 16 },
})
