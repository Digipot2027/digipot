import { Pressable, Text, StyleSheet } from 'react-native'
import { kleuren, maten } from '../thema'

/**
 * Knop met toegankelijke rol, status en minimaal 48×48 aanraakvlak.
 *
 * @param {object}   props
 * @param {string}   props.label            - zichtbare tekst (ook toegankelijke naam)
 * @param {Function} props.onPress
 * @param {'primair'|'secundair'|'uitnodigen'|'gevaar'} [props.variant='primair']
 * @param {boolean}  [props.uitgeschakeld]
 * @param {boolean}  [props.bezig]          - toont bezig-status aan screenreaders
 * @param {string}   [props.hint]           - accessibilityHint
 * @param {string}   [props.toegankelijkLabel] - alleen als de zichtbare tekst niet volstaat
 */
export default function Knop({ label, onPress, variant = 'primair', uitgeschakeld = false, bezig = false, hint, toegankelijkLabel }) {
  const stijlVariant = stijlen[variant] ?? stijlen.primair
  const tekstVariant = stijlen[`${variant}Tekst`] ?? stijlen.primairTekst
  const uit = uitgeschakeld || bezig

  return (
    <Pressable
      onPress={onPress}
      disabled={uit}
      accessibilityRole="button"
      accessibilityState={{ disabled: uit, busy: bezig }}
      accessibilityHint={hint}
      accessibilityLabel={toegankelijkLabel}
      hitSlop={4}
      style={({ pressed }) => [
        stijlen.basis,
        stijlVariant,
        uit && stijlen.uit,
        pressed && !uit && stijlen.ingedrukt,
      ]}
    >
      <Text style={[stijlen.tekst, tekstVariant]}>{label}</Text>
    </Pressable>
  )
}

const stijlen = StyleSheet.create({
  basis: {
    minHeight: maten.aanraakMinimum,
    borderRadius: maten.radius,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tekst: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  // Groen-700 i.p.v. groen: 5.0:1 met witte tekst, ook bij kleinere tekst (WCAG 1.4.3)
  primair: { backgroundColor: kleuren.groen700 },
  primairTekst: { color: kleuren.wit },
  secundair: { backgroundColor: kleuren.grijs100, borderWidth: 1.5, borderColor: kleuren.grijs200 },
  secundairTekst: { color: kleuren.grijs900 },
  gevaar: { backgroundColor: kleuren.rood },  // wit op #dc2626: 4,8:1
  gevaarTekst: { color: kleuren.wit },
  uitnodigen: { backgroundColor: kleuren.wit, borderWidth: 1.5, borderStyle: 'dashed', borderColor: kleuren.grijs500 },
  uitnodigenTekst: { color: kleuren.grijs900 },
  // Uitgeschakeld: niet alleen vervagen — opacity 0.5 houdt de tekst leesbaar genoeg
  // en accessibilityState.disabled meldt het aan de screenreader.
  uit: { opacity: 0.5 },
  ingedrukt: { opacity: 0.85 },
})
