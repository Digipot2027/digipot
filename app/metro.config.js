/**
 * Metro-configuratie: Expo-standaard (inclusief automatische monorepo-instellingen)
 * met de Sentry-uitbreiding, zodat stack traces in productie te herleiden zijn
 * naar de broncode (debug-ID's in de bundle en sourcemaps).
 */
const { getSentryExpoConfig } = require('@sentry/react-native/metro')

module.exports = getSentryExpoConfig(__dirname)
