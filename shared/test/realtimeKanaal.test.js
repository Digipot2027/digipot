import { describe, it, expect } from 'vitest'
import { uniekeKanaalNaam } from '@digipot/shared/realtimeKanaal'

describe('uniekeKanaalNaam', () => {
  it('begint met de opgegeven basis', () => {
    expect(uniekeKanaalNaam('potje-abc')).toMatch(/^potje-abc-\d+$/)
  })

  it('geeft bij elke aanroep met dezelfde basis een andere naam', () => {
    const namen = new Set(Array.from({ length: 50 }, () => uniekeKanaalNaam('potje-abc')))
    expect(namen.size).toBe(50)
  })

  it('verschillende bases blijven van elkaar te onderscheiden', () => {
    expect(uniekeKanaalNaam('potje-a')).not.toBe(uniekeKanaalNaam('potje-b'))
  })
})
