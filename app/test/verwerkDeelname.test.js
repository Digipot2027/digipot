import { describe, it, expect, vi } from 'vitest'
import { verwerkDeelname } from '../src/acties/verwerkDeelname.js'

// Regressie traject 15 (Maestro-flow 02): na meedoen via een link toonde het
// Overzicht € 0,00, omdat de gastweergave geen transacties bevat en het
// potjescherm onder Storten gemount bleef zonder te herladen.
describe('verwerkDeelname — na meedoen herladen als deelnemer', () => {
  it('VD-1: zet de deelnemer, herlaadt en opent Storten', () => {
    const volgorde = []
    const setDeelnemer = vi.fn(() => volgorde.push('deelnemer'))
    const herlaad = vi.fn(() => { volgorde.push('herlaad'); return Promise.resolve() })
    const naarStorten = vi.fn(() => volgorde.push('storten'))
    const nieuw = { id: 'd1' }

    verwerkDeelname({ nieuw, setDeelnemer, herlaad, naarStorten })

    expect(setDeelnemer).toHaveBeenCalledWith(nieuw)
    expect(herlaad).toHaveBeenCalledTimes(1)
    expect(naarStorten).toHaveBeenCalledTimes(1)
    expect(volgorde).toEqual(['deelnemer', 'herlaad', 'storten'])
  })

  it('VD-2: wacht niet op herladen en een mislukte herlaadpoging blokkeert Storten niet', async () => {
    let klaar
    const herlaad = vi.fn(() => new Promise((_, weiger) => { klaar = weiger }))
    const naarStorten = vi.fn()
    verwerkDeelname({ nieuw: {}, setDeelnemer: vi.fn(), herlaad, naarStorten })
    expect(naarStorten).toHaveBeenCalled()
    klaar(new Error('netwerk'))
    await new Promise(r => setTimeout(r, 0)) // geen unhandled rejection
  })
})
