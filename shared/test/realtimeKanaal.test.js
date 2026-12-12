import { describe, it, expect, vi } from 'vitest'
import { uniekeKanaalNaam, maakKanaalStatusHandler, maakLaadVolgorde } from '@digipot/shared/realtimeKanaal'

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

describe('maakKanaalStatusHandler', () => {
  function maak() {
    const herlaad = vi.fn()
    const setOnline = vi.fn()
    return { herlaad, setOnline, handler: maakKanaalStatusHandler({ herlaad, setOnline }) }
  }

  it('SUBSCRIBED: online en opnieuw laden (dicht het gat tussen eerste load en abonnement)', () => {
    const { herlaad, setOnline, handler } = maak()
    handler('SUBSCRIBED')
    expect(setOnline).toHaveBeenCalledWith(true)
    expect(herlaad).toHaveBeenCalledTimes(1)
  })

  it.each(['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'])('%s: offline en niet laden', status => {
    const { herlaad, setOnline, handler } = maak()
    handler(status)
    expect(setOnline).toHaveBeenCalledWith(false)
    expect(herlaad).not.toHaveBeenCalled()
  })

  it('herverbinden na een fout laadt opnieuw (gemiste events tijdens de onderbreking)', () => {
    const { herlaad, setOnline, handler } = maak()
    handler('SUBSCRIBED')
    handler('CHANNEL_ERROR')
    handler('SUBSCRIBED')
    expect(herlaad).toHaveBeenCalledTimes(2)
    expect(setOnline.mock.calls.map(([v]) => v)).toEqual([true, false, true])
  })
})

describe('maakLaadVolgorde', () => {
  it('alleen de laatst gestarte load is actueel', () => {
    const volgorde = maakLaadVolgorde()
    const eerste = volgorde.start()
    const tweede = volgorde.start()
    expect(volgorde.isLaatste(eerste)).toBe(false)
    expect(volgorde.isLaatste(tweede)).toBe(true)
  })

  it('volgordes zijn onafhankelijk per instantie (per hook)', () => {
    const a = maakLaadVolgorde()
    const b = maakLaadVolgorde()
    const nrA = a.start()
    b.start(); b.start()
    expect(a.isLaatste(nrA)).toBe(true)
  })
})
