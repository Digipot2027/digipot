/**
 * PostHog-opties voor de app — zelfde privacy-uitgangspunten als web
 * (web/src/utils/posthogConfig.js), vertaald naar posthog-react-native:
 *
 *   - EU-hosting (host uit VITE_POSTHOG_HOST)
 *   - geen persoonsprofielen, geen autocapture, geen sessie-opnames
 *   - geen remote feature flags / surveys (web: advanced_disable_flags)
 *   - geen GeoIP-verrijking (web: $ip null)
 *   - persistence 'memory': geen blijvend PostHog-ID op het toestel; elke
 *     app-start is een nieuwe anonieme gebruiker. Daardoor zijn ook geen
 *     expo-file-system/expo-device nodig (minder data, minder dependencies).
 *   - geen error tracking via PostHog (dat doet Sentry)
 *
 * @param {string|undefined} host
 * @returns {object}
 */
export function bouwPosthogOpties(host) {
  return {
    host,
    personProfiles: 'never',
    persistence: 'memory',
    captureAppLifecycleEvents: false,
    enableSessionReplay: false,
    preloadFeatureFlags: false,
    disableRemoteFeatureFlags: true,
    sendFeatureFlagEvent: false,
    disableSurveys: true,
    disableGeoip: true,
    errorTracking: { autocapture: false },
  }
}
