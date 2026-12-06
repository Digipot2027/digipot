/**
 * e2e/omgeving.js — welke Supabase gebruiken de e2e-tests? (traject 13)
 *
 * E2e-tests draaien NOOIT tegen productie. Op 2026-12-06 legden drie e2e-runs
 * achter elkaar de productie-instantie (Free/Nano, 0,5 GB) plat door
 * geheugendruk. Sindsdien is er een apart testproject (Digipot-test).
 *
 * Lokaal: zet de gegevens van het testproject in `.env.e2e.local` in de root
 * (staat in .gitignore via `.env.*.local`):
 *
 *   VITE_SUPABASE_URL=https://<test-ref>.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<publishable/anon key van het testproject>
 *   SUPABASE_SERVICE_ROLE_KEY=<secret/service key van het testproject>
 *
 * Die waarden gaan vóór `.env.local` (override). In CI komen ze uit de
 * GitHub-secrets E2E_SUPABASE_* (zie .github/workflows/ci.yml).
 *
 * Wijst VITE_SUPABASE_URL toch naar productie, dan stopt de run meteen.
 */

import * as dotenv from 'dotenv'
import { existsSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** Project-ref van productie (staat ook publiek in elke API-URL). */
export const PRODUCTIE_REF = 'aqeuehfjgnpytfibncwy'

export const E2E_ENV_BESTAND = resolve(__dirname, '../../.env.e2e.local')

/**
 * Laadt `.env.e2e.local` (als die bestaat) over de bestaande omgeving heen en
 * weigert productie. Gooit een Error met uitleg als het mis is.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @param {{ laadBestand?: boolean }} [opties]
 * @returns {string} de Supabase-URL die de tests gebruiken
 */
export function laadE2eOmgeving(env = process.env, { laadBestand = true } = {}) {
  if (laadBestand && existsSync(E2E_ENV_BESTAND)) {
    dotenv.config({ path: E2E_ENV_BESTAND, override: true, processEnv: env })
  }
  const url = env.VITE_SUPABASE_URL ?? ''
  if (!url) {
    throw new Error(
      'E2e: VITE_SUPABASE_URL ontbreekt. Zet de gegevens van het testproject in .env.e2e.local (root).'
    )
  }
  if (url.includes(PRODUCTIE_REF)) {
    throw new Error(
      'E2e geweigerd: VITE_SUPABASE_URL wijst naar PRODUCTIE. E2e-tests draaien alleen tegen het ' +
      'testproject (Digipot-test). Zet de testgegevens in .env.e2e.local (root) of, in CI, de ' +
      'secrets E2E_SUPABASE_URL / E2E_SUPABASE_ANON_KEY / E2E_SUPABASE_SERVICE_ROLE_KEY.'
    )
  }
  controleerSleutels(env, url)
  return url
}

/** Project-ref uit een Supabase-URL (https://<ref>.supabase.co), anders null. */
function refUitUrl(url) {
  const m = /^https:\/\/([a-z0-9]+)\.supabase\.co/.exec(url)
  return m ? m[1] : null
}

/** Claims uit een legacy Supabase-JWT, of null als het geen JWT is. Toont nooit de sleutel. */
function jwtClaims(sleutel) {
  const delen = String(sleutel ?? '').trim().split('.')
  if (delen.length !== 3 || !delen[0].startsWith('eyJ')) return null
  try {
    return JSON.parse(Buffer.from(delen[1], 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

/**
 * Controleert of anon- en service-sleutel bij elkaar en bij de URL horen.
 * Voorkomt dat de web in de tests met service-rechten draait (RLS-tests
 * bewijzen dan niets) of dat global-setup met de anon-sleutel faalt.
 * Nieuwe sleutels (sb_publishable_/sb_secret_) worden alleen op prefix gecontroleerd.
 */
function controleerSleutels(env, url) {
  const ref = refUitUrl(url)
  const fouten = []
  const regels = [
    ['VITE_SUPABASE_ANON_KEY', 'anon', 'sb_publishable_', 'E2E_SUPABASE_ANON_KEY'],
    ['SUPABASE_SERVICE_ROLE_KEY', 'service_role', 'sb_secret_', 'E2E_SUPABASE_SERVICE_ROLE_KEY'],
  ]
  for (const [naam, rol, prefix, secret] of regels) {
    const waarde = String(env[naam] ?? '').trim()
    if (!waarde) { fouten.push(`${naam} ontbreekt (CI-secret ${secret})`); continue }
    if (waarde.startsWith('sb_')) {
      if (!waarde.startsWith(prefix)) fouten.push(`${naam} is geen ${prefix}…-sleutel (CI-secret ${secret})`)
      continue
    }
    const claims = jwtClaims(waarde)
    if (!claims) { fouten.push(`${naam} is geen geldige Supabase-sleutel (CI-secret ${secret})`); continue }
    if (claims.role !== rol) fouten.push(`${naam} heeft rol "${claims.role}", verwacht "${rol}" (CI-secret ${secret})`)
    if (ref && claims.ref && claims.ref !== ref) fouten.push(`${naam} hoort bij project ${claims.ref}, URL bij ${ref} (CI-secret ${secret})`)
  }
  if (fouten.length) throw new Error('E2e: sleutels kloppen niet:\n- ' + fouten.join('\n- '))
}
