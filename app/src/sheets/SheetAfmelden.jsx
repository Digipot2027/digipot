import { useState } from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { formatBedrag } from '@digipot/shared/formatBedrag'
import BottomSheet from '../componenten/BottomSheet'
import Knop from '../componenten/Knop'
import Melding from '../componenten/Melding'
import Foutmelding from '../componenten/Foutmelding'
import { kleuren } from '../thema'

/**
 * Afmelden (app) — zelfde inhoud als web ModalAfmelden, incl. waarschuwing
 * voor de laatste actieve deelnemer (zombie-preventie) en het achtergelaten bedrag.
 * `onBevestig` gooit bij een fout; de tekst komt dan via `fout` terug.
 */
export default function SheetAfmelden({ zichtbaar, isLaatsteActieve, achtergelatenBedrag, valuta, onBevestig, onSluiten }) {
  const [laden, setLaden] = useState(false)
  const [fout, setFout] = useState('')

  async function bevestig() {
    setLaden(true); setFout('')
    try {
      const foutTekst = await onBevestig()
      if (foutTekst) setFout(foutTekst)
    } finally {
      setLaden(false)
    }
  }

  const punten = [
    'Je telt niet meer mee in nieuwe betalingen.',
    'Je kunt niet opnieuw deelnemen aan deze pot.',
    'Je storting blijft zichtbaar in de eindafrekening.',
  ]

  return (
    <BottomSheet zichtbaar={zichtbaar} titel="Afmelden?" onSluiten={() => { setFout(''); onSluiten() }} bezig={laden}>
      <Text style={stijlen.sub}>Dit is onomkeerbaar. Na het afmelden:</Text>
      {punten.map((p, i) => <Text key={p} style={stijlen.punt}>{i + 1}. {p}</Text>)}
      {isLaatsteActieve && (
        <Text style={[stijlen.punt, stijlen.vet]}>
          4. Het potje wordt direct afgesloten — jij bent de laatste actieve deelnemer.
        </Text>
      )}
      {achtergelatenBedrag > 0 && (
        <View style={stijlen.ruimte}>
          <Melding variant="let">
            Je laat ~{formatBedrag(achtergelatenBedrag, valuta)} achter in de pot voor de andere deelnemers.
          </Melding>
        </View>
      )}
      <Foutmelding>{fout}</Foutmelding>
      <View style={stijlen.knoppen}>
        <Knop label={laden ? 'Bezig...' : 'Ja, meld me af'} variant="gevaar" onPress={bevestig} bezig={laden} />
        <Knop label="Annuleren" variant="secundair" onPress={onSluiten} uitgeschakeld={laden} />
      </View>
    </BottomSheet>
  )
}

const stijlen = StyleSheet.create({
  sub: { fontSize: 16, color: kleuren.grijs600, marginBottom: 8 },
  punt: { fontSize: 16, color: kleuren.grijs900, marginBottom: 6, lineHeight: 22 },
  vet: { fontWeight: '700' },
  ruimte: { marginTop: 8 },
  knoppen: { gap: 10, marginTop: 16 },
})
