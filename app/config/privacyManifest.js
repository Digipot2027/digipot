/**
 * iOS Privacy Manifest (PrivacyInfo.xcprivacy) voor Digipot.
 *
 * Via app.config.js → ios.privacyManifests; Expo schrijft er bij de build het
 * PrivacyInfo.xcprivacy-bestand van. Moet overeenkomen met de privacylabels in
 * App Store Connect en met de privacyverklaring (docs/STORE.md, web/public/privacy.html).
 *
 * Gegevens die de app verwerkt:
 *   - Naam              — de (bij)naam die je kiest als deelnemer; zichtbaar voor de groep
 *   - Gebruikers-ID     — anonieme Supabase-ID van deze installatie (geen account)
 *   - Overige financiële info — bedragen die je als storting/betaling invoert
 *   - Crashgegevens / prestatiegegevens — Sentry, zonder namen of bedragen
 *   - Productinteractie — PostHog-gebeurtenissen, zonder namen, bedragen of vast ID
 *
 * Geen tracking (geen advertenties, geen koppeling met data van derden).
 * CommonJS: wordt geladen door app.config.js (Expo CLI, Node).
 */

const FUNCTIONALITEIT = 'NSPrivacyCollectedDataTypePurposeAppFunctionality'
const ANALYSE = 'NSPrivacyCollectedDataTypePurposeAnalytics'

const gegeven = (type, gekoppeld, doelen) => ({
  NSPrivacyCollectedDataType: type,
  NSPrivacyCollectedDataTypeLinked: gekoppeld,
  NSPrivacyCollectedDataTypeTracking: false,
  NSPrivacyCollectedDataTypePurposes: doelen,
})

module.exports = {
  NSPrivacyTracking: false,
  NSPrivacyTrackingDomains: [],
  // "Required reason" API's die React Native / Expo zelf gebruiken (Apple-eis sinds mei 2024)
  NSPrivacyAccessedAPITypes: [
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
    { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1'] },
  ],
  NSPrivacyCollectedDataTypes: [
    // Gekoppeld = verbonden aan de anonieme gebruikers-ID van deze installatie
    gegeven('NSPrivacyCollectedDataTypeName', true, [FUNCTIONALITEIT]),
    gegeven('NSPrivacyCollectedDataTypeUserID', true, [FUNCTIONALITEIT]),
    gegeven('NSPrivacyCollectedDataTypeOtherFinancialInfo', true, [FUNCTIONALITEIT]),
    // Niet gekoppeld: Sentry zonder PII, PostHog zonder vast ID (persistence: memory)
    gegeven('NSPrivacyCollectedDataTypeCrashData', false, [FUNCTIONALITEIT]),
    gegeven('NSPrivacyCollectedDataTypePerformanceData', false, [FUNCTIONALITEIT]),
    gegeven('NSPrivacyCollectedDataTypeProductInteraction', false, [ANALYSE]),
  ],
}
