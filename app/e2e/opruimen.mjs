/**
 * app/e2e/opruimen.mjs — Ruimt testpotjes van de Maestro-run op (traject 15).
 *
 * Verwijdert alleen potjes met prefix `[APP-E2E]` uit Digipot-test (deelnemers
 * en transacties gaan mee via ON DELETE CASCADE). Gebruikt de service-sleutel,
 * want anon heeft geen DELETE-recht (traject 12). Het M1-vangnet uit de web-e2e
 * (`controleerTestomgeving`, allowlist op host) loopt vóór elke verwijdering.
 *
 * Gebruik: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY en SUPABASE_SERVICE_ROLE_KEY
 * van Digipot-test in de omgeving (CI) of in `.env.e2e.local` (lokaal).
 */
import { createClient } from '@supabase/supabase-js'
import { laadTestomgeving } from '../../web/e2e/testomgeving.js'

export const APP_E2E_PREFIX = '[APP-E2E]'

laadTestomgeving()

const service = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const { data, error } = await service
  .from('potjes')
  .delete()
  .like('naam', `${APP_E2E_PREFIX}%`) // [ en ] zijn geen jokers in LIKE
  .select('id')

if (error) {
  console.error('[app-e2e opruimen] mislukt:', error.message)
  process.exit(1)
}
console.log(`[app-e2e opruimen] ${data.length} testpotje(s) verwijderd.`)
