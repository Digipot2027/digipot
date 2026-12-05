import { describe, it, expect } from 'vitest'
import { bouwAppleAppSiteAssociation, bouwAssetLinks } from '../src/wellKnown'
import { PRIVACY_URL, SUPPORT_URL } from '../src/deelUrl'

const VA = Array.from({ length: 32 }, (_, i) => (i + 10).toString(16).toUpperCase().padStart(2, '0')).join(':')

describe('bouwAppleAppSiteAssociation', () => {
  it('koppelt alleen /potje/* aan de app', () => {
    const r = bouwAppleAppSiteAssociation('ABCDE12345', 'nl.digipotapp.app')
    expect(r.applinks.details[0].appIDs).toEqual(['ABCDE12345.nl.digipotapp.app'])
    expect(r.applinks.details[0].components).toEqual([{ '/': '/potje/*', comment: 'Potje openen in de app' }])
  })
  it.each([[''], ['abcde12345'], ['ABCDE1234'], [undefined], ['ABCDE12345"']])('weigert Team ID %s', id => {
    expect(() => bouwAppleAppSiteAssociation(id, 'nl.digipotapp.app')).toThrow(/Team ID/)
  })
  it('weigert een ongeldige bundle ID', () => {
    expect(() => bouwAppleAppSiteAssociation('ABCDE12345', 'Digipot')).toThrow(/bundle/)
  })
})

describe('bouwAssetLinks', () => {
  it('bouwt assetlinks met genormaliseerde vingerafdrukken', () => {
    const r = bouwAssetLinks('nl.digipotapp.app', [` ${VA.toLowerCase()} `])
    expect(r[0].target).toEqual({ namespace: 'android_app', package_name: 'nl.digipotapp.app', sha256_cert_fingerprints: [VA] })
    expect(r[0].relation).toEqual(['delegate_permission/common.handle_all_urls'])
  })
  it.each([[[]], [['AA:BB']], [undefined], [['zz:' + VA.slice(3)]]])('weigert vingerafdrukken %o', v => {
    expect(() => bouwAssetLinks('nl.digipotapp.app', v)).toThrow(/vingerafdruk/)
  })
})

describe('publieke pagina-URL\'s', () => {
  it('staan op het productiedomein', () => {
    expect(PRIVACY_URL).toBe('https://digipotapp.nl/privacy')
    expect(SUPPORT_URL).toBe('https://digipotapp.nl/support')
  })
})
