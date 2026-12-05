import { useState } from 'react'
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { berekenSaldi, heeftGestort, berekenAchtergelatenBedrag } from '@digipot/shared/berekenSaldi'
import { formatBedrag } from '@digipot/shared/formatBedrag'
import { werkDeelnemerBij } from '@digipot/shared/realtimeReducers'
import { STANDAARD_VALUTA } from '@digipot/shared/constants'
import { supabase } from '../supabaseClient'
import { registreerTransactie, meldAf, sluitPotje } from '../acties/potjeActies'
import { deelLink } from '../utils/deelLink'
import { logFout } from '../utils/logFout'
import { logMelding } from '../utils/logMelding'
import Knop from '../componenten/Knop'
import Kaart from '../componenten/Kaart'
import Tandwiel from '../componenten/Tandwiel'
import Foutmelding from '../componenten/Foutmelding'
import SheetBetaling from '../sheets/SheetBetaling'
import SheetAfmelden from '../sheets/SheetAfmelden'
import SheetSluiten from '../sheets/SheetSluiten'
import { kleuren, maten } from '../thema'

/**
 * Scherm 4 — Overzicht (app). Equivalent van web PaginaOverzicht:
 * saldo, gemiddelde, deelnemers, en de acties Vrienden uitnodigen, Storten,
 * Betaling, Afmelden en Pot sluiten. Alles live via usePotje (in SchermPotje).
 */
export default function SchermOverzicht({
  potjeId, potje, deelnemers, transacties, ikzelf, online, verversen, herlaad,
  setDeelnemer, setDeelnemers, toonToast,
}) {
  const router = useRouter()
  const [sheet, setSheet] = useState(null) // null | 'betaling' | 'afmelden' | 'sluiten'
  const [deelFout, setDeelFout] = useState('')

  const valuta = potje?.valuta ?? STANDAARD_VALUTA
  const fmt = b => formatBedrag(b, valuta)
  const saldi = berekenSaldi(deelnemers, transacties)
  const actieveDeelnemers = deelnemers.filter(d => d.actief !== false)
  const gemiddelde = actieveDeelnemers.length > 0 ? saldi.potSaldo / actieveDeelnemers.length : 0
  const ikBenActief = ikzelf?.actief !== false
  const ikHebGestort = heeftGestort(saldi.deelnemersSaldi, ikzelf?.id)
  const heeftTransacties = transacties.length > 0
  const achtergelaten = ikBenActief
    ? berekenAchtergelatenBedrag(saldi.deelnemersSaldi, ikzelf?.id, saldi.potSaldo, saldi.potTotaal)
    : null
  const isLaatsteActieve = ikBenActief && actieveDeelnemers.length === 1 && actieveDeelnemers[0]?.id === ikzelf?.id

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

  async function handleBetaling(bedrag, idempotencyKey) {
    await registreerTransactie({
      supabase, potjeId, deelnemer: ikzelf, type: 'betaling', bedrag,
      potSaldo: saldi.potSaldo, potjeStatus: potje?.status, idempotencyKey,
    })
    setSheet(null)
    logMelding('succes_betaling_geslaagd', { component: 'SchermOverzicht' })
    toonToast(`Betaling van ${fmt(bedrag)} geregistreerd.`, 'ok')
  }

  /** @returns {Promise<string|null>} fouttekst voor de sheet, of null bij succes */
  async function handleAfmelden() {
    try {
      const bijgewerkt = await meldAf({ supabase, deelnemer: ikzelf })
      if (!bijgewerkt) return 'Afmelden mislukt. Je deelnemersprofiel is niet meer beschikbaar.'
      setDeelnemer(bijgewerkt)
      setDeelnemers(prev => werkDeelnemerBij(prev, bijgewerkt))
      setSheet(null)
      logMelding('succes_afgemeld', { component: 'SchermOverzicht' })
      toonToast('Je bent afgemeld. Je telt niet meer mee bij nieuwe betalingen.', 'info')
      return null
    } catch (e) {
      return logFout(e, { component: 'SchermOverzicht', actie: 'afmelden' })
    }
  }

  async function handleSluiten() {
    await sluitPotje({ supabase, potjeId, deelnemer: ikzelf })
    setSheet(null)
    logMelding('succes_potje_gesloten', { component: 'SchermOverzicht' })
    herlaad() // realtime levert de sluiting ook; herladen maakt het zeker
  }

  return (
    <SafeAreaView style={stijlen.scherm} edges={['top', 'bottom']}>
      {!online && (
        <View style={stijlen.banner} accessibilityRole="alert" accessibilityLiveRegion="assertive">
          <Text style={stijlen.bannerTekst}>Verbinding verbroken. Wijzigingen worden niet opgeslagen.</Text>
        </View>
      )}
      <ScrollView
        contentContainerStyle={stijlen.inhoud}
        refreshControl={<RefreshControl refreshing={verversen} onRefresh={herlaad} tintColor={kleuren.groen700} />}
      >
        <Kaart>
          <View style={stijlen.kopRij}>
            <Text style={stijlen.titel} accessibilityRole="header">{potje?.naam}</Text>
            <Tandwiel />
          </View>
          <Text style={stijlen.saldo}>{fmt(saldi.potSaldo)} in de pot</Text>
          {actieveDeelnemers.length > 1 && (
            <Text style={stijlen.gemiddelde}>{fmt(gemiddelde)} gemiddeld per persoon</Text>
          )}
          {!ikBenActief && <Text style={stijlen.badge}>Afgemeld</Text>}
        </Kaart>

        <Kaart>
          <Text style={stijlen.kop} accessibilityRole="header">
            Deelnemers ({actieveDeelnemers.length}/{deelnemers.length})
          </Text>
          {deelnemers.map(d => {
            const s = saldi.deelnemersSaldi.find(x => x.id === d.id)
            const gestort = fmt(s?.gestort || 0)
            const uitgegeven = fmt(s?.betaald || 0)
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

        <Kaart>
          <Knop label="Vrienden uitnodigen" variant="uitnodigen" onPress={handleUitnodigen}
            hint="Opent het deelmenu met de link naar dit potje" />
          <Foutmelding>{deelFout}</Foutmelding>

          <View style={stijlen.knoppenRij}>
            <View style={stijlen.vul}>
              <Knop label="Storten" onPress={() => router.push(`/potje/${potjeId}/storten`)} uitgeschakeld={!ikBenActief} />
            </View>
            <View style={stijlen.vul}>
              <Knop label="Betaling" variant="secundair" onPress={() => setSheet('betaling')}
                uitgeschakeld={!ikBenActief || saldi.potSaldo === 0} />
            </View>
          </View>
          {ikBenActief && saldi.potSaldo === 0 && (
            <Text style={stijlen.hint}>Geen saldo beschikbaar. Voeg eerst een storting toe.</Text>
          )}
          {!ikBenActief && (
            <Text style={stijlen.hint}>Je hebt je afgemeld en kunt geen transacties meer invoeren.</Text>
          )}

          <Text style={stijlen.sectie} accessibilityRole="header">Beheer</Text>
          <Knop
            label={ikBenActief ? 'Afmelden' : 'Afgemeld'}
            variant="secundair"
            onPress={() => setSheet('afmelden')}
            uitgeschakeld={!ikBenActief || !ikHebGestort}
          />
          {ikBenActief && !ikHebGestort && <Text style={stijlen.hint}>Eerst storten om je te kunnen afmelden.</Text>}
          <View style={stijlen.ruimte}>
            <Knop label="Pot sluiten" variant="gevaar" onPress={() => setSheet('sluiten')}
              uitgeschakeld={!heeftTransacties || !ikBenActief} />
          </View>
          <Text style={stijlen.hint}>Iedereen kan het potje afsluiten.</Text>
        </Kaart>
      </ScrollView>

      <SheetBetaling
        zichtbaar={sheet === 'betaling'}
        potSaldo={saldi.potSaldo}
        valuta={valuta}
        onBevestig={handleBetaling}
        onSluiten={() => setSheet(null)}
      />
      <SheetAfmelden
        zichtbaar={sheet === 'afmelden'}
        isLaatsteActieve={isLaatsteActieve}
        achtergelatenBedrag={achtergelaten}
        valuta={valuta}
        onBevestig={handleAfmelden}
        onSluiten={() => setSheet(null)}
      />
      <SheetSluiten
        zichtbaar={sheet === 'sluiten'}
        aantalActief={actieveDeelnemers.length}
        onBevestig={handleSluiten}
        onSluiten={() => setSheet(null)}
      />
    </SafeAreaView>
  )
}

const stijlen = StyleSheet.create({
  scherm: { flex: 1, backgroundColor: kleuren.grijs50 },
  inhoud: { padding: maten.marge, paddingBottom: 96 },
  vul: { flex: 1 },
  banner: { backgroundColor: kleuren.rood, paddingVertical: 10, paddingHorizontal: 16 },
  bannerTekst: { color: kleuren.wit, fontSize: 15, textAlign: 'center' },
  kopRij: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titel: { flexShrink: 1, fontSize: 26, fontWeight: '700', color: kleuren.grijs900 },
  saldo: { fontSize: 17, color: kleuren.grijs600, marginTop: 4 },
  gemiddelde: { fontSize: 15, color: kleuren.grijs600, marginTop: 2 },
  kop: { fontSize: 18, fontWeight: '600', color: kleuren.grijs900, marginBottom: 8 },
  sectie: { fontSize: 13, fontWeight: '700', color: kleuren.grijs600, textTransform: 'uppercase', marginTop: 20, marginBottom: 8 },
  rij: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8,
    paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: kleuren.grijs200,
  },
  rijNaam: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  naam: { fontSize: 17, color: kleuren.grijs900 },
  naamIkzelf: { fontWeight: '600' },
  naamAfgemeld: { color: kleuren.grijs600, textDecorationLine: 'line-through' },
  rijBedragen: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  bedragLabel: { fontSize: 13, color: kleuren.grijs600 },
  bedrag: { fontSize: 16, color: kleuren.grijs900, fontVariant: ['tabular-nums'], marginRight: 8 },
  badge: {
    alignSelf: 'flex-start', fontSize: 13, color: kleuren.oranje700, backgroundColor: kleuren.oranjeLicht,
    borderColor: kleuren.oranjeRand, borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2,
    marginTop: 6, overflow: 'hidden',
  },
  knoppenRij: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  hint: { fontSize: 14, color: kleuren.grijs600, marginTop: 6 },
  ruimte: { marginTop: 10 },
})
