import { describe, it, expect, vi, beforeEach } from 'vitest'

const Share = { share: vi.fn(), sharedAction: 'sharedAction', dismissedAction: 'dismissedAction' }
const Platform = { OS: 'ios' }
vi.mock('react-native', () => ({ Share, Platform }))

const { deelLink } = await import('../src/utils/deelLink')

const ID = '3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b'
const LINK = `https://digipotapp.nl/potje/${ID}`

beforeEach(() => {
  vi.clearAllMocks()
  Platform.OS = 'ios'
  Share.share.mockResolvedValue({ action: 'sharedAction' })
})

describe('deelLink (app)', () => {
  it('iOS: deelt tekst en url apart, link op het productiedomein', async () => {
    const onSucces = vi.fn()
    await deelLink('Vrijmibo', onSucces, vi.fn(), ID)
    expect(Share.share).toHaveBeenCalledWith(
      { message: 'Doe mee aan het potje "Vrijmibo"', url: LINK },
      { subject: 'Digipot — Vrijmibo', dialogTitle: 'Digipot — Vrijmibo' }
    )
    expect(onSucces).toHaveBeenCalledWith('native')
  })

  it('Android: zet de link in de message (Android kent geen url-veld)', async () => {
    Platform.OS = 'android'
    await deelLink('Vrijmibo', vi.fn(), vi.fn(), ID)
    const [inhoud] = Share.share.mock.calls[0]
    expect(inhoud.message).toBe(`Doe mee aan het potje "Vrijmibo"\n${LINK}`)
    expect(inhoud.url).toBeUndefined()
  })

  it('annuleren (dismissedAction) is geen fout en geen succes', async () => {
    Share.share.mockResolvedValue({ action: 'dismissedAction' })
    const onSucces = vi.fn(); const onFout = vi.fn()
    await deelLink('X', onSucces, onFout, ID)
    expect(onSucces).not.toHaveBeenCalled()
    expect(onFout).not.toHaveBeenCalled()
  })

  it('roept onFout aan als de share sheet faalt', async () => {
    Share.share.mockRejectedValue(new Error('x'))
    const onFout = vi.fn()
    await deelLink('X', vi.fn(), onFout, ID)
    expect(onFout).toHaveBeenCalled()
  })

  it('deelt niets bij een ongeldig potje-ID', async () => {
    const onFout = vi.fn()
    await deelLink('X', vi.fn(), onFout, 'https://evil.example')
    expect(Share.share).not.toHaveBeenCalled()
    expect(onFout).toHaveBeenCalled()
  })

  it('werkt zonder callbacks', async () => {
    await expect(deelLink('X', undefined, undefined, ID)).resolves.toBeUndefined()
  })
})
