import { describe, it, expect, vi, beforeEach } from 'vitest'

const Linking = { openURL: vi.fn() }
vi.mock('react-native', () => ({ Linking }))
const { openTikkie, TIKKIE_APP_URL, TIKKIE_WEB_URL } = await import('../src/utils/openTikkie')

// Nieuwe mock per test (mockReset gaf in Vitest 5 een vals-negatief bij async throws)
beforeEach(() => { Linking.openURL = vi.fn() })

describe('openTikkie', () => {
  it('opent de Tikkie-app als die er is', async () => {
    Linking.openURL.mockResolvedValue(true)
    expect(await openTikkie()).toBe('app')
    expect(Linking.openURL).toHaveBeenCalledWith(TIKKIE_APP_URL)
    expect(Linking.openURL).toHaveBeenCalledTimes(1)
  })
  it('valt terug op tikkie.me zonder app', async () => {
    Linking.openURL.mockRejectedValueOnce(new Error('geen app')).mockResolvedValueOnce(true)
    expect(await openTikkie()).toBe('web')
    expect(Linking.openURL).toHaveBeenLastCalledWith(TIKKIE_WEB_URL)
  })
  it('meldt mislukt als ook de browser niet opent', async () => {
    Linking.openURL.mockImplementation(async () => { throw new Error('x') })
    expect(await openTikkie()).toBe('mislukt')
  })
  it('gebruikt alleen https voor de fallback', () => {
    expect(TIKKIE_WEB_URL.startsWith('https://')).toBe(true)
  })
})
