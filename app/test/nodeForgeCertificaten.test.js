import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

// node-forge komt mee met @expo/cli (iOS-code-signing) en staat alleen in de
// lockfile vast. Deze test bewaakt de herstelde versie (SCHULD H6, TO 9.43) en
// dat Expo's certificaatcode ermee blijft werken.
const require = createRequire(import.meta.url)

describe('node-forge onder de Expo-tooling', () => {
  it('NF-01: gebruikt een node-forge zonder de meldingen tot en met 1.4.6', () => {
    const vanExpoCertificaten = createRequire(require.resolve('@expo/code-signing-certificates'))
    const [major, minor, patch] = vanExpoCertificaten('node-forge/package.json').version.split('.').map(Number)
    expect(major * 1e6 + minor * 1e3 + patch).toBeGreaterThan(1_004_006)
  })

  it('NF-02: maakt een certificaat, leest het terug en ondertekent ermee', () => {
    const certificaten = require('@expo/code-signing-certificates')
    const keyPair = certificaten.generateKeyPair()
    const nu = Date.now()
    const certificaat = certificaten.generateSelfSignedCodeSigningCertificate({
      keyPair,
      validityNotBefore: new Date(nu - 60_000),
      validityNotAfter: new Date(nu + 86_400_000),
      commonName: 'Digipot test',
    })
    const pem = certificaten.convertCertificateToCertificatePEM(certificaat)
    const teruggelezen = certificaten.convertCertificatePEMToCertificate(pem)

    expect(() => certificaten.validateSelfSignedCertificate(teruggelezen, keyPair)).not.toThrow()
    expect(
      certificaten.signBufferRSASHA256AndVerify(keyPair.privateKey, teruggelezen, Buffer.from('digipot')),
    ).toMatch(/^[A-Za-z0-9+/]+=*$/)
  }, 30_000)
})
