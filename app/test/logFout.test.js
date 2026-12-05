import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@sentry/react-native', () => ({ captureException: vi.fn() }))
vi.mock('../src/utils/logMelding', () => ({ logMelding: vi.fn() }))

const Sentry = await import('@sentry/react-native')
const { logMelding } = await import('../src/utils/logMelding')
const { logFout } = await import('../src/utils/logFout')

beforeEach(() => vi.clearAllMocks())
afterEach(() => { globalThis.__DEV__ = false })

const ctx = { component: 'SchermAanmaken', actie: 'aanmaken' }

describe('logFout (app)', () => {
  it('geeft een fallback zonder fout', () => {
    expect(logFout(null, ctx)).toBe('Er is iets misgegaan. Probeer het opnieuw.')
    expect(Sentry.captureException).not.toHaveBeenCalled()
  })

  it('stuurt een bug naar Sentry als Error-instantie, zonder PII', () => {
    // Foutcode volgt uit het bericht (net als web); de Supabase-code gaat apart mee als extra
    logFout({ code: '42501', message: 'permission denied for table potjes' }, ctx)
    const [fout, opties] = Sentry.captureException.mock.calls[0]
    expect(fout).toBeInstanceOf(Error)
    expect(opties.extra).toEqual({ component: 'SchermAanmaken', actie: 'aanmaken', supabaseCode: '42501' })
    expect(logMelding).toHaveBeenCalledWith('fout_technisch', { component: 'SchermAanmaken', actie: 'ONBEKEND' })
  })

  it('stuurt een bekende gebruikersfout niet naar Sentry', () => {
    logFout(new Error('REQUEST_TIMEOUT'), ctx)
    expect(Sentry.captureException).not.toHaveBeenCalled()
    expect(logMelding).toHaveBeenCalledWith('fout_gebruiker_request_timeout', ctx)
  })

  it('geeft de Nederlandse tekst uit vertaalFout terug', () => {
    expect(logFout(new Error('REQUEST_TIMEOUT'), ctx)).toMatch(/duurde te lang/)
  })

  it('PGRST116 (verlopen link) is geen bug', () => {
    logFout({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }, ctx)
    expect(Sentry.captureException).not.toHaveBeenCalled()
  })

  it('logt alleen in development naar de console', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    logFout(new Error('x'), ctx)
    expect(spy).not.toHaveBeenCalled()
    globalThis.__DEV__ = true
    logFout(new Error('x'), ctx)
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })
})
