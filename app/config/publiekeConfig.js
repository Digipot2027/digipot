/**
 * Bepaalt welke omgevingsvariabelen in de app-bundle terechtkomen.
 *
 * Alles wat app.config.js in `extra` zet, staat leesbaar in de app (via
 * expo-constants). De gedeelde .env.local in de repo-root bevat óók
 * SUPABASE_SERVICE_ROLE_KEY — die omzeilt alle RLS. Daarom:
 *   1. alleen expliciet genoemde, publieke sleutels (allowlist), en
 *   2. een harde weigering als de "anon key" in werkelijkheid een geheime sleutel is.
 *
 * CommonJS, omdat app.config.js door de Expo CLI met require() wordt geladen.
 */

/** Publieke sleutels die de app mag kennen → naam in `extra`. */
const PUBLIEKE_SLEUTELS = {
  VITE_SUPABASE_URL: 'supabaseUrl',
  VITE_SUPABASE_ANON_KEY: 'supabaseAnonKey',
  APP_SENTRY_DSN: 'sentryDsn',
  VITE_POSTHOG_KEY: 'posthogKey',
  VITE_POSTHOG_HOST: 'posthogHost',
}

/**
 * Leest de `role`-claim uit een JWT zonder handtekeningcontrole.
 * Alleen bedoeld als vangnet tegen een verkeerd ingevulde sleutel.
 */
function jwtRol(token) {
  const delen = String(token).split('.')
  if (delen.length !== 3) return null
  try {
    const json = Buffer.from(delen[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    return JSON.parse(json).role ?? null
  } catch {
    return null
  }
}

/**
 * @param {Record<string, string|undefined>} env
 * @returns {Record<string, string>} alleen publieke waarden
 * @throws {Error} als de anon key een geheime sleutel blijkt te zijn
 */
function bouwPubliekeConfig(env) {
  const anon = env.VITE_SUPABASE_ANON_KEY
  if (anon && (String(anon).startsWith('sb_secret_') || jwtRol(anon) === 'service_role')) {
    throw new Error(
      'VITE_SUPABASE_ANON_KEY bevat een geheime sleutel (service_role/secret). ' +
      'Die mag nooit in de app-bundle. Gebruik de publieke anon/publishable key.'
    )
  }

  const extra = {}
  for (const [bron, doel] of Object.entries(PUBLIEKE_SLEUTELS)) {
    if (env[bron]) extra[doel] = env[bron]
  }
  return extra
}

module.exports = { bouwPubliekeConfig, PUBLIEKE_SLEUTELS }
