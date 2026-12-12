import { useState, useRef } from 'react'
import { View, Text, TextInput, StyleSheet } from 'react-native'
import { randomUUID } from 'expo-crypto'
import { formatBedrag, parseBedrag } from '@digipot/shared/formatBedrag'
import { beperkDecimalen, valideerTransactieBedrag } from '@digipot/shared/valideer'
import { meldingVoorTransactieCode } from '@digipot/shared/transactieRegels'
import { MAX_BEDRAG } from '@digipot/shared/constants'
import { logFout } from '../utils/logFout'
import { logMelding } from '../utils/logMelding'
import BottomSheet from '../componenten/BottomSheet'
import Knop from '../componenten/Knop'
import Foutmelding from '../componenten/Foutmelding'
import { kleuren, maten } from '../thema'
import { ZICHTBAAR_LABEL } from '../utils/toegankelijkheid'

/**
 * Betaling registreren (app) — equivalent van web ModalTransactie type 'betaling'.
 * Validatie via @digipot/shared/valideer (incl. saldo en max. 2 decimalen).
 * `onBevestig(bedrag, idempotencyKey)` doet de insert; deze sheet doet de UI.
 */
export default function SheetBetaling({ zichtbaar, potSaldo, valuta, onBevestig, onSluiten }) {
  const [bedrag, setBedrag] = useState('')
  const [laden, setLaden] = useState(false)
  const [fout, setFout] = useState('')
  const bezigRef = useRef(false)
  const sleutelRef = useRef(randomUUID())
  const fmt = b => formatBedrag(b, valuta)
  const bedragNum = parseBedrag(bedrag)
  const geldig = bedrag.length > 0 && !isNaN(bedragNum) && bedragNum > 0 && bedragNum <= MAX_BEDRAG

  function sluit() {
    setBedrag(''); setFout(''); sleutelRef.current = randomUUID()
    onSluiten()
  }

  async function handleBevestig() {
    setFout('')
    const validatieFout = valideerTransactieBedrag(bedrag, bedragNum, { isStorting: false, potSaldo, formatBedrag: fmt, max: MAX_BEDRAG })
    if (validatieFout) { setFout(validatieFout); return }
    if (bezigRef.current) return
    bezigRef.current = true
    setLaden(true)
    try {
      await onBevestig(bedragNum, sleutelRef.current)
      setBedrag(''); sleutelRef.current = randomUUID()
    } catch (e) {
      const regelMelding = meldingVoorTransactieCode(e?.message, fmt)
      if (regelMelding) {
        setFout(regelMelding)
        logMelding(`fout_gebruiker_${String(e.message).split(':')[0].toLowerCase()}`, { component: 'SheetBetaling', actie: 'betaling' })
      } else {
        setFout(logFout(e, { component: 'SheetBetaling', actie: 'betaling' }))
      }
    } finally {
      bezigRef.current = false
      setLaden(false)
    }
  }

  return (
    <BottomSheet zichtbaar={zichtbaar} titel="Betaling registreren" onSluiten={sluit} bezig={laden}>
      <Text style={stijlen.uitleg}>Wat heb je voorgeschoten? Beschikbaar in de pot: {fmt(potSaldo)}.</Text>
      <Text style={stijlen.label} nativeID="label-betaling" {...ZICHTBAAR_LABEL}>Betaald bedrag</Text>
      <TextInput
        style={[stijlen.input, fout ? stijlen.inputFout : null]}
        value={bedrag}
        onChangeText={t => { setBedrag(beperkDecimalen(t)); setFout(''); sleutelRef.current = randomUUID() }}
        keyboardType="decimal-pad"
        placeholder="bijv. 24,50"
        placeholderTextColor={kleuren.grijs500}
        autoFocus
        accessibilityLabel="Betaald bedrag"
        accessibilityLabelledBy="label-betaling"
      />
      <Foutmelding>{fout}</Foutmelding>
      <View style={stijlen.knoppen}>
        <Knop label={laden ? 'Bezig...' : geldig ? `Bevestig ${fmt(bedragNum)}` : 'Bevestig'} onPress={handleBevestig} bezig={laden} />
        <Knop label="Annuleren" variant="secundair" onPress={sluit} uitgeschakeld={laden} />
      </View>
    </BottomSheet>
  )
}

const stijlen = StyleSheet.create({
  uitleg: { fontSize: 15, color: kleuren.grijs600, marginBottom: 12 },
  label: { fontSize: 15, fontWeight: '600', color: kleuren.grijs900, marginBottom: 6 },
  input: {
    minHeight: maten.aanraakMinimum, borderWidth: 1.5, borderColor: kleuren.grijs500, borderRadius: maten.radius,
    paddingHorizontal: 12, fontSize: 18, color: kleuren.grijs900,
  },
  inputFout: { borderColor: kleuren.rood },
  knoppen: { gap: 10, marginTop: 16 },
})
