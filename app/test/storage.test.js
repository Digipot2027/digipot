import { describe, it, expect, vi, beforeEach } from 'vitest'

const kluis = new Map()
vi.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  getItem: vi.fn(k => (kluis.has(k) ? kluis.get(k) : null)),
  setItem: vi.fn((k, v) => { kluis.set(k, v) }),
  getItemAsync: vi.fn(async k => (kluis.has(k) ? kluis.get(k) : null)),
  setItemAsync: vi.fn(async (k, v) => { kluis.set(k, v) }),
  deleteItemAsync: vi.fn(async k => { kluis.delete(k) }),
}))

const SecureStore = await import('expo-secure-store')
const { getItem, setItem, removeItem, sessieOpslag, DEEL_GROOTTE, MAX_DELEN, OPSLAG_OPTIES } =
  await import('../src/utils/storage')

beforeEach(() => {
  kluis.clear()
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('storage — synchrone API (zelfde interface als web)', () => {
  it('schrijft en leest een waarde', () => {
    setItem('digipot_device_id', 'abc')
    expect(getItem('digipot_device_id')).toBe('abc')
  })

  it('gebruikt Keychain-toegang "alleen dit apparaat, na eerste ontgrendeling"', () => {
    setItem('k', 'v')
    expect(SecureStore.setItem).toHaveBeenCalledWith('k', 'v', OPSLAG_OPTIES)
    expect(OPSLAG_OPTIES.keychainAccessible).toBe('AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY')
  })

  it('geeft null bij een onbekende sleutel', () => {
    expect(getItem('bestaat_niet')).toBeNull()
  })

  it('geeft null en logt als SecureStore gooit', () => {
    SecureStore.getItem.mockImplementationOnce(() => { throw new Error('keychain op slot') })
    expect(getItem('k')).toBeNull()
    expect(console.error).toHaveBeenCalled()
  })

  it('gooit niet als schrijven mislukt', () => {
    SecureStore.setItem.mockImplementationOnce(() => { throw new Error('vol') })
    expect(() => setItem('k', 'v')).not.toThrow()
  })

  it('verwijdert een sleutel', async () => {
    setItem('k', 'v')
    removeItem('k')
    await Promise.resolve()
    expect(getItem('k')).toBeNull()
  })

  it('gooit niet als verwijderen asynchroon mislukt', async () => {
    SecureStore.deleteItemAsync.mockRejectedValueOnce(new Error('x'))
    expect(() => removeItem('k')).not.toThrow()
    await new Promise(r => setTimeout(r, 0))
    expect(console.error).toHaveBeenCalled()
  })
})

describe('sessieOpslag — Supabase-sessie in delen', () => {
  const sessie = JSON.stringify({ access_token: 'x'.repeat(4000), refresh_token: 'r', user: { id: 'u' } })
  const sessieSleutels = () => [...kluis.keys()].filter(k => k.startsWith('digipot-auth'))

  it('slaat een grote sessie op in delen en leest hem identiek terug', async () => {
    await sessieOpslag.setItem('digipot-auth', sessie)
    const aantal = Math.ceil(sessie.length / DEEL_GROOTTE)
    const meta = JSON.parse(kluis.get('digipot-auth.meta'))
    expect(meta.n).toBe(aantal)
    for (let i = 0; i < aantal; i++) {
      expect(kluis.get(`digipot-auth.${meta.g}.${i}`).length).toBeLessThanOrEqual(DEEL_GROOTTE)
    }
    expect(await sessieOpslag.getItem('digipot-auth')).toBe(sessie)
  })

  it('wisselt van generatie en ruimt de oude delen op', async () => {
    await sessieOpslag.setItem('digipot-auth', sessie)
    const g1 = JSON.parse(kluis.get('digipot-auth.meta')).g
    await sessieOpslag.setItem('digipot-auth', 'klein')
    const meta = JSON.parse(kluis.get('digipot-auth.meta'))
    expect(meta).toEqual({ g: g1 === 0 ? 1 : 0, n: 1 })
    expect(sessieSleutels().sort()).toEqual(['digipot-auth.meta', `digipot-auth.${meta.g}.0`].sort())
    expect(await sessieOpslag.getItem('digipot-auth')).toBe('klein')
  })

  it('crash tijdens schrijven: de vorige sessie blijft volledig leesbaar', async () => {
    await sessieOpslag.setItem('digipot-auth', sessie)
    // Simuleer: delen van de nieuwe generatie half geschreven, meta nog niet omgezet
    SecureStore.setItemAsync.mockImplementation(async (k, v) => {
      if (k === 'digipot-auth.meta') throw new Error('app gekilld')
      kluis.set(k, v)
    })
    await sessieOpslag.setItem('digipot-auth', 'nieuwe-sessie')
    SecureStore.setItemAsync.mockImplementation(async (k, v) => { kluis.set(k, v) })
    expect(await sessieOpslag.getItem('digipot-auth')).toBe(sessie)
  })

  it('na een afgebroken schrijfactie slaagt de volgende weer', async () => {
    await sessieOpslag.setItem('digipot-auth', sessie)
    SecureStore.setItemAsync.mockImplementationOnce(async () => { throw new Error('x') })
    await sessieOpslag.setItem('digipot-auth', 'a')
    await sessieOpslag.setItem('digipot-auth', 'b')
    expect(await sessieOpslag.getItem('digipot-auth')).toBe('b')
  })

  it('geeft null als er geen sessie is', async () => {
    expect(await sessieOpslag.getItem('digipot-auth')).toBeNull()
  })

  it('geeft null bij een ontbrekend deel', async () => {
    await sessieOpslag.setItem('digipot-auth', sessie)
    const { g } = JSON.parse(kluis.get('digipot-auth.meta'))
    kluis.delete(`digipot-auth.${g}.1`)
    expect(await sessieOpslag.getItem('digipot-auth')).toBeNull()
  })

  it.each([
    ['geen json'], ['{"g":2,"n":1}'], ['{"g":0,"n":0}'], ['{"g":0,"n":1.5}'],
    [JSON.stringify({ g: 0, n: MAX_DELEN + 1 })],
  ])('negeert corrupte meta %s', async meta => {
    kluis.set('digipot-auth.meta', meta)
    kluis.set('digipot-auth.0.0', 'x')
    expect(await sessieOpslag.getItem('digipot-auth')).toBeNull()
  })

  it('weigert een sessie groter dan MAX_DELEN delen zonder te gooien', async () => {
    await sessieOpslag.setItem('digipot-auth', 'x'.repeat(DEEL_GROOTTE * MAX_DELEN + 1))
    expect(kluis.has('digipot-auth.meta')).toBe(false)
    expect(console.error).toHaveBeenCalled()
  })

  it('verwijdert meta en alle delen', async () => {
    await sessieOpslag.setItem('digipot-auth', sessie)
    await sessieOpslag.removeItem('digipot-auth')
    expect(sessieSleutels()).toEqual([])
  })

  it('geeft null (en gooit niet) als SecureStore faalt bij lezen', async () => {
    SecureStore.getItemAsync.mockRejectedValueOnce(new Error('x'))
    expect(await sessieOpslag.getItem('digipot-auth')).toBeNull()
  })

  it('slaat een lege string op als één deel', async () => {
    await sessieOpslag.setItem('digipot-auth', '')
    expect(JSON.parse(kluis.get('digipot-auth.meta')).n).toBe(1)
    expect(await sessieOpslag.getItem('digipot-auth')).toBe('')
  })
})
