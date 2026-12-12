/**
 * Vangnet voor de e2e-build van de app (Maestro, traject 15).
 *
 * Een e2e-build (DIGIPOT_E2E=1) praat met het Supabase-project Digipot-test en
 * nooit met productie (securityreview M1, TO §18 *Testdatabase*). Dezelfde
 * allowlist als web/e2e/testomgeving.js; die twee constanten worden in
 * app/test/e2eOmgeving.test.js gelijk gehouden.
 *
 * Werking in app.config.js:
 *   - e2e-build: laadt `.env.e2e.local` (niet `.env.local` = productie), dus een
 *     ontbrekende variabele kan nooit stil met een productiewaarde worden gevuld;
 *   - controleert de URL (alleen TEST_HOST) en stopt anders de build;
 *   - haalt Sentry en PostHog uit de bundle: testfouten horen niet tussen de
 *     echte meldingen en testgebruik niet in de analytics.
 *
 * CommonJS, omdat app.config.js door de Expo CLI met require() wordt geladen.
 */

/** Project-ref van de productiedatabase (project "Digipot"). */
const PRODUCTIE_REF = 'aqeuehfjgnpytfibncwy'

/** De enige host waartegen een e2e-build mag praten (project "Digipot-test"). */
const TEST_HOST = 'xmeekhevvgagbcxdkvuy.supabase.co'

/** Bestand met de testomgeving, relatief aan de repo-root. */
const TESTOMGEVING_BESTAND = '.env.e2e.local'

/** Sleutels in `extra` die in een e2e-build niet mee mogen. */
const TELEMETRIE_SLEUTELS = ['sentryDsn', 'posthogKey', 'posthogHost']

/** @param {Record<string, string|undefined>} env */
function isE2eBuild(env) {
  return env.DIGIPOT_E2E === '1'
}

/**
 * Gooit een fout als de e2e-build niet naar Digipot-test wijst. Pure functie.
 *
 * @param {Record<string, string|undefined>} env
 * @returns {{ host: string }}
 */
function controleerE2eBuild(env) {
  const ontbrekend = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']
    .filter((naam) => !env[naam] || !String(env[naam]).trim())
  if (ontbrekend.length) {
    throw new Error(
      `E2e-build van de app: ${ontbrekend.join(', ')} ontbreekt. ` +
      `Lokaal: vul ${TESTOMGEVING_BESTAND} in de repo-root. ` +
      'CI: zet de GitHub-secrets E2E_SUPABASE_URL en E2E_SUPABASE_ANON_KEY.'
    )
  }

  let host
  try {
    host = new URL(env.VITE_SUPABASE_URL).hostname.toLowerCase()
  } catch {
    throw new Error('E2e-build van de app: VITE_SUPABASE_URL is geen geldige URL.')
  }

  if (host.includes(PRODUCTIE_REF)) {
    throw new Error(
      'Een e2e-build van de app mag niet naar de productiedatabase wijzen (securityreview M1). ' +
      'Gebruik het project Digipot-test.'
    )
  }
  if (host !== TEST_HOST) {
    throw new Error(
      `Een e2e-build van de app praat alleen met ${TEST_HOST} (securityreview M1). ` +
      `VITE_SUPABASE_URL wijst naar ${host}.`
    )
  }
  return { host }
}

/**
 * Haalt Sentry en PostHog uit de publieke config van een e2e-build.
 * @param {Record<string, string>} extra
 * @returns {Record<string, string>}
 */
function zonderTelemetrie(extra) {
  const kopie = { ...extra }
  for (const sleutel of TELEMETRIE_SLEUTELS) delete kopie[sleutel]
  return kopie
}

module.exports = {
  PRODUCTIE_REF,
  TEST_HOST,
  TESTOMGEVING_BESTAND,
  TELEMETRIE_SLEUTELS,
  isE2eBuild,
  controleerE2eBuild,
  zonderTelemetrie,
}
