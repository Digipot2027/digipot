/**
 * Props voor een zichtbaar veldlabel boven een TextInput (traject 15).
 *
 * Het invoerveld zelf draagt al de toegankelijke naam (`accessibilityLabel`).
 * Bleef het label ook een eigen element, dan las VoiceOver/TalkBack de naam
 * twee keer voor ("Jouw naam" … "Jouw naam, tekstveld") en landde een tik op
 * de naam op het label in plaats van op het veld (gevonden met Maestro: de
 * invoer kwam nergens terecht). Het label blijft zichtbaar en blijft via
 * `nativeID` + `accessibilityLabelledBy` aan het veld gekoppeld (Android).
 *
 * Gebruik: <Text nativeID="label-x" {...ZICHTBAAR_LABEL}>Naam</Text>
 */
export const ZICHTBAAR_LABEL = Object.freeze({
  accessibilityElementsHidden: true,           // iOS: niet als los element
  importantForAccessibility: 'no-hide-descendants', // Android: idem
})
