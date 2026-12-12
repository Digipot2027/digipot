import { useState } from 'react'
import { View, Text, TextInput, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PROFIEL_NAAM_KEY, MAX_NAAM } from '@digipot/shared/constants'
import { schoonNaamOp } from '@digipot/shared/valideer'
import { getItem, setItem, removeItem } from '../utils/storage'
import { logMelding } from '../utils/logMelding'
import { openTelefoonInstellingen } from '../utils/openTelefoonInstellingen'
import Kop from '../componenten/Kop'
import Kaart from '../componenten/Kaart'
import Knop from '../componenten/Knop'
import Foutmelding from '../componenten/Foutmelding'
import { useAankondiging } from '../hooks/useAankondiging'
import { kleuren, maten } from '../thema'
import { ZICHTBAAR_LABEL } from '../utils/toegankelijkheid'

/**
 * S4 — Profiel (app).
 * - Naam: wordt vooraf ingevuld op het Deelnemer-scherm (zelfde sleutel als web).
 * - Tekstgrootte: de app volgt de tekstgrootte van het toestel (Dynamic Type /
 *   Lettergrootte) in plaats van een eigen instelling zoals op web. Zo werkt
 *   het in elke app hetzelfde en is er geen tweede plek om het in te stellen.
 */
export default function SchermProfiel() {
  const [opgeslagenNaam, setOpgeslagenNaam] = useState(() => getItem(PROFIEL_NAAM_KEY) || '')
  const [naam, setNaam] = useState(opgeslagenNaam)
  const [fout, setFout] = useState('')
  const [status, setStatus] = useState('')
  const [instellingenFout, setInstellingenFout] = useState('')
  useAankondiging(status)

  // Het toestel kan het openen weigeren (gezien op het Apple-reviewtoestel)
  async function instellingenOpenen() {
    setInstellingenFout('')
    if (await openTelefoonInstellingen() === 'mislukt') {
      setInstellingenFout('De instellingen konden niet worden geopend. Open de app Instellingen op je telefoon zelf.')
      logMelding('fout_instellingen_openen_mislukt', { component: 'SchermProfiel' })
    }
  }

  function opslaan() {
    const schoon = schoonNaamOp(naam)
    setFout(''); setStatus('')
    if (!schoon) {
      setFout('Vul een naam in of gebruik "Naam verwijderen" om je naam te wissen.')
      return
    }
    setItem(PROFIEL_NAAM_KEY, schoon)
    setOpgeslagenNaam(schoon)
    setNaam(schoon)
    setStatus('Opgeslagen.')
    logMelding('succes_profielnaam_opgeslagen', { component: 'SchermProfiel' })
  }

  function verwijderen() {
    removeItem(PROFIEL_NAAM_KEY)
    setOpgeslagenNaam(''); setNaam(''); setFout('')
    setStatus('Naam verwijderd.')
    logMelding('succes_profielnaam_verwijderd', { component: 'SchermProfiel' })
  }

  return (
    <SafeAreaView style={stijlen.scherm} edges={['top', 'bottom']}>
      <Kop titel="Profiel" />
      <KeyboardAvoidingView style={stijlen.vul} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={stijlen.inhoud} keyboardShouldPersistTaps="handled">
          <Kaart>
            <Text style={stijlen.uitleg}>
              Je naam wordt alvast ingevuld als je meedoet aan een potje. Hij blijft alleen op deze telefoon.
            </Text>
            <Text style={stijlen.label} nativeID="label-profiel" {...ZICHTBAAR_LABEL}>Jouw naam</Text>
            <TextInput
              style={[stijlen.input, fout ? stijlen.inputFout : null]}
              value={naam}
              onChangeText={t => { setNaam(t); setFout(''); setStatus('') }}
              placeholder="bijv. Jan"
              placeholderTextColor={kleuren.grijs500}
              maxLength={MAX_NAAM}
              autoCorrect={false}
              autoComplete="nickname"
              textContentType="nickname"
              returnKeyType="done"
              onSubmitEditing={opslaan}
              accessibilityLabel="Jouw naam"
              accessibilityLabelledBy="label-profiel"
            />
            <Text style={stijlen.teller}>{naam.length}/{MAX_NAAM}</Text>
            <Foutmelding>{fout}</Foutmelding>
            {status ? <Text style={stijlen.status} accessibilityLiveRegion="polite">✓ {status}</Text> : null}
            <View style={stijlen.knoppen}>
              <Knop label="Opslaan" onPress={opslaan} uitgeschakeld={schoonNaamOp(naam) === opgeslagenNaam && !!opgeslagenNaam} />
              {opgeslagenNaam ? <Knop label="Naam verwijderen" variant="secundair" onPress={verwijderen} /> : null}
            </View>
          </Kaart>

          <Kaart>
            <Text style={stijlen.kop} accessibilityRole="header">Tekstgrootte</Text>
            <Text style={stijlen.uitleg}>
              Digipot volgt de tekstgrootte van je telefoon. Je past die aan in de instellingen van je
              telefoon, bij Toegankelijkheid of Weergave.
            </Text>
            <Knop label="Instellingen van de telefoon openen" variant="secundair" onPress={instellingenOpenen} />
            <Foutmelding>{instellingenFout}</Foutmelding>
          </Kaart>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const stijlen = StyleSheet.create({
  scherm: { flex: 1, backgroundColor: kleuren.grijs50 },
  vul: { flex: 1 },
  inhoud: { padding: maten.marge, paddingTop: 0 },
  kop: { fontSize: 18, fontWeight: '600', color: kleuren.grijs900, marginBottom: 6 },
  uitleg: { fontSize: 15, color: kleuren.grijs600, marginBottom: 12, lineHeight: 21 },
  label: { fontSize: 15, fontWeight: '600', color: kleuren.grijs900, marginBottom: 6 },
  input: {
    minHeight: maten.aanraakMinimum, borderWidth: 1.5, borderColor: kleuren.grijs500, borderRadius: maten.radius,
    paddingHorizontal: 12, fontSize: 17, color: kleuren.grijs900, backgroundColor: kleuren.wit,
  },
  inputFout: { borderColor: kleuren.rood },
  teller: { alignSelf: 'flex-end', fontSize: 13, color: kleuren.grijs500, marginTop: 4 },
  status: { color: kleuren.groen700, fontSize: 15, marginTop: 6 },
  knoppen: { gap: 10, marginTop: 12 },
})
