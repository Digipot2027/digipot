import { useState } from 'react'
import { View, Text, Pressable, StyleSheet, ScrollView, RefreshControl } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { berekenEindafrekening } from '@digipot/shared/berekenEindafrekening'
import { berekenVereffening } from '@digipot/shared/berekenVereffening'
import { formatBedrag } from '@digipot/shared/formatBedrag'
import { tijdLabel } from '@digipot/shared/tijdUtils'
import { STANDAARD_VALUTA } from '@digipot/shared/constants'
import { openTikkie } from '../utils/openTikkie'
import { logMelding } from '../utils/logMelding'
import Kaart from '../componenten/Kaart'
import Tandwiel from '../componenten/Tandwiel'
import Knop from '../componenten/Knop'
import Foutmelding from '../componenten/Foutmelding'
import { kleuren, maten } from '../thema'

/**
 * Scherm 5 — Eindafrekening (app). Zelfde inhoud als web PaginaEindafrekening;
 * berekening en vereffening uit @digipot/shared.
 */
export default function SchermEindafrekening({ potje, deelnemers, transacties, verversen, herlaad }) {
  const router = useRouter()
  const [open, setOpen] = useState(null)
  const [tikkieFout, setTikkieFout] = useState('')
  const valuta = potje.valuta ?? STANDAARD_VALUTA
  const fmt = b => formatBedrag(b, valuta)
  const saldi = berekenEindafrekening(deelnemers, transacties, potje.gesloten_op)
  const vereffening = berekenVereffening(saldi.deelnemersSaldi)

  const moment = new Date(potje.gesloten_op)
  const datum = moment.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })
  const tijd = moment.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })
  const sluiter = potje.gesloten_door ? (deelnemers.find(d => d.id === potje.gesloten_door)?.naam ?? null) : null
  const sluitRegel = sluiter
    ? `Gesloten op ${datum} door ${sluiter} om ${tijd}.`
    : `Automatisch gesloten op ${datum} om ${tijd}.`

  async function tikkie() {
    setTikkieFout('')
    const r = await openTikkie()
    if (r === 'mislukt') {
      setTikkieFout('Tikkie openen is niet gelukt.')
      logMelding('fout_tikkie_openen_mislukt', { component: 'SchermEindafrekening' })
    }
  }

  return (
    <SafeAreaView style={stijlen.scherm} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={stijlen.inhoud}
        refreshControl={<RefreshControl refreshing={verversen} onRefresh={herlaad} tintColor={kleuren.groen700} />}
      >
        <Kaart>
          <View style={stijlen.kopRij}>
            <Text style={stijlen.titel} accessibilityRole="header">{potje.naam}</Text>
            <Tandwiel />
          </View>
          <Text style={stijlen.sub}>{sluitRegel}</Text>
          <Text style={stijlen.klein}>Dit potje wordt na 7 dagen volledig verwijderd.</Text>
          <View style={stijlen.totaalRij}>
            <Text style={stijlen.totaalLabel}>Totaal in de pot gestort</Text>
            <Text style={stijlen.totaalBedrag}>{fmt(saldi.potTotaal)}</Text>
          </View>
          <View style={stijlen.totaalRij}>
            <Text style={stijlen.totaalLabel}>Totaal uitgegeven</Text>
            <Text style={stijlen.totaalBedrag}>{fmt(saldi.potUitgaven)}</Text>
          </View>
        </Kaart>

        <Kaart>
          <Text style={stijlen.kop} accessibilityRole="header">Eindafrekening per deelnemer</Text>
          {saldi.deelnemersSaldi.map(d => {
            const positief = d.verrekening >= 0
            const bedrag = positief ? `+${fmt(d.verrekening)}` : `-${fmt(Math.abs(d.verrekening))}`
            const status = positief ? 'Ontvangt geld terug' : 'Moet bijbetalen'
            const isOpen = open === d.id
            const eigen = transacties
              .filter(t => t.deelnemer_id === d.id)
              .sort((a, b) => new Date(a.aangemaakt_op) - new Date(b.aangemaakt_op))
            return (
              <View key={d.id} style={stijlen.deelnemer}>
                <Pressable
                  onPress={() => setOpen(isOpen ? null : d.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  accessibilityLabel={`${d.naam}${d.actief === false ? ', afgemeld' : ''}, ${status} ${bedrag}. ` +
                    `Betaald ${fmt(d.betaald)}, in de pot ${fmt(d.gestort)}`}
                  accessibilityHint={isOpen ? 'Verbergt de transacties' : 'Toont de transacties'}
                  style={stijlen.deelnemerKnop}
                >
                  <View style={stijlen.vul}>
                    <Text style={[stijlen.naam, d.actief === false && stijlen.naamAfgemeld]}>{d.naam}</Text>
                    <Text style={stijlen.klein}>Betaald: {fmt(d.betaald)}</Text>
                    <Text style={stijlen.klein}>In de pot: {fmt(d.gestort)}</Text>
                  </View>
                  <View style={stijlen.rechts}>
                    <Text style={[stijlen.verrekening, positief ? stijlen.groen : stijlen.rood]}>{bedrag}</Text>
                    <Text style={stijlen.klein}>{isOpen ? 'verberg ▲' : 'details ▼'}</Text>
                  </View>
                </Pressable>
                <Text style={[stijlen.status, positief ? stijlen.groen : stijlen.rood]}>
                  {positief ? '✓ ' : '! '}{status}
                </Text>
                {isOpen && (
                  <View style={stijlen.detail}>
                    {eigen.length === 0 && <Text style={stijlen.klein}>Geen transacties.</Text>}
                    {eigen.map(t => (
                      <View key={t.id} style={stijlen.detailRij}>
                        <Text style={stijlen.klein}>{t.type === 'storting' ? 'Gestort' : 'Betaald'} · {tijdLabel(t.aangemaakt_op)}</Text>
                        <Text style={stijlen.detailBedrag}>{fmt(t.bedrag)}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )
          })}
        </Kaart>

        {vereffening.length > 0 ? (
          <Kaart>
            <Text style={stijlen.kop} accessibilityRole="header">Vereffening</Text>
            <Text style={stijlen.sub}>
              {vereffening.length === 1 ? 'Eén overboeking om alles te vereffenen' : `${vereffening.length} overboekingen om alles te vereffenen`}
            </Text>
            {vereffening.map(v => (
              <View key={`${v.van}-${v.aan}`} style={stijlen.vereffening}>
                <Text style={stijlen.naam}>{v.van} → {v.aan}: {fmt(v.bedrag)}</Text>
                <Knop
                  label={`${v.aan}: stuur Tikkie naar ${v.van}`}
                  variant="secundair"
                  onPress={tikkie}
                  toegankelijkLabel={`Stuur Tikkie naar ${v.van} voor ${fmt(v.bedrag)}`}
                />
              </View>
            ))}
            <Foutmelding>{tikkieFout}</Foutmelding>
          </Kaart>
        ) : saldi.deelnemersSaldi.length > 0 ? (
          <Kaart>
            <Text style={stijlen.kop}>Alles vereffend</Text>
            <Text style={stijlen.sub}>Er hoeft niemand meer bij te betalen.</Text>
          </Kaart>
        ) : null}

        <Kaart>
          <Knop label="Nieuw potje starten" onPress={() => router.replace('/')} />
        </Kaart>
      </ScrollView>
    </SafeAreaView>
  )
}

const stijlen = StyleSheet.create({
  scherm: { flex: 1, backgroundColor: kleuren.grijs50 },
  inhoud: { padding: maten.marge },
  vul: { flex: 1 },
  kopRij: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titel: { flexShrink: 1, fontSize: 26, fontWeight: '700', color: kleuren.grijs900 },
  kop: { fontSize: 18, fontWeight: '600', color: kleuren.grijs900, marginBottom: 8 },
  sub: { fontSize: 15, color: kleuren.grijs600, marginTop: 4, marginBottom: 8 },
  klein: { fontSize: 14, color: kleuren.grijs600 },
  totaalRij: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', paddingVertical: 6 },
  totaalLabel: { fontSize: 16, color: kleuren.grijs600 },
  totaalBedrag: { fontSize: 16, fontWeight: '700', color: kleuren.grijs900, fontVariant: ['tabular-nums'] },
  deelnemer: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: kleuren.grijs200, paddingVertical: 10 },
  deelnemerKnop: { flexDirection: 'row', gap: 12, minHeight: maten.aanraakMinimum },
  naam: { fontSize: 17, fontWeight: '600', color: kleuren.grijs900 },
  naamAfgemeld: { color: kleuren.grijs600, textDecorationLine: 'line-through' },
  rechts: { alignItems: 'flex-end' },
  verrekening: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  groen: { color: kleuren.groen700 },
  rood: { color: '#b91c1c' },
  status: { fontSize: 14, marginTop: 4 },
  detail: { backgroundColor: kleuren.grijs50, borderRadius: 8, padding: 10, marginTop: 8, gap: 4 },
  detailRij: { flexDirection: 'row', justifyContent: 'space-between' },
  detailBedrag: { fontSize: 14, color: kleuren.grijs900, fontVariant: ['tabular-nums'] },
  vereffening: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: kleuren.grijs200, paddingVertical: 10, gap: 8 },
})
