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
  return url
}
