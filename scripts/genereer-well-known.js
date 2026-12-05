#!/usr/bin/env node
/**
 * scripts/genereer-well-known.js
 *
 * Schrijft web/dist/.well-known/apple-app-site-association en assetlinks.json
 * voor universal links (iOS) en App Links (Android). Draait in CI na `npm run build`.
 *
 * Invoer (GitHub-secrets → env):
 *   APPLE_TEAM_ID                 — 10 tekens, uit het Apple Developer-account
 *   ANDROID_SHA256_FINGERPRINTS   — één of meer SHA-256-vingerafdrukken, komma-gescheiden
 *                                   (Play Console → App-integriteit → App-ondertekening)
 * Ontbreekt een waarde, dan wordt dat bestand overgeslagen (geen fout): zo kan
 * de webversie gewoon deployen voordat de stores ingericht zijn.
 */
import { mkdirSync, writeFileSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { bouwAppleAppSiteAssociation, bouwAssetLinks } from '@digipot/shared/wellKnown'

const BUNDLE_ID = 'nl.digipotapp.app'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DOEL = path.join(ROOT, 'web', 'dist', '.well-known')

const teamId = process.env.APPLE_TEAM_ID?.trim()
const vingerafdrukken = (process.env.ANDROID_SHA256_FINGERPRINTS ?? '').split(',').map(s => s.trim()).filter(Boolean)

mkdirSync(DOEL, { recursive: true })

if (teamId) {
  writeFileSync(path.join(DOEL, 'apple-app-site-association'), JSON.stringify(bouwAppleAppSiteAssociation(teamId, BUNDLE_ID)))
  console.log('✅ apple-app-site-association geschreven')
} else {
  console.log('ℹ️  APPLE_TEAM_ID ontbreekt — apple-app-site-association overgeslagen')
}

if (vingerafdrukken.length) {
  writeFileSync(path.join(DOEL, 'assetlinks.json'), JSON.stringify(bouwAssetLinks(BUNDLE_ID, vingerafdrukken)))
  console.log('✅ assetlinks.json geschreven')
} else {
  console.log('ℹ️  ANDROID_SHA256_FINGERPRINTS ontbreekt — assetlinks.json overgeslagen')
}
