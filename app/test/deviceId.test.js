import { describe, it, expect, vi, beforeEach } from 'vitest'

const opslag = new Map()
vi.mock('../src/utils/storage', () => ({
  getItem: vi.fn(k => opslag.get(k) ?? null),
  setItem: vi.fn((k, v) => opslag.set(k, v)),
}))
vi.mock('expo-crypto', () => ({
  randomUUID: vi.fn(() => '11111111-2222-4333-8444-555555555555'),
}))

const { haalDeviceId } = await import('../src/utils/deviceId')
const { setItem } = await import('../src/utils/storage')

beforeEach(() => { opslag.clear(); vi.clearAllMocks() })

describe('haalDeviceId', () => {
  it('maakt een nieuw UUID aan en slaat het op als er geen is', () => {
    expect(haalDeviceId()).toBe('11111111-2222-4333-8444-555555555555')
    expect(setItem).toHaveBeenCalledWith('digipot_device_id', '11111111-2222-4333-8444-555555555555')
  })

  it('hergebruikt een geldig opgeslagen UUID', () => {
    opslag.set('digipot_device_id', 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee')
    expect(haalDeviceId()).toBe('aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee')
    expect(setItem).not.toHaveBeenCalled()
  })

  it.each([['geen-uuid'], ["'; drop table--"], ['']])('vervangt ongeldige waarde %s (SEC-M1)', waarde => {
    opslag.set('digipot_device_id', waarde)
    expect(haalDeviceId()).toBe('11111111-2222-4333-8444-555555555555')
  })
})
