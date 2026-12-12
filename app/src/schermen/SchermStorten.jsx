import { useState, useRef, useEffect } from 'react'
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { randomUUID } from 'expo-crypto'
import { berekenSaldi } from '@digipot/shared/berekenSaldi'
import { formatBedrag, parseBedrag } from '@digipot/shared/formatBedrag'
import { beperkDecimalen, valideerBedragRealtime } from '@digipot/shared/valideer'
import { meldingVoorTransactieCode } from '@digipot/shared/transactieRegels'
import { STANDAARD_VALUTA, MAX_BEDRAG, SNELBEDRAGEN } from '@digipot/shared/constants'
import { supabase } from '../supabaseClient'
import { usePotje } from '../hooks/usePotje'
import { registreerTransactie } from '../acties/potjeActies'
import { logFout } from '../utils/logFout'
import { logMelding } from '../utils/logMelding'
import Kaart from '../componenten/Kaart'
import Knop from '../componenten/Knop'
import Foutmelding from '../componenten/Foutmelding'
import Melding from '../componenten/Melding'
import Laden from '../componenten/Laden'
import { kleuren, maten } from '../thema'
import { ZICHTBAAR_LABEL } from '../utils/toegankelijkheid'

/** Na een geslaagde storting zo lang de bevestiging tonen (zelfde als web). */
const SUCCES_DUUR_MS = 1200

/**
 * Scherm 3 — Storten/Inleggen (app). Equivalent van web PaginaStorten:
 * snelkeuze (€5/10/20/50) of ander bedrag, max. 2 decimalen, max. €999,99.
 *
 * Idempotent: één idempotency-sleutel per bedrag-keuze. Mislukt de storting
 * door een time-out en tikt de gebruiker opnieuw, dan gaat dezelfde sleutel
 * mee — de storting kan dus nooit dubbel geboekt worden.
 */
export default function SchermStorten({ potjeId }) {
  const router = useRouter()
  const { potje, deelnemers, transacties, deelnemer, laden, fout } = usePotje(potjeId)
  const [gekozenBedrag, setGekozenBedrag] = useState(null)
  const [vrijeInvoer, setVrijeInvoer] = useState('')
  const [vrijActief, setVrijActief] = useState(false)
  const [invoerFout, setInvoerFout] = useState('')
  const [decimaalStatus, setDecimaalStatus] = useState('')
  const [bezig, setBezig] = useState(false)
  const [geslaagd, setGeslaagd] = useState(false)
  const bezigRef = useRef(false)
  const sleutelRef = useRef(randomUUID())
  const timerRef = useRef(null)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  // Potje gesloten terwijl je hier bent → terug naar het potje (Eindafrekening)
  useEffect(() => {
    if (!laden && potje?.status === 'gesloten') router.replace(`/potje/${potjeId}`)
  }, [laden, potje, potjeId, router])

  if (laden) return <Laden label="Storten laden" />
  if (fout) {
    return (
      <SafeAreaView style={stijlen.scherm}>
        <View style={stijlen.inhoud}>
          <Melding variant="fout" dringend>{fout}</Melding>
          <Knop label="Terug" variant="secundair" onPress={terug} />
        </View>
      </SafeAreaView>
    )
  }

  const valuta = potje?.valuta ?? STANDAARD_VALUTA
  const effectiefBedrag = gekozenBedrag !== null
    ? gekozenBedrag
    : (vrijActief && vrijeInvoer.trim() ? parseBedrag(vrijeInvoer) : null)
  const bedragGeldig = effectiefBedrag !== null && !isNaN(effectiefBedrag) && effectiefBedrag > 0 && effectiefBedrag <= MAX_BEDRAG

  function terug() {
    if (router.canGoBack()) router.back()
    else router.replace(`/potje/${potjeId}`)
  }

  function nieuweSleutel() { sleutelRef.current = randomUUID() }

  function kiesSnel(bedrag) {
    setGekozenBedrag(bedrag); setVrijeInvoer(''); setVrijActief(false)
    setInvoerFout(''); setDecimaalStatus(''); nieuweSleutel()
  }

  function wijzigVrij(tekst) {
    const nieuw = beperkDecimalen(tekst)
    setVrijeInvoer(nieuw); setGekozenBedrag(null); nieuweSleutel()
    const scheiding = nieuw.search(/[,.]/)
    setDecimaalStatus(scheiding !== -1 && nieuw.slice(scheiding + 1).length === 2 ? 'Bedragen hebben maximaal 2 decimalen.' : '')
    setInvoerFout(valideerBedragRealtime(nieuw, MAX_BEDRAG) ?? '')
  }

  async function handleStorten() {
    setInvoerFout('')
    if (!bedragGeldig) {
      if (effectiefBedrag !== null && effectiefBedrag > MAX_BEDRAG) {
        setInvoerFout('Het maximale bedrag per storting is €999,99.')
        logMelding('fout_validatie_bedrag_te_hoog', { component: 'SchermStorten' })
      } else {
        setInvoerFout('Kies een bedrag of voer een bedrag in.')
        logMelding('fout_validatie_geen_bedrag', { component: 'SchermStorten' })
      }
      return
    }
    if (bezigRef.current) return
    bezigRef.current = true
    setBezig(true)
    try {
      const { potSaldo } = berekenSaldi(deelnemers, transacties)
      await registreerTransactie({
        supabase, potjeId, deelnemer, type: 'storting', bedrag: effectiefBedrag,
        potSaldo, potjeStatus: potje?.status, idempotencyKey: sleutelRef.current,
      })
      logMelding('succes_storting_geslaagd', { component: 'SchermStorten' })
      setGeslaagd(true)
      timerRef.current = setTimeout(terug, SUCCES_DUUR_MS)
    } catch (e) {
      bezigRef.current = false
      setBezig(false)
      const regelMelding = meldingVoorTransactieCode(e?.message, b => formatBedrag(b, valuta))
      if (regelMelding) {
        setInvoerFout(regelMelding)
        logMelding(`fout_gebruiker_${String(e.message).split(':')[0].toLowerCase()}`, { component: 'SchermStorten' })
      } else {
        setInvoerFout(logFout(e, { component: 'SchermStorten', actie: 'storten' }))
      }
    }
  }

  const knopLabel = geslaagd
    ? `✓ ${formatBedrag(effectiefBedrag, valuta)} gestort`
    : bezig ? 'Bezig...'
      : bedragGeldig ? `${formatBedrag(effectiefBedrag, valuta)} storten` : 'Storten'

  return (
    <SafeAreaView style={stijlen.scherm} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={stijlen.vul} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={stijlen.inhoud} keyboardShouldPersistTaps="handled">
          <Kaart>
            <Text style={stijlen.titel} accessibilityRole="header">Storten</Text>
            <Text style={stijlen.subtitel}>{potje?.naam}</Text>
          </Kaart>

          <Kaart>
            <Text style={stijlen.label}>Kies een bedrag</Text>
            <View style={stijlen.snelGrid} accessibilityRole="radiogroup" accessibilityLabel="Standaardbedragen">
              {SNELBEDRAGEN.map(b => {
                const actief = gekozenBedrag === b
                return (
                  <Pressable
                    key={b}
                    onPress={() => kiesSnel(b)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: actief }}
                    style={[stijlen.snelKnop, actief && stijlen.snelKnopActief]}
                  >
                    <Text style={[stijlen.snelTekst, actief && stijlen.snelTekstActief]}>{formatBedrag(b, valuta)}</Text>
                  </Pressable>
                )
              })}
            </View>

            {!vrijActief ? (
              <Knop label="Ander bedrag" variant="secundair"
                onPress={() => { setVrijActief(true); setGekozenBedrag(null); setInvoerFout(''); nieuweSleutel() }} />
            ) : (
              <>
                <Text style={stijlen.label} nativeID="label-vrij" {...ZICHTBAAR_LABEL}>Ander bedrag ({valuta})</Text>
                <TextInput
                  style={[stijlen.input, invoerFout ? stijlen.inputFout : null]}
                  value={vrijeInvoer}
                  onChangeText={wijzigVrij}
                  keyboardType="decimal-pad"
                  placeholder="bijv. 35,00"
                  placeholderTextColor={kleuren.grijs500}
                  autoFocus
                  accessibilityLabel={`Ander bedrag in ${valuta}`}
                  accessibilityLabelledBy="label-vrij"
                />
              </>
            )}
            {decimaalStatus && vrijActief ? <Text style={stijlen.info} accessibilityLiveRegion="polite">{decimaalStatus}</Text> : null}
            <Foutmelding>{invoerFout}</Foutmelding>
          </Kaart>

          <Kaart>
            <Knop label={knopLabel} onPress={handleStorten} bezig={bezig} uitgeschakeld={geslaagd} />
            <View style={stijlen.ruimte}>
              <Knop label="Annuleren" variant="secundair" onPress={terug} uitgeschakeld={bezig || geslaagd} />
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
  inhoud: { padding: maten.marge },
  titel: { fontSize: 26, fontWeight: '700', color: kleuren.grijs900 },
  subtitel: { fontSize: 17, color: kleuren.grijs600, marginTop: 4 },
  label: { fontSize: 15, fontWeight: '600', color: kleuren.grijs900, marginBottom: 8, marginTop: 4 },
  snelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  snelKnop: {
    flexGrow: 1, flexBasis: '45%', minHeight: maten.aanraakMinimum, borderRadius: maten.radius,
    backgroundColor: kleuren.accentLicht, borderWidth: 1.5, borderColor: kleuren.accentRand,
    alignItems: 'center', justifyContent: 'center', paddingVertical: 10,
  },
  snelKnopActief: { backgroundColor: kleuren.accent, borderColor: kleuren.accent },
  // accent op accentLicht: 5,5:1
  snelTekst: { fontSize: 18, fontWeight: '600', color: kleuren.accent },
  snelTekstActief: { color: kleuren.wit },
  input: {
    minHeight: maten.aanraakMinimum, borderWidth: 1.5, borderColor: kleuren.grijs500, borderRadius: maten.radius,
    paddingHorizontal: 12, fontSize: 18, color: kleuren.grijs900, backgroundColor: kleuren.wit,
  },
  inputFout: { borderColor: kleuren.rood },
  info: { fontSize: 14, color: kleuren.grijs600, marginTop: 6 },
  ruimte: { marginTop: 12 },
})
