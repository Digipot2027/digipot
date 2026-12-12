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
  it('een resultaat in startvolgorde mag steeds worden toegepast', () => {
    const v = maakLaadVolgorde()
    const a = v.start(), b = v.start()
    expect(v.magToepassen(a)).toBe(true)
    expect(v.magToepassen(b)).toBe(true)
  })

  it('een ouder resultaat na een nieuwer wordt geweigerd', () => {
    const v = maakLaadVolgorde()
    const a = v.start(), b = v.start()
    expect(v.magToepassen(b)).toBe(true)
    expect(v.magToepassen(a)).toBe(false)
  })

  it('de eerste load mag toepassen, ook als er al nieuwere zijn gestart (laadscherm niet vasthouden)', () => {
    const v = maakLaadVolgorde()
    const a = v.start()
    v.start(); v.start(); v.start()
    expect(v.magToepassen(a)).toBe(true)
  })

  it('hetzelfde resultaat wordt maar één keer toegepast', () => {
    const v = maakLaadVolgorde()
    const a = v.start()
    expect(v.magToepassen(a)).toBe(true)
    expect(v.magToepassen(a)).toBe(false)
  })

  it('volgordes zijn onafhankelijk per instantie (per hook)', () => {
    const a = maakLaadVolgorde()
    const b = maakLaadVolgorde()
    const nrA = a.start()
    b.start(); const nrB = b.start()
    expect(b.magToepassen(nrB)).toBe(true)
    expect(a.magToepassen(nrA)).toBe(true)
  })
})
