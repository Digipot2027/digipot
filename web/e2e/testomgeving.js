/**
 * e2e/testomgeving.js — Bepaalt tegen welke Supabase-omgeving de e2e-tests draaien
 *
 * Securityreview 2026-12-09, bevinding M1: e2e-tests draaiden tegen productie.
 * Ze maken testaccounts en testpotjes aan, en twee gelijktijdige runs maakten de
 * live app traag. Sinds traject 13b draaien ze tegen het aparte Supabase-project
 * Digipot-test.
 *
 * Werking:
 *   - Lokaal: de waarden komen uit `.env.e2e.local` in de repo-root (valt onder
 *     .gitignore via `.env.*.local`). `.env.local` (productie) wordt hier bewust
 *     NIET geladen.
 *   - CI: de waarden komen uit de GitHub-secrets `E2E_SUPABASE_*` (ci.yml). Al
 *     gezette omgevingsvariabelen winnen altijd van het bestand.
 *   - Vangnet (allowlist, traject 14): alleen de host van Digipot-test
 *     (TEST_HOST) is toegestaan. Elke andere URL — productie, een eigen domein
 *     dat naar productie wijst, een tikfout — stopt de run direct, vóórdat er
 *     iets wordt aangemaakt.
 *
 * playwright.config.js roept laadTestomgeving() aan. Playwright laadt die config
 * in het hoofdproces én in elke worker, en start de Vite-server met dezelfde
 * process.env. Vite laat bestaande omgevingsvariabelen voorgaan op .env.local,
 * dus ook de browser praat met de testdatabase.
 */

import * as dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** Project-ref van de Supabase-productiedatabase (project "Digipot"). */
export const PRODUCTIE_REF = 'aqeuehfjgnpytfibncwy'

/** Project-ref van de testdatabase (project "Digipot-test"). */
export const TEST_REF = 'xmeekhevvgagbcxdkvuy'

/** De enige host waartegen e2e-tests mogen draaien. */
export const TEST_HOST = `${TEST_REF}.supabase.co`

/** Bestand met de testomgeving, relatief aan de repo-root. */
export const TESTOMGEVING_BESTAND = '.env.e2e.local'

/**
 * Controleert of de omgeving geschikt is voor e2e-tests. Pure functie.
 *
 * @param {Record<string, string|undefined>} env  Meestal process.env
 * @returns {{ url: string, ref: string }}         De gecontroleerde URL en project-ref
 * @throws {Error} als een variabele ontbreekt, de URL ongeldig is, of niet naar Digipot-test wijst
 */
export function controleerTestomgeving(env) {
  const ontbrekend = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']
    .filter((naam) => !env[naam] || !String(env[naam]).trim())
  if (ontbrekend.length) {
    throw new Error(
      `E2e-testomgeving onvolledig: ${ontbrekend.join(', ')} ontbreekt. ` +
      `Lokaal: vul ${TESTOMGEVING_BESTAND} in de repo-root (gegevens van Supabase-project Digipot-test). ` +
      'CI: zet de GitHub-secrets E2E_SUPABASE_URL, E2E_SUPABASE_ANON_KEY en E2E_SUPABASE_SERVICE_ROLE_KEY.'
    )
  }

  let host
  try {
    host = new URL(env.VITE_SUPABASE_URL).hostname.toLowerCase()
  } catch {
    throw new Error('E2e-testomgeving: VITE_SUPABASE_URL is geen geldige URL.')
  }

  if (host.includes(PRODUCTIE_REF)) {
    throw new Error(
      'E2e-tests mogen niet tegen de productiedatabase draaien (securityreview M1). ' +
      `VITE_SUPABASE_URL wijst naar ${PRODUCTIE_REF}. Gebruik het project Digipot-test.`
    )
  }

  if (host !== TEST_HOST) {
    throw new Error(
      `E2e-tests draaien alleen tegen de testdatabase ${TEST_HOST} (securityreview M1). ` +
      `VITE_SUPABASE_URL wijst naar ${host}.`
    )
  }

  return { url: env.VITE_SUPABASE_URL, ref: TEST_REF }
}

/**
 * Laadt `.env.e2e.local` (zonder bestaande variabelen te overschrijven) en
 * controleert het resultaat. Gooit een fout als de omgeving niet deugt.
 */
export function laadTestomgeving() {
  dotenv.config({ path: resolve(__dirname, '../..', TESTOMGEVING_BESTAND) })
  return controleerTestomgeving(process.env)
}
