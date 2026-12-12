/**
 * Expo-configuratie voor de Digipot-app.
 *
 * Omgevingsvariabelen komen uit de gedeelde .env.local in de repo-root (zelfde
 * bestand als web/) of, bij een EAS-build, uit de EAS-omgevingsvariabelen.
 * Alleen publieke waarden gaan mee — zie config/publiekeConfig.js.
 *
 * Store-gereed sinds traject 10: icoon, splash, privacy manifest, universal
 * links / App Links, Sentry-plugin (sourcemaps), geen Face ID-toestemming.
 */
const path = require('path')
const { bouwPubliekeConfig } = require('./config/publiekeConfig')
const privacyManifest = require('./config/privacyManifest')
const { isE2eBuild, controleerE2eBuild, zonderTelemetrie, TESTOMGEVING_BESTAND } = require('./config/e2eOmgeving')

/**
 * E2e-build (DIGIPOT_E2E=1, Maestro, traject 15): alleen Digipot-test, zonder
 * Sentry en PostHog. `.env.local` (productie) wordt dan bewust niet geladen.
 */
const E2E = isE2eBuild(process.env)

// Bestaande procesvariabelen (bijv. in CI of EAS) winnen van het bestand.
require('dotenv').config({ path: path.resolve(__dirname, '..', E2E ? TESTOMGEVING_BESTAND : '.env.local') })
if (E2E) controleerE2eBuild(process.env)
const publiekeConfig = E2E ? zonderTelemetrie(bouwPubliekeConfig(process.env)) : bouwPubliekeConfig(process.env)

/** Permanent zodra de app in App Store Connect / Google Play is geregistreerd. */
const BUNDLE_ID = 'nl.digipotapp.app'
/** Domein voor universal links / App Links (zelfde als @digipot/shared/deelUrl). */
const DOMEIN = 'digipotapp.nl'
/** Randkleur van het icoon: achtergrond voor Android-icoon en splash. */
const MERK_ACHTERGROND = '#03299b'
/**
 * EAS-project @beekelaar/digipot (aangemaakt met `eas init` op 2026-12-09). Vast in de
 * config omdat EAS een dynamische config niet zelf kan bijwerken; geen geheim.
 */
const EAS_PROJECT_ID = '5c71b738-8db5-4def-816c-bea8f630dacf'

module.exports = ({ config }) => ({
  ...config,
  name: 'Digipot',
  slug: 'digipot',
  owner: 'beekelaar',
  scheme: 'digipot',
  version: '1.0.0',
  platforms: ['ios', 'android'],
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: false,
    associatedDomains: [`applinks:${DOMEIN}`],
    infoPlist: {
      // Alleen standaard-HTTPS: vrijgesteld van exportregels → geen vraag bij elke upload
      ITSAppUsesNonExemptEncryption: false,
      CFBundleDevelopmentRegion: 'nl',
    },
    privacyManifests: privacyManifest,
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: MERK_ACHTERGROND,
    },
    // Standaard-permissies van de Expo-sjabloon die Digipot niet gebruikt (minder vragen bij review / Data safety)
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host: DOMEIN, pathPrefix: '/potje/' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  plugins: [
    'expo-router',
    // Geen biometrie: voorkomt een overbodige Face ID-tekst in de app (Apple-review)
    ['expo-secure-store', { faceIDPermission: false }],
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 240, backgroundColor: MERK_ACHTERGROND }],
    // Uploadt sourcemaps bij een EAS-build (SENTRY_AUTH_TOKEN als EAS-secret)
    ['@sentry/react-native/expo', { organization: 'beekelaar', project: 'digipot-app', url: 'https://de.sentry.io/' }],
  ],
  extra: {
    ...config.extra,
    ...publiekeConfig,
    eas: { projectId: EAS_PROJECT_ID },
  },
})
