import Constants from 'expo-constants'

/**
 * Publieke configuratie, gevuld door app.config.js → extra
 * (zie config/publiekeConfig.js voor de allowlist).
 */
const extra = Constants.expoConfig?.extra ?? {}

export const omgeving = Object.freeze({
  supabaseUrl: extra.supabaseUrl,
  supabaseAnonKey: extra.supabaseAnonKey,
  sentryDsn: extra.sentryDsn,
  posthogKey: extra.posthogKey,
  posthogHost: extra.posthogHost,
})
