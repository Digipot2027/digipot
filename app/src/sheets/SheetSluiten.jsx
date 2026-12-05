import { useState } from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { logFout } from '../utils/logFout'
import BottomSheet from '../componenten/BottomSheet'
import Knop from '../componenten/Knop'
import Melding from '../componenten/Melding'
import Foutmelding from '../componenten/Foutmelding'
import { kleuren } from '../thema'

/** Pot sluiten (app) — zelfde inhoud als web ModalSluiten. */
export default function SheetSluiten({ zichtbaar, aantalActief, onBevestig, onSluiten }) {
  const [laden, setLaden] = useState(false)
  const [fout, setFout] = useState('')
  const wie = aantalActief === 1 ? '1 deelnemer' : `${aantalActief} deelnemers`

  async function bevestig() {
    setLaden(true); setFout('')
    try {
      await onBevestig()
    } catch (e) {
      setFout(logFout(e, { component: 'SheetSluiten', actie: 'sluiten' }))
    } finally {
      setLaden(false)
    }
  }

  return (
    <BottomSheet zichtbaar={zichtbaar} titel="Pot sluiten?" onSluiten={() => { setFout(''); onSluiten() }} bezig={laden}>
      <Text style={stijlen.sub}>
        Dit is <Text style={stijlen.vet}>onomkeerbaar</Text>. Iedereen ziet direct wie geld terugkrijgt en wie moet bijbetalen.
      </Text>
      <Melding variant="fout">De pot wordt direct gesloten voor {wie}. Daarna is de eindafrekening definitief.</Melding>
      <Foutmelding>{fout}</Foutmelding>
      <View style={stijlen.knoppen}>
        <Knop label={laden ? 'Bezig...' : 'Ja, sluit de pot'} variant="gevaar" onPress={bevestig} bezig={laden} />
        <Knop label="Annuleren" variant="secundair" onPress={onSluiten} uitgeschakeld={laden} />
      </View>
    </BottomSheet>
  )
}

const stijlen = StyleSheet.create({
  sub: { fontSize: 16, color: kleuren.grijs600, marginBottom: 12, lineHeight: 22 },
  vet: { fontWeight: '700', color: kleuren.grijs900 },
  knoppen: { gap: 10, marginTop: 16 },
})
