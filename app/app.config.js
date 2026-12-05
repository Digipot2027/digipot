/**
 * Expo-configuratie voor de Digipot-app.
 *
 * Omgevingsvariabelen komen uit de gedeelde .env.local in de repo-root (zelfde
 * bestand als web/). Alleen publieke waarden gaan mee — zie config/publiekeConfig.js.
 */
const path = require('path')
const { bouwPubliekeConfig } = require('./config/publiekeConfig')

// Bestaande procesvariabelen (bijv. in CI of EAS) winnen van .env.local.
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env.local') })

/** Permanent zodra de app in App Store Connect / Google Play is geregistreerd. */
const BUNDLE_ID = 'nl.digipotapp.app'

module.exports = ({ config }) => ({
  ...config,
  name: 'Digipot',
  slug: 'digipot',
  scheme: 'digipot',
  version: '0.1.0',
  platforms: ['ios', 'android'],
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: false,
  },
  android: {
    package: BUNDLE_ID,
  },
  plugins: ['expo-router'],
  extra: {
    ...config.extra,
    ...bouwPubliekeConfig(process.env),
  },
})
