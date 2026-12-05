import { useState } from 'react'
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Linking } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { berekenSaldi } from '@digipot/shared/berekenSaldi'
import { formatBedrag } from '@digipot/shared/formatBedrag'
import { STANDAARD_VALUTA } from '@digipot/shared/constants'
import { bouwPotjeUrl } from '@digipot/shared/deelUrl'
import { usePotje } from '../hooks/usePotje'
import { deelLink } from '../utils/deelLink'
import { logMelding } from '../utils/logMelding'
import Knop from '../componenten/Knop'
import Kaart from '../componenten/Kaart'
import Melding from '../componenten/Melding'
import { kleuren, maten } from '../thema'

/**
 * Scherm 4 — Overzicht (app), eerste versie: alleen lezen + realtime.
 *
 * Toont naam, saldo, gemiddelde per actieve deelnemer en de deelnemerslijst
 * (gestort / uitgegeven), berekend met @digipot/shared/berekenSaldi.
 * Storten, Betaling, Afmelden, Pot sluiten, Deelnemer en Eindafrekening
 * volgen in latere trajecten; tot dan verwijst de app naar de webversie.
 *
 * @param {object} props
 * @param {string} props.potjeId - gevalideerde UUID (zie route potje/[id])
 */
export default function SchermOverzicht({ potjeId }) {
  const router = useRouter()
  const { potje, deelnemers, transacties, deelnemer: ikzelf, laden, verversen, fout, online, herlaad } = usePotje(potjeId)
  const [deelFout, setDeelFout] = useState('')

  if (laden) {
    return (
      <SafeAreaView style={[stijlen.scherm, stijlen.midden]}>
        <ActivityIndicator size="large" color={kleuren.groen700} accessibilityLabel="Potje laden" />
      </SafeAreaView>
    )
  }

  if (fout) {
    return (
      <SafeAreaView style={stijlen.scherm}>
        <View style={stijlen.inhoud}>
          <Melding variant="fout" dringend>{fout}</Melding>
          <Knop label="Nieuw potje maken" variant="secundair" onPress={() => router.replace('/')} />
        </View>
      </SafeAreaView>
    )
  }

  const valuta = potje?.valuta ?? STANDAARD_VALUTA
  const saldi = berekenSaldi(deelnemers, transacties)
  const actieveDeelnemers = deelnemers.filter(d => d.actief !== false)
  const gemiddelde = actieveDeelnemers.length > 0 ? saldi.potSaldo / actieveDeelnemers.length : 0
  const isGesloten = potje?.status === 'gesloten'
  const webUrl = bouwPotjeUrl(potjeId)

  async function handleUitnodigen() {
    setDeelFout('')
    await deelLink(
      potje?.naam ?? '',
      () => logMelding('succes_link_gedeeld', { component: 'SchermOverzicht' }),
      () => {
        logMelding('fout_link_delen_mislukt', { component: 'SchermOverzicht' })
        setDeelFout('Delen is niet gelukt. Probeer het opnieuw.')
      },
      potjeId,
    )
  }

  return (
    <SafeAreaView style={stijlen.scherm} edges={['top', 'bottom']}>
      {!online && (
        <View style={stijlen.banner} accessibilityRole="alert" accessibilityLiveRegion="assertive">
          <Text style={stijlen.bannerTekst}>Verbinding verbroken. Gegevens worden niet bijgewerkt.</Text>
        </View>
      )}
      <ScrollView
        contentContainerStyle={stijlen.inhoud}
        refreshControl={
          <RefreshControl refreshing={verversen} onRefresh={herlaad} tintColor={kleuren.groen700}
            accessibilityLabel="Vernieuwen" />
        }
      >
        {/* Header */}
        <Kaart>
          <Text style={stijlen.titel} accessibilityRole="header">{potje?.naam}</Text>
          <Text style={stijlen.saldo}>{formatBedrag(saldi.potSaldo, valuta)} in de pot</Text>
          {actieveDeelnemers.length > 1 && (
            <Text style={stijlen.gemiddelde}>{formatBedrag(gemiddelde, valuta)} gemiddeld per persoon</Text>
          )}
          {ikzelf?.actief === false && <Text style={stijlen.badge}>Afgemeld</Text>}
        </Kaart>

        {isGesloten && (
          <Melding variant="let">
            Dit potje is gesloten. De eindafrekening komt in een volgende versie van de app;
            je kunt hem nu bekijken in de webversie.
          </Melding>
        )}
        {!isGesloten && !ikzelf && (
          <Melding>
            Je doet nog niet mee in dit potje. Meedoen kan in deze versie van de app nog
            niet; gebruik daarvoor de webversie.
          </Melding>
        )}

        {/* Deelnemers */}
        <Kaart>
          <Text style={stijlen.kop} accessibilityRole="header">
            Deelnemers ({actieveDeelnemers.length}/{deelnemers.length})
          </Text>
          {deelnemers.length === 0 && (
            <Text style={stijlen.leeg}>Nog niemand doet mee. Nodig je vrienden uit.</Text>
          )}
          {deelnemers.map(d => {
            const s = saldi.deelnemersSaldi.find(x => x.id === d.id)
            const gestort = formatBedrag(s?.gestort || 0, valuta)
            const uitgegeven = formatBedrag(s?.betaald || 0, valuta)
            const isIkzelf = d.id === ikzelf?.id
            const isAfgemeld = d.actief === false
            return (
              <View
                key={d.id}
                style={stijlen.rij}
                accessible
                accessibilityLabel={
                  `${d.naam}${isIkzelf ? ' (jij)' : ''}${isAfgemeld ? ', afgemeld' : ''}, ` +
                  `gestort ${gestort}, uitgegeven ${uitgegeven}`
                }
              >
                <View style={stijlen.rijNaam}>
                  <Text style={[stijlen.naam, isAfgemeld && stijlen.naamAfgemeld, isIkzelf && stijlen.naamIkzelf]}>
                    {d.naam}{isIkzelf ? ' (jij)' : ''}
                  </Text>
                  {isAfgemeld && <Text style={stijlen.badge}>Afgemeld</Text>}
                </View>
                <View style={stijlen.rijBedragen}>
                  <Text style={stijlen.bedragLabel}>Gestort</Text>
                  <Text style={stijlen.bedrag}>{gestort}</Text>
                  <Text style={stijlen.bedragLabel}>Uitgegeven</Text>
                  <Text style={stijlen.bedrag}>{uitgegeven}</Text>
                </View>
              </View>
            )
          })}
        </Kaart>

        {/* Acties */}
        <Kaart>
          {!isGesloten && (
            <Knop label="Vrienden uitnodigen" variant="uitnodigen" onPress={handleUitnodigen}
              hint="Opent het deelmenu met de link naar dit potje" />
          )}
          {deelFout ? <Text style={stijlen.foutTekst} accessibilityRole="alert">{deelFout}</Text> : null}
          {webUrl && (isGesloten || !ikzelf) && (
            <View style={stijlen.ruimte}>
              <Knop label="Openen in de webversie" variant="secundair"
                onPress={() => Linking.openURL(webUrl)}
                hint="Opent dit potje in je browser" />
            </View>
          )}
          <View style={stijlen.ruimte}>
            <Knop label="Nieuw potje maken" variant="secundair" onPress={() => router.replace('/')} />
          </View>
        </Kaart>
      </ScrollView>
    </SafeAreaView>
  )
}

const stijlen = StyleSheet.create({
  scherm: { flex: 1, backgroundColor: kleuren.grijs50 },
  midden: { alignItems: 'center', justifyContent: 'center' },
  inhoud: { padding: maten.marge },
  banner: { backgroundColor: kleuren.rood, paddingVertical: 10, paddingHorizontal: 16 },
  bannerTekst: { color: kleuren.wit, fontSize: 15, textAlign: 'center' },
  titel: { fontSize: 26, fontWeight: '700', color: kleuren.grijs900 },
  saldo: { fontSize: 17, color: kleuren.grijs600, marginTop: 4 },
  gemiddelde: { fontSize: 15, color: kleuren.grijs600, marginTop: 2 },
  kop: { fontSize: 18, fontWeight: '600', color: kleuren.grijs900, marginBottom: 8 },
  leeg: { fontSize: 15, color: kleuren.grijs600 },
  rij: {
    flexDirection: 'row',
    flexWrap: 'wrap',          // grote tekst (Dynamic Type): bedragen lopen onder de naam door
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: kleuren.grijs200,
    gap: 8,
  },
  rijNaam: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  naam: { fontSize: 17, color: kleuren.grijs900 },
  naamIkzelf: { fontWeight: '600' },
  naamAfgemeld: { color: kleuren.grijs600, textDecorationLine: 'line-through' },
  rijBedragen: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  bedragLabel: { fontSize: 13, color: kleuren.grijs600 },
  bedrag: { fontSize: 16, color: kleuren.grijs900, fontVariant: ['tabular-nums'], marginRight: 8 },
  badge: {
    alignSelf: 'flex-start',
    fontSize: 13,
    color: kleuren.oranje700,
    backgroundColor: kleuren.oranjeLicht,
    borderColor: kleuren.oranjeRand,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 6,
    overflow: 'hidden',
  },
  foutTekst: { color: '#b91c1c', fontSize: 15, marginTop: 8 },
  ruimte: { marginTop: 12 },
})
