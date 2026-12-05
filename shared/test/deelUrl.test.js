import { describe, it, expect } from 'vitest'
import { bouwPotjeUrl, PRODUCTIE_URL } from '../src/deelUrl'

const ID = '3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b'

describe('bouwPotjeUrl', () => {
  it('bouwt de link op het vaste productiedomein', () => {
    expect(bouwPotjeUrl(ID)).toBe(`https://digipotapp.nl/potje/${ID}`)
    expect(PRODUCTIE_URL).toBe('https://digipotapp.nl')
  })

  it('normaliseert hoofdletters naar kleine letters', () => {
    expect(bouwPotjeUrl(ID.toUpperCase())).toBe(`https://digipotapp.nl/potje/${ID}`)
  })

  it.each([
    [undefined], [null], [''], [42], ['geen-uuid'],
    [`${ID}/../../evil`], [`${ID}?x=1`], ['javascript:alert(1)'],
  ])('weigert ongeldig ID %s', id => {
    expect(bouwPotjeUrl(id)).toBeNull()
  })
})
