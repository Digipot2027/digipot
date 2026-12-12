import { describe, it, expect, vi, beforeEach } from 'vitest'

const Linking = { openURL: vi.fn() }
vi.mock('react-native', () => ({ Linking }))
const { openWebpagina, leesbaarAdres } = await import('../src/utils/openWebpagina')
const { PRIVACY_URL, SUPPORT_URL } = await import('@digipot/shared/deelUrl')

// Nieuwe mock per test (zelfde reden als openTikkie.test.js)
beforeEach(() => { Linking.openURL = vi.fn() })

describe('openWebpagina', () => {
  it('opent de pagina in de browser', async () => {
    Linking.openURL.mockResolvedValue(true)
    expect(await openWebpagina(PRIVACY_URL)).toBe('geopend')
    expect(Linking.openURL).toHaveBeenCalledWith(PRIVACY_URL)
    expect(Linking.openURL).toHaveBeenCalledTimes(1)
  })

  it('regressie Sentry build 1.0.0 (2): weigering van iOS wordt afgevangen, geen rejection', async () => {
    Linking.openURL.mockRejectedValue(new Error(`Unable to open URL: ${SUPPORT_URL}`))
    await expect(openWebpagina(SUPPORT_URL)).resolves.toBe('mislukt')
  })

  it('vangt ook een synchrone throw af', async () => {
    Linking.openURL.mockImplementation(() => { throw new Error('x') })
    await expect(openWebpagina(PRIVACY_URL)).resolves.toBe('mislukt')
  })

  it.each([
    ['http (geen TLS)', 'http://digipotapp.nl/privacy'],
    ['javascript-schema', 'javascript:alert(1)'],
    ['ander app-schema', 'tikkie://'],
    ['leeg', ''],
    ['geen string', undefined],
  ])('opent niets bij een ongeldig adres: %s', async (_, url) => {
    expect(await openWebpagina(url)).toBe('ongeldig')
    expect(Linking.openURL).not.toHaveBeenCalled()
  })
})

describe('leesbaarAdres', () => {
  it('haalt https:// en een slash aan het eind weg', () => {
    expect(leesbaarAdres(PRIVACY_URL)).toBe('digipotapp.nl/privacy')
    expect(leesbaarAdres('https://digipotapp.nl/')).toBe('digipotapp.nl')
  })
  it('geeft een lege tekst bij geen invoer', () => {
    expect(leesbaarAdres(undefined)).toBe('')
  })
})

describe('geen onafgevangen Linking-aanroepen in schermen en componenten', () => {
  it('schermen, componenten en routes roepen Linking.openURL/openSettings nooit rechtstreeks aan', async () => {
    const { readdirSync, readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const mappen = ['../src/schermen', '../src/componenten', '../src/app'].map(m => new URL(m, import.meta.url).pathname)
    const lees = (map) => readdirSync(map, { withFileTypes: true }).flatMap(e =>
      e.isDirectory() ? lees(join(map, e.name)) : /\.jsx?$/.test(e.name) ? [join(map, e.name)] : [])
    const overtreders = mappen.flatMap(lees).filter(f => /Linking\.(openURL|openSettings)\s*\(/.test(readFileSync(f, 'utf8')))
    expect(overtreders).toEqual([])
  })
})
