/**
 * Inhoud van de .well-known-bestanden voor universal links (iOS) en
 * App Links (Android). Gebouwd in CI uit secrets (Team ID, certificaat-
 * vingerafdrukken) door scripts/genereer-well-known.js.
 *
 * Traject 10 (2026-12-05).
 *
 * @module wellKnown
 */

const TEAM_ID = /^[A-Z0-9]{10}$/
const SHA256 = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/
const BUNDEL = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/

/**
 * apple-app-site-association: alleen /potje/* opent de app.
 * @param {string} teamId   - Apple Team ID (10 tekens)
 * @param {string} bundleId - bijv. nl.digipotapp.app
 */
export function bouwAppleAppSiteAssociation(teamId, bundleId) {
  if (!TEAM_ID.test(teamId ?? '')) throw new Error('Ongeldig Apple Team ID (verwacht 10 hoofdletters/cijfers)')
  if (!BUNDEL.test(bundleId ?? '')) throw new Error('Ongeldige bundle ID')
  return {
    applinks: {
      details: [{ appIDs: [`${teamId}.${bundleId}`], components: [{ '/': '/potje/*', comment: 'Potje openen in de app' }] }],
    },
  }
}

/**
 * assetlinks.json voor Android App Links.
 * @param {string} packageName
 * @param {string[]} vingerafdrukken - SHA-256 van het signeercertificaat (Play App Signing + upload)
 */
export function bouwAssetLinks(packageName, vingerafdrukken) {
  if (!BUNDEL.test(packageName ?? '')) throw new Error('Ongeldige package-naam')
  const lijst = (vingerafdrukken ?? []).map(v => String(v).trim().toUpperCase()).filter(Boolean)
  if (lijst.length === 0 || !lijst.every(v => SHA256.test(v))) {
    throw new Error('Ongeldige SHA-256-vingerafdruk (verwacht 32 hex-bytes gescheiden door dubbele punten)')
  }
  return [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: packageName, sha256_cert_fingerprints: lijst },
  }]
}
