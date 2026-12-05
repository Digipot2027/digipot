import { describe, it, expect } from 'vitest'
import { potjeIdUitRoute } from '../src/utils/potjeIdUitRoute'

const ID = '3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b'

describe('potjeIdUitRoute', () => {
  it('accepteert een UUID v4 en maakt hem lowercase', () => {
    expect(potjeIdUitRoute(ID.toUpperCase())).toBe(ID)
  })
  it('neemt het eerste element van een array', () => {
    expect(potjeIdUitRoute([ID, 'x'])).toBe(ID)
  })
  it.each([[undefined], [''], ['abc'], [`${ID}x`], ["1' or '1'='1"], [['geen-uuid']]])('weigert %s', id => {
    expect(potjeIdUitRoute(id)).toBeNull()
  })
})
