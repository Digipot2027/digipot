import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const capture = vi.fn()
const PostHogMock = vi.fn(function () { this.capture = capture })
vi.mock('posthog-react-native', () => ({ default: PostHogMock }))

const omgeving = { posthogKey: 'phc_test', posthogHost: 'https://eu.i.posthog.com' }
vi.mock('../src/config/omgeving', () => ({ omgeving }))

const { logMelding, _resetVoorTest } = await import('../src/utils/logMelding')

beforeEach(() => {
  vi.clearAllMocks()
  _resetVoorTest()
  omgeving.posthogKey = 'phc_test'
  globalThis.__DEV__ = false
})
afterEach(() => { globalThis.__DEV__ = false })

describe('logMelding (app)', () => {
  it('stuurt alleen component, actie en platform — geen PII', () => {
    logMelding('succes_potje_aangemaakt', { component: 'SchermAanmaken', actie: 'x', naam: 'Jan', bedrag: 12 })
    expect(capture).toHaveBeenCalledWith('succes_potje_aangemaakt', {
      component: 'SchermAanmaken', actie: 'x', platform: 'app', $ip: null,
    })
  })

  it('laat actie weg als die ontbreekt en vult component aan', () => {
    logMelding('e')
    expect(capture).toHaveBeenCalledWith('e', { component: 'onbekend', platform: 'app', $ip: null })
  })

  it('doet niets in development', () => {
    globalThis.__DEV__ = true
    logMelding('e', { component: 'c' })
    expect(PostHogMock).not.toHaveBeenCalled()
    expect(capture).not.toHaveBeenCalled()
  })

  it('doet niets zonder PostHog-sleutel', () => {
    omgeving.posthogKey = undefined
    logMelding('e', { component: 'c' })
    expect(PostHogMock).not.toHaveBeenCalled()
  })

  it('maakt de PostHog-client maar één keer aan', () => {
    logMelding('a', { component: 'c' })
    logMelding('b', { component: 'c' })
    expect(PostHogMock).toHaveBeenCalledTimes(1)
  })

  it('breekt de app niet als PostHog gooit', () => {
    capture.mockImplementationOnce(() => { throw new Error('x') })
    expect(() => logMelding('e', { component: 'c' })).not.toThrow()
  })

  it('breekt de app niet als PostHog niet kan starten', () => {
    PostHogMock.mockImplementationOnce(function () { throw new Error('init') })
    expect(() => logMelding('e', { component: 'c' })).not.toThrow()
  })
})
