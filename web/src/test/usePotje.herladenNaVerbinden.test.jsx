/**
 * usePotje — herladen na (her)verbinden van het realtime-kanaal
 *
 * Regressie e2e PW-12b/d (wankel, dec 2026): de eerste dataload start vóór
 * het kanaal SUBSCRIBED is. Een wijziging in dat tussenstuk kwam nooit binnen.
 * Fix: bij elke SUBSCRIBED opnieuw laden, en alleen de laatst gestarte load
 * mag de state zetten.
 *
 * Anders dan de oudere "logica-extractie"-tests draait deze test de échte hook
 * (renderHook) met een nep-Supabase-client waarvan de test elk antwoord zelf
 * vrijgeeft. Zo is de volgorde van antwoorden te sturen.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

const nep = vi.hoisted(() => ({ vragen: {}, statusCallback: null, kanalen: 0 }))

vi.mock('../supabaseClient', () => {
  function uitgesteld() {
    let resolve
    const promise = new Promise(r => { resolve = r })
    return { promise, resolve }
  }
  function vraag(tabel) {
    const u = uitgesteld()
    ;(nep.vragen[tabel] ??= []).push(u)
    return u.promise
  }
  const bouwer = tabel => {
    const b = {
      select: () => b,
      eq: () => b,
      order: () => vraag(tabel),
      single: () => vraag(tabel),
    }
    return b
  }
  const kanaal = {
    on: () => kanaal,
    subscribe: cb => { nep.statusCallback = cb; return kanaal },
  }
  return {
    supabase: {
      from: tabel => bouwer(tabel),
      rpc: vi.fn(),
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'gebruiker-1' } } }) },
      channel: () => { nep.kanalen += 1; return kanaal },
      removeChannel: vi.fn(),
    },
  }
})

vi.mock('../utils/logFout', () => ({ logFout: vi.fn(() => 'fout') }))

const { usePotje } = await import('../hooks/usePotje')

const POTJE_ID = '11111111-1111-4111-8111-111111111111'
const potje = { id: POTJE_ID, naam: 'Test', status: 'open' }
const deelnemers = [{ id: 'd1', user_id: 'gebruiker-1', naam: 'Ik', actief: true }]
const t1 = { id: 't1', type: 'storting', bedrag: 10 }
const t2 = { id: 't2', type: 'betaling', bedrag: 4 }

/** Geeft ronde `i` (0 = eerste load) antwoord met de opgegeven transacties. */
async function beantwoord(i, transacties) {
  await act(async () => {
    nep.vragen.potjes[i].resolve({ data: potje, error: null })
    nep.vragen.deelnemers[i].resolve({ data: deelnemers, error: null })
    nep.vragen.transacties[i].resolve({ data: transacties, error: null })
  })
}

describe('usePotje — herladen na (her)verbinden', () => {
  beforeEach(() => {
    nep.vragen = {}
    nep.statusCallback = null
    nep.kanalen = 0
  })

  it('laadt opnieuw zodra het kanaal SUBSCRIBED is en toont de nieuwste data', async () => {
    const { result } = renderHook(() => usePotje(POTJE_ID))
    expect(nep.vragen.potjes).toHaveLength(1)

    await beantwoord(0, [t1])
    await waitFor(() => expect(result.current.transacties).toEqual([t1]))

    // Wijziging (t2) gebeurde tussen eerste load en abonnement: komt via herladen binnen.
    act(() => nep.statusCallback('SUBSCRIBED'))
    expect(nep.vragen.potjes).toHaveLength(2)
    await beantwoord(1, [t1, t2])
    await waitFor(() => expect(result.current.transacties).toEqual([t1, t2]))
    expect(result.current.online).toBe(true)
  })

  it('een trage eerste load overschrijft de nieuwere herlaadbeurt niet', async () => {
    const { result } = renderHook(() => usePotje(POTJE_ID))
    act(() => nep.statusCallback('SUBSCRIBED'))
    expect(nep.vragen.potjes).toHaveLength(2)

    // Herlaadbeurt (ronde 1) eerst klaar, daarna pas de eerste load (ronde 0).
    await beantwoord(1, [t1, t2])
    await waitFor(() => expect(result.current.transacties).toEqual([t1, t2]))
    await beantwoord(0, [t1])

    expect(result.current.transacties).toEqual([t1, t2])
    expect(result.current.laden).toBe(false)
  })

  it('een verouderde load beëindigt het laden niet zolang de nieuwste nog loopt', async () => {
    // Regressie e2e PW-1b: de eerste load kwam binnen ná de start van de
    // herlaadbeurt; laden werd false terwijl potje en deelnemer nog leeg waren,
    // waardoor storten faalde met "geen deelnemer".
    const { result } = renderHook(() => usePotje(POTJE_ID))
    act(() => nep.statusCallback('SUBSCRIBED'))
    await beantwoord(0, [t1])

    expect(result.current.laden).toBe(true)
    expect(result.current.deelnemer).toBeNull()

    await beantwoord(1, [t1])
    await waitFor(() => expect(result.current.laden).toBe(false))
    expect(result.current.deelnemer).toEqual(deelnemers[0])
  })

  it('na een verbroken verbinding: offline, en bij herverbinden opnieuw laden', async () => {
    const { result } = renderHook(() => usePotje(POTJE_ID))
    await beantwoord(0, [t1])
    act(() => nep.statusCallback('SUBSCRIBED'))
    await beantwoord(1, [t1])

    act(() => nep.statusCallback('CHANNEL_ERROR'))
    expect(result.current.online).toBe(false)
    expect(nep.vragen.potjes).toHaveLength(2)

    act(() => nep.statusCallback('SUBSCRIBED'))
    expect(nep.vragen.potjes).toHaveLength(3)
    await beantwoord(2, [t1, t2])
    await waitFor(() => expect(result.current.transacties).toEqual([t1, t2]))
    expect(result.current.online).toBe(true)
  })
})
