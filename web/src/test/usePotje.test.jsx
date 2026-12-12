/**
 * usePotje (web) — echte hooktest: laden, gast-route, herkenning, realtime (TO 9.33)
 *
 * Draait de échte hook (renderHook) met een nep-Supabase-client die direct
 * antwoordt. Vervangt de kopie-tests usePotje.regressie (20),
 * usePotje.delete.regressie (9), usePotje.deelnemerHerkenning.fase2 (5) en het
 * IS8-blok uit paginaStorten.usePotje.useMijnPotjes.regressie. De volgorde van
 * (her)laden staat in usePotje.herladenNaVerbinden.test.jsx.
 *
 *   UP-01  laden: potje, deelnemers, transacties; eigen deelnemer via user_id
 *   UP-02  geen sessie of geen eigen rij → deelnemer null
 *   UP-03  niet gevonden (PGRST116) → gast-route via RPC (naam + deelnemers, geen bedragen)
 *   UP-04  gast-RPC leeg of fout → foutmelding
 *   UP-05  fout bij deelnemers/transacties → foutmelding via logFout
 *   UP-06  realtime potje UPDATE / DELETE (melding verwijderd)
 *   UP-07  realtime deelnemer INSERT (gesorteerd, geen dubbel) / UPDATE (eigen deelnemer mee)
 *   UP-08  realtime transactie INSERT / DELETE
 *   UP-09  online/offline + kanaalstatus; filters per potje; opruimen bij unmount
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

const nep = vi.hoisted(() => ({
  user: { id: 'ik' },
  antwoord: {},      // tabel → { data, error }
  rpc: null,         // { data, error }
  handlers: {},      // `${event}:${table}` → { filter, cb }
  status: null,
  removeChannel: null,
  rpcAanroepen: [],
}))

vi.mock('../supabaseClient', () => {
  const bouwer = tabel => {
    const b = {
      select: () => b, eq: () => b, order: () => Promise.resolve(nep.antwoord[tabel]),
      single: () => Promise.resolve(nep.antwoord[tabel]),
    }
    return b
  }
  const kanaal = {
    on: (_t, { event, table, filter }, cb) => { nep.handlers[`${event}:${table}`] = { filter, cb }; return kanaal },
    subscribe: cb => { nep.status = cb; return kanaal },
  }
  nep.removeChannel = vi.fn()
  return {
    supabase: {
      from: bouwer,
      rpc: (naam, args) => { nep.rpcAanroepen.push([naam, args]); return Promise.resolve(nep.rpc) },
      auth: { getUser: () => Promise.resolve({ data: { user: nep.user } }) },
      channel: () => kanaal,
      removeChannel: (...a) => nep.removeChannel(...a),
    },
  }
})
vi.mock('../utils/logFout', () => ({ logFout: vi.fn(() => 'Vertaalde fout.') }))

const { usePotje } = await import('../hooks/usePotje')
const { logFout } = await import('../utils/logFout')

const ID = '11111111-1111-4111-8111-111111111111'
const potje = { id: ID, naam: 'Vrijmibo', status: 'open' }
const jan = { id: 'd1', naam: 'Jan', user_id: 'ik', actief: true, aangemaakt_op: '2026-12-12T10:00:00Z' }
const piet = { id: 'd2', naam: 'Piet', user_id: 'ander', actief: true, aangemaakt_op: '2026-12-12T11:00:00Z' }
const t1 = { id: 't1', deelnemer_id: 'd1', type: 'storting', bedrag: 10 }

function standaard() {
  nep.antwoord = {
    potjes: { data: potje, error: null },
    deelnemers: { data: [jan, piet], error: null },
    transacties: { data: [t1], error: null },
  }
}

async function render() {
  const hook = renderHook(() => usePotje(ID))
  await waitFor(() => expect(hook.result.current.laden).toBe(false))
  return hook
}
const stuur = (sleutel, payload) => act(() => nep.handlers[sleutel].cb(payload))

beforeEach(() => {
  nep.user = { id: 'ik' }
  nep.rpc = null
  nep.handlers = {}
  nep.rpcAanroepen = []
  nep.removeChannel.mockClear()
  logFout.mockClear()
  standaard()
})

describe('usePotje — laden en herkenning', () => {
  it('UP-01: laadt potje, deelnemers en transacties; eigen deelnemer via user_id', async () => {
    const { result } = await render()
    expect(result.current.potje).toEqual(potje)
    expect(result.current.deelnemers).toEqual([jan, piet])
    expect(result.current.transacties).toEqual([t1])
    expect(result.current.deelnemer).toEqual(jan)
    expect(result.current.fout).toBe('')
  })

  it('UP-02: geen sessie of geen eigen rij → deelnemer null (ook niet op naam)', async () => {
    nep.user = null
    const a = await render()
    expect(a.result.current.deelnemer).toBeNull()
    a.unmount()
    nep.user = { id: 'vreemde' }
    const b = await render()
    expect(b.result.current.deelnemer).toBeNull()
    expect(b.result.current.potje).toEqual(potje)
  })

  it('UP-03: niet gevonden (PGRST116) → gast-route: naam + geldige deelnemers, geen transacties', async () => {
    nep.antwoord.potjes = { data: null, error: { code: 'PGRST116', message: 'geen rij' } }
    nep.rpc = { data: { potje: { id: ID, naam: 'Vrijmibo' }, deelnemers: [{ id: 'd1', naam: 'Jan' }, { id: 3 }] }, error: null }
    const { result } = await render()
    expect(nep.rpcAanroepen).toEqual([['potje_voor_deelname', { p_id: ID }]])
    expect(result.current.potje).toEqual({ id: ID, naam: 'Vrijmibo' })
    expect(result.current.deelnemers).toEqual([{ id: 'd1', naam: 'Jan' }])
    expect(result.current.transacties).toEqual([])
    expect(result.current.deelnemer).toBeNull()
    expect(result.current.fout).toBe('')
  })

  it('UP-04: gast-RPC geeft niets of een fout → foutmelding (standaardtekst als logFout niets geeft)', async () => {
    const pe = { code: 'PGRST116', message: 'geen rij' }
    nep.antwoord.potjes = { data: null, error: pe }
    nep.rpc = { data: null, error: null }
    const a = await render()
    expect(a.result.current.fout).toBe('Vertaalde fout.')
    expect(logFout).toHaveBeenCalledWith(pe, { component: 'usePotje', actie: 'laadData' })
    a.unmount()
    logFout.mockReturnValueOnce(null)
    nep.rpc = { data: null, error: new Error('rpc stuk') }
    const b = await render()
    expect(b.result.current.fout).toBe('Dit potje bestaat niet. Controleer de link.')
    expect(b.result.current.potje).toBeNull()
  })

  it.each(['potjes', 'deelnemers', 'transacties'])('UP-05: fout bij %s → foutmelding, geen data', async (tabel) => {
    const err = new Error(`${tabel} stuk`)
    nep.antwoord[tabel] = { data: null, error: err }
    const { result } = await render()
    expect(result.current.fout).toBe('Vertaalde fout.')
    expect(logFout).toHaveBeenCalledWith(err, { component: 'usePotje', actie: 'laadData' })
    expect(result.current.potje).toBeNull()
  })
})

describe('usePotje — realtime', () => {
  it('UP-06: potje UPDATE vervangt het potje; DELETE → potje weg + melding', async () => {
    const { result } = await render()
    stuur('UPDATE:potjes', { new: { ...potje, status: 'gesloten' } })
    expect(result.current.potje.status).toBe('gesloten')
    stuur('DELETE:potjes', { old: { id: ID } })
    expect(result.current.potje).toBeNull()
    expect(result.current.fout).toBe('Dit potje is verwijderd. Na 7 dagen worden potjes automatisch opgeruimd.')
  })

  it('UP-07: deelnemer INSERT gesorteerd en zonder dubbel; UPDATE werkt lijst én eigen deelnemer bij', async () => {
    const { result } = await render()
    const kees = { id: 'd3', naam: 'Kees', actief: true, aangemaakt_op: '2026-12-12T10:30:00Z' }
    stuur('INSERT:deelnemers', { new: kees })
    stuur('INSERT:deelnemers', { new: kees })
    expect(result.current.deelnemers.map(d => d.id)).toEqual(['d1', 'd3', 'd2'])
    stuur('UPDATE:deelnemers', { new: { ...piet, actief: false } })
    expect(result.current.deelnemers.find(d => d.id === 'd2').actief).toBe(false)
    expect(result.current.deelnemer).toEqual(jan)
    stuur('UPDATE:deelnemers', { new: { ...jan, actief: false } })
    expect(result.current.deelnemer.actief).toBe(false)
  })

  it('UP-08: transactie INSERT voegt toe (geen dubbel); DELETE haalt weg', async () => {
    const { result } = await render()
    const t2 = { id: 't2', deelnemer_id: 'd2', type: 'betaling', bedrag: 5 }
    stuur('INSERT:transacties', { new: t2 })
    stuur('INSERT:transacties', { new: t2 })
    expect(result.current.transacties.map(t => t.id)).toEqual(['t1', 't2'])
    stuur('DELETE:transacties', { old: { id: 't1' } })
    expect(result.current.transacties.map(t => t.id)).toEqual(['t2'])
  })

  it('UP-09: filters per potje; online/offline en kanaalstatus; opruimen bij unmount', async () => {
    const { result, unmount } = await render()
    expect(nep.handlers['UPDATE:potjes'].filter).toBe(`id=eq.${ID}`)
    expect(nep.handlers['DELETE:potjes'].filter).toBe(`id=eq.${ID}`)
    for (const k of ['INSERT:deelnemers', 'UPDATE:deelnemers', 'INSERT:transacties', 'DELETE:transacties']) {
      expect(nep.handlers[k].filter).toBe(`potje_id=eq.${ID}`)
    }
    act(() => { window.dispatchEvent(new Event('offline')) })
    expect(result.current.online).toBe(false)
    act(() => { window.dispatchEvent(new Event('online')) })
    expect(result.current.online).toBe(true)
    act(() => nep.status('CHANNEL_ERROR'))
    expect(result.current.online).toBe(false)
    unmount()
    expect(nep.removeChannel).toHaveBeenCalledTimes(1)
    act(() => { window.dispatchEvent(new Event('offline')) }) // listener weg: geen fout
  })
})
