import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

// `overrides` in de root-package.json tilt plist onder simple-plist van 3.x naar
// 5.x (GHSA-rwwr-mcmf-whxp, TO 9.42). Expo leest en schrijft hiermee bij
// `expo prebuild` het Xcode-project. simple-plist is CommonJS en plist 5 is een
// ES-module: deze test valt om als die combinatie niet laadt of als plist in de
// lockfile ontbreekt (`npm audit` is dan juist groen).
const require = createRequire(import.meta.url)

describe('simple-plist met de plist-override', () => {
  const inhoud = { _XCCurrentVersionName: 'Digipot.xcdatamodel', aantal: 3, aan: true, lijst: ['é', '€'] }

  it('PL-01: gebruikt een plist zonder GHSA-rwwr-mcmf-whxp (>= 5.0.1)', () => {
    const vanSimplePlist = createRequire(require.resolve('simple-plist'))
    const pad = vanSimplePlist.resolve('plist').replace(/dist[\\/].*$/, 'package.json')
    const [major, minor, patch] = require(pad).version.split('.').map(Number)
    expect(major * 1e6 + minor * 1e3 + patch).toBeGreaterThanOrEqual(5_000_001)
  })

  it('PL-02: schrijft en leest een XML-plist zonder verlies', () => {
    const simplePlist = require('simple-plist')
    const xml = simplePlist.stringify(inhoud)
    expect(xml).toContain('<!DOCTYPE plist')
    expect(simplePlist.parse(xml)).toEqual(inhoud)
  })
})
