import { AppState } from 'react-native'
import { createClient } from '@supabase/supabase-js'
import { omgeving } from './config/omgeving'
import { sessieOpslag } from './utils/storage'

if (!omgeving.supabaseUrl || !omgeving.supabaseAnonKey) {
  throw new Error('Supabase-configuratie ontbreekt. Controleer .env.local in de repo-root.')
}

/**
 * Supabase-client van de app — zelfde project, anonieme login en RLS als web.
 *
 * - Sessie (JWT + refresh token) in Keychain/Keystore via sessieOpslag.
 * - detectSessionInUrl uit: een app heeft geen URL met sessie.
 * - Tokens alleen verversen terwijl de app op de voorgrond staat (Supabase-advies
 *   voor React Native); bij terugkeer naar de voorgrond direct weer aan.
 * - Expo levert zelf een URL-global; react-native-url-polyfill is niet nodig.
 */
export const supabase = createClient(omgeving.supabaseUrl, omgeving.supabaseAnonKey, {
  auth: {
    storage: sessieOpslag,
    storageKey: 'digipot-auth',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
})

AppState.addEventListener('change', status => {
  if (status === 'active') supabase.auth.startAutoRefresh()
  else supabase.auth.stopAutoRefresh()
})

/**
 * Zorgt dat er een anonieme Supabase-sessie is (equivalent van web bootstrapAnonAuth).
 * Niet-fataal: bij een fout volgt de echte foutmelding bij de eerste schrijfactie.
 *
 * Exporteert een promise zodat schermen vóór een INSERT kunnen wachten tot de
 * sessie er is (voorkomt de race uit SEC-A2 waarbij RLS een INSERT weigert).
 */
async function bootstrapAnonAuth() {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) {
      const { error } = await supabase.auth.signInAnonymously()
      if (error) console.error('[supabaseClient] bootstrapAnonAuth mislukt:', error.message)
    }
  } catch (e) {
    console.error('[supabaseClient] bootstrapAnonAuth onverwachte fout:', e)
  }
}

export const sessieKlaar = bootstrapAnonAuth()
