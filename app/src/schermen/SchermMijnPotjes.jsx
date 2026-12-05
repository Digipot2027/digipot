import { View, Text, StyleSheet, FlatList, RefreshControl } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { formatBedrag } from '@digipot/shared/formatBedrag'
import { useMijnPotjes } from '../hooks/useMijnPotjes'
import Kop from '../componenten/Kop'
import Kaart from '../componenten/Kaart'
import NavRij from '../componenten/NavRij'
import Knop from '../componenten/Knop'
import Laden from '../componenten/Laden'
import Foutmelding from '../componenten/Foutmelding'
import { kleuren, maten } from '../thema'

const datum = iso => (iso ? new Date(iso).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

/**
 * S2 Open potjes en S3 Gesloten potjes (app) — één scherm, `status` bepaalt de inhoud.
 * @param {{ status: 'open'|'gesloten' }} props
 */
export default function SchermMijnPotjes({ status }) {
  const router = useRouter()
  const { potjes, laden, verversen, fout, herlaad } = useMijnPotjes(status)
  const isOpen = status === 'open'
  const titel = isOpen ? 'Open potjes' : 'Gesloten potjes'

  if (laden) return <Laden label={`${titel} laden`} />

  function rechts(p) {
    if (isOpen) {
      return (
        <View style={stijlen.rechts}>
          <Text style={[stijlen.bedrag, p.potSaldo > 0 ? stijlen.groen : stijlen.grijs]}>{formatBedrag(p.potSaldo, p.valuta)}</Text>
          <Text style={stijlen.klein}>nog te besteden</Text>
        </View>
      )
    }
    if (p.mijnVerrekening === null) return null
    const positief = p.mijnVerrekening >= 0
    return (
      <View style={stijlen.rechts}>
        <Text style={[stijlen.bedrag, positief ? stijlen.groen : stijlen.rood]}>
          {positief ? '+' : '-'}{formatBedrag(Math.abs(p.mijnVerrekening), p.valuta)}
        </Text>
        <Text style={stijlen.klein}>{positief ? 'terug' : 'bijbetalen'}</Text>
      </View>
    )
  }

  function label(p) {
    if (isOpen) {
      return `${p.naam}, ${p.aantalDeelnemers} ${p.aantalDeelnemers === 1 ? 'deelnemer' : 'deelnemers'}, ` +
        `${formatBedrag(p.potSaldo, p.valuta)} nog te besteden`
    }
    const v = p.mijnVerrekening
    const deel = v === null ? '' : v >= 0 ? `, je krijgt ${formatBedrag(v, p.valuta)} terug` : `, je moet ${formatBedrag(-v, p.valuta)} bijbetalen`
    return `${p.naam}, gesloten op ${datum(p.gesloten_op)}${deel}`
  }

  return (
    <SafeAreaView style={stijlen.scherm} edges={['top', 'bottom']}>
      <Kop titel={titel} />
      <FlatList
        contentContainerStyle={stijlen.inhoud}
        data={potjes}
        keyExtractor={p => p.id}
        refreshControl={<RefreshControl refreshing={verversen} onRefresh={herlaad} tintColor={kleuren.groen700} />}
        ListHeaderComponent={fout ? <Foutmelding>{fout}</Foutmelding> : null}
        ListEmptyComponent={fout ? null : (
          <Kaart>
            <Text style={stijlen.leegTitel}>{isOpen ? 'Geen open potjes' : 'Geen gesloten potjes'}</Text>
            <Text style={stijlen.leegTekst}>
              {isOpen ? 'Je doet nog niet mee aan een open potje.' : 'Afgeronde potjes verschijnen hier tot 7 dagen na sluiten.'}
            </Text>
            {isOpen && <Knop label="Nieuw potje maken" onPress={() => router.replace('/')} />}
          </Kaart>
        )}
        renderItem={({ item, index }) => (
          <View style={[stijlen.blok, index === 0 && stijlen.eerste, index === potjes.length - 1 && stijlen.laatste]}>
            <NavRij
              titel={item.naam}
              sub={isOpen
                ? `${item.aantalDeelnemers} ${item.aantalDeelnemers === 1 ? 'deelnemer' : 'deelnemers'} · ${datum(item.aangemaakt_op)}`
                : `Gesloten ${datum(item.gesloten_op)}`}
              rechts={rechts(item)}
              toegankelijkLabel={label(item)}
              onPress={() => router.push(`/potje/${item.id}`)}
              laatste={index === potjes.length - 1}
            />
          </View>
        )}
      />
    </SafeAreaView>
  )
}

const stijlen = StyleSheet.create({
  scherm: { flex: 1, backgroundColor: kleuren.grijs50 },
  inhoud: { padding: maten.marge, paddingTop: 0 },
  blok: { backgroundColor: kleuren.wit, paddingHorizontal: maten.marge, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, borderColor: kleuren.grijs200 },
  eerste: { borderTopLeftRadius: maten.radius, borderTopRightRadius: maten.radius, borderTopWidth: StyleSheet.hairlineWidth },
  laatste: { borderBottomLeftRadius: maten.radius, borderBottomRightRadius: maten.radius, borderBottomWidth: StyleSheet.hairlineWidth },
  rechts: { alignItems: 'flex-end' },
  bedrag: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  groen: { color: kleuren.groen700 },
  rood: { color: '#b91c1c' },
  grijs: { color: kleuren.grijs600 },
  klein: { fontSize: 12, color: kleuren.grijs600 },
  leegTitel: { fontSize: 17, fontWeight: '600', color: kleuren.grijs900, marginBottom: 4 },
  leegTekst: { fontSize: 15, color: kleuren.grijs600, marginBottom: 12 },
})
