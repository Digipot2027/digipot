import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

// ws (Metro, React Native-devtools, Expo CLI) en js-yaml (ESLint, Expo CLI)
// komen alleen indirect mee en staan alleen in de lockfile vast. Deze test
// bewaakt de herstelde versies (SCHULD H7, TO 9.44) en dat beide blijven werken.
const require = createRequire(import.meta.url)
const { packages } = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'))

const versiesVan = (pakket) =>
  Object.entries(packages)
    .filter(([pad]) => pad.endsWith(`node_modules/${pakket}`))
    .map(([, { version }]) => version)

const getal = (versie) => {
  const [major, minor, patch] = versie.split('.').map(Number)
  return major * 1e6 + minor * 1e3 + patch
}

function echoViaWebSocket(WebSocket) {
  return new Promise((resolve, reject) => {
    const server = new WebSocket.Server({ host: '127.0.0.1', port: 0 })
    server.on('error', reject)
    server.on('connection', (verbinding) => verbinding.on('message', (bericht) => verbinding.send(String(bericht))))
    server.on('listening', () => {
      const client = new WebSocket(`ws://127.0.0.1:${server.address().port}`)
      client.on('error', reject)
      client.on('open', () => client.send('digipot €'))
      client.on('message', (bericht) => {
        client.terminate()
        server.close(() => resolve(String(bericht)))
      })
    })
  })
}

describe('ws en js-yaml onder de tooling', () => {
  it('WS-01: elke ws in de lockfile is een herstelde versie (>= 7.5.16 of >= 8.23.4)', () => {
    const versies = versiesVan('ws')
    expect(versies.length).toBeGreaterThan(0)
    const kwetsbaar = versies.filter((v) => getal(v) < (v.startsWith('7.') ? 7_005_016 : 8_023_004))
    expect(kwetsbaar).toEqual([])
  })

  it.each(['metro', '@expo/cli'])('WS-02: ws onder %s zet een verbinding op en stuurt een bericht heen en weer', async (pakket) => {
    const WebSocket = createRequire(require.resolve(`${pakket}/package.json`))('ws')
    await expect(echoViaWebSocket(WebSocket)).resolves.toBe('digipot €')
  })

  it('YA-01: elke js-yaml in de lockfile is een herstelde versie (>= 4.3.3)', () => {
    const versies = versiesVan('js-yaml')
    expect(versies.length).toBeGreaterThan(0)
    expect(versies.filter((v) => getal(v) < 4_003_003)).toEqual([])
  })

  it('YA-02: schrijft en leest YAML zonder verlies', () => {
    const yaml = require('js-yaml')
    const inhoud = { naam: 'Digipot €', aantal: 3, aan: true, lijst: ['é', null] }
    expect(yaml.load(yaml.dump(inhoud))).toEqual(inhoud)
  })
})
