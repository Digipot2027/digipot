import { describe, it, expect, vi, beforeEach } from 'vitest'

const Linking = { openSettings: vi.fn() }
vi.mock('react-native', () => ({ Linking }))
const { openTelefoonInstellingen } = await import('../src/utils/openTelefoonInstellingen')

beforeEach(() => { Linking.openSettings = vi.fn() })

describe('openTelefoonInstellingen', () => {
  it('opent de instellingen van de telefoon', async () => {
    Linking.openSettings.mockResolvedValue(undefined)
    expect(await openTelefoonInstellingen()).toBe('geopend')
    expect(Linking.openSettings).toHaveBeenCalledTimes(1)
  })
  it('regressie Sentry build 1.0.0 (2): weigering wordt afgevangen, geen rejection', async () => {
    Linking.openSettings.mockRejectedValue(new Error('Unable to open app settings'))
    await expect(openTelefoonInstellingen()).resolves.toBe('mislukt')
  })
  it('vangt ook een synchrone throw af', async () => {
    Linking.openSettings.mockImplementation(() => { throw new Error('x') })
    await expect(openTelefoonInstellingen()).resolves.toBe('mislukt')
  })
})
