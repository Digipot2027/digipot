import { useEffect } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'

/**
 * Laat VoiceOver een tekst voorlezen zodra die verschijnt of verandert.
 *
 * accessibilityLiveRegion werkt alleen op Android (TalkBack). Op iOS moet een
 * statusmelding expliciet aangekondigd worden — anders hoort een VoiceOver-
 * gebruiker foutmeldingen en bevestigingen niet (WCAG 4.1.3).
 *
 * @param {string|null|undefined} tekst
 */
export function useAankondiging(tekst) {
  useEffect(() => {
    if (tekst && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(tekst)
  }, [tekst])
}
