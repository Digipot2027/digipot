/**
 * supabaseClient (web) — echte test van bootstrapAnonAuth en de env-controle (TO 9.33)
 *
 * Vervangt bootstrapAnonAuth.regressie (6, kopie van de functie) en
 * isMijnDeelnemer.fase3 (13, JS-kopie van een oude versie van de SQL-functie
 * is_mijn_deelnemer met device-id-pad dat sinds Fase 4 niet meer bestaat; de
 * echte RLS-isolatie staat in e2e PW-14, PW-15 en PW-17 tegen Digipot-test).
 *
 *   SC-01  bij import: client met URL + anon key, en meteen bootstrap
 *   SC-02  ontbrekende env → duidelijke fout bij opstarten
 *   BA-01  bestaande sessie → geen nieuwe anonieme login
 *   BA-02  geen sessie → signInAnonymously
 *   BA-03  login-fout of exception → gelogd, nooit gegooid
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const nep = vi.hoisted(() => ({ createClient: null, auth: null }))
vi.mock('@supabase/supabase-js', () => ({ createClient: (...a) => nep.createClient(...a) }))

function maakAuth({ session = null, fout = null, gooit = null } = {}) {
  return {
    getSession: vi.fn(async () => { if (gooit) throw gooit; return { data: { session } } }),
    signInAnonymously: vi.fn(async () => ({ error: fout })),
  }
}

let consoleError
beforeEach(() => {
  vi.resetModules()
  nep.auth = maakAuth()
  nep.createClient = vi.fn(() => ({ auth: nep.auth }))
  vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key')
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); consoleError.mockRestore() })

describe('supabaseClient — opstarten', () => {
  it('SC-01: maakt de client met URL en anon key en start meteen de anonieme login', async () => {
    const { supabase } = await import('../supabaseClient')
    expect(nep.createClient).toHaveBeenCalledWith('https://test.supabase.co', 'anon-key')
    expect(supabase.auth).toBe(nep.auth)
    await vi.waitFor(() => expect(nep.auth.signInAnonymously).toHaveBeenCalledTimes(1))
  })

  it.each(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'])('SC-02: zonder %s → fout bij opstarten', async (sleutel) => {
    vi.stubEnv(sleutel, '')
    await expect(import('../supabaseClient')).rejects.toThrow('Supabase omgevingsvariabelen ontbreken')
    expect(nep.createClient).not.toHaveBeenCalled()
  })
})

describe('bootstrapAnonAuth', () => {
  it('BA-01: bestaande sessie → geen nieuwe anonieme login', async () => {
    const { bootstrapAnonAuth } = await import('../supabaseClient')
    const auth = maakAuth({ session: { user: { id: 'u1' } } })
    await bootstrapAnonAuth(auth)
    expect(auth.signInAnonymously).not.toHaveBeenCalled()
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('BA-02: geen sessie → signInAnonymously, zonder foutlog bij succes', async () => {
    const { bootstrapAnonAuth } = await import('../supabaseClient')
    const auth = maakAuth()
    await bootstrapAnonAuth(auth)
    expect(auth.signInAnonymously).toHaveBeenCalledTimes(1)
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('BA-03: login geeft fout → gelogd met bericht, niet gegooid', async () => {
    const { bootstrapAnonAuth } = await import('../supabaseClient')
    await expect(bootstrapAnonAuth(maakAuth({ fout: { message: 'anon uit' } }))).resolves.toBeUndefined()
    expect(consoleError).toHaveBeenCalledWith('[supabaseClient] bootstrapAnonAuth mislukt:', 'anon uit')
  })

  it('BA-03b: getSession gooit → gelogd, niet gegooid', async () => {
    const { bootstrapAnonAuth } = await import('../supabaseClient')
    const err = new Error('netwerk')
    await expect(bootstrapAnonAuth(maakAuth({ gooit: err }))).resolves.toBeUndefined()
    expect(consoleError).toHaveBeenCalledWith('[supabaseClient] bootstrapAnonAuth onverwachte fout:', err)
  })
})
