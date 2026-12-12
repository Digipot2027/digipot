/**
 * usePotje — herladen na (her)verbinden van het realtime-kanaal
 *
 * Regressie e2e PW-12b/d (wankel, dec 2026): de eerste dataload start vóór
 * het kanaal SUBSCRIBED is. Een wijziging in dat tussenstuk kwam nooit binnen.
 * Fix: bij elke SUBSCRIBED opnieuw laden; een ouder resultaat overschrijft
 * nooit een nieuwer, en de eerste toegepaste load beëindigt het laden.
 *
 * Anders dan de oudere "logica-extractie"-tests draait deze test de échte hook
 * (renderHook) met een nep-Supabase-client waarvan de test elk antwoord zelf
 * vrijgeeft. Zo is de volgorde van antwoorden te sturen.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

const nep = vi.hoisted(() => ({ vragen: {}, statusCallback: null, systeemCallback: null, kanalen: 0 }))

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
    on: (type, _filter, cb) => { if (type === 'system') nep.systeemCallback = cb; return kanaal },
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
    nep.systeemCallback = null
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

  it('de eerste load die klaar is beëindigt het laden, mét potje en deelnemer', async () => {
    // Borging e2e PW-1b: laden mag pas false zijn als de data er is (anders
    // faalde storten met "geen deelnemer"). De eerste load wacht niet op een
    // herlaadbeurt die later gestart is.
    const { result } = renderHook(() => usePotje(POTJE_ID))
    act(() => nep.statusCallback('SUBSCRIBED'))
    await beantwoord(0, [t1])

    await waitFor(() => expect(result.current.laden).toBe(false))
    expect(result.current.potje).toEqual(potje)
    expect(result.current.deelnemer).toEqual(deelnemers[0])

    await beantwoord(1, [t1, t2])
    await waitFor(() => expect(result.current.transacties).toEqual([t1, t2]))
  })

  it('herhaalde herverbindingen houden het laadscherm niet vast', async () => {
    // Regressie Maestro flow 02 (PR 112): met "alleen de laatst gestarte load"
    // bleef het laadscherm > 30 s staan zolang er nieuwe SUBSCRIBED-events kwamen.
    const { result } = renderHook(() => usePotje(POTJE_ID))
    act(() => nep.statusCallback('SUBSCRIBED'))
    act(() => nep.statusCallback('CHANNEL_ERROR'))
    act(() => nep.statusCallback('SUBSCRIBED'))
    act(() => nep.statusCallback('TIMED_OUT'))
    act(() => nep.statusCallback('SUBSCRIBED'))
    expect(nep.vragen.potjes).toHaveLength(4)

    await beantwoord(0, [t1])
    await waitFor(() => expect(result.current.laden).toBe(false))
    expect(result.current.transacties).toEqual([t1])
  })

  it('een fout uit een oudere load verdwijnt zodra een nieuwere slaagt', async () => {
    const { result } = renderHook(() => usePotje(POTJE_ID))
    act(() => nep.statusCallback('SUBSCRIBED'))
    await act(async () => {
      nep.vragen.potjes[0].resolve({ data: null, error: { code: 'XX000', message: 'netwerk' } })
      nep.vragen.deelnemers[0].resolve({ data: [], error: null })
      nep.vragen.transacties[0].resolve({ data: [], error: null })
    })
    await waitFor(() => expect(result.current.fout).toBe('fout'))

    await beantwoord(1, [t1])
    await waitFor(() => expect(result.current.fout).toBe(''))
    expect(result.current.transacties).toEqual([t1])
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

  it("PW-13b: wijziging na de herlaadbeurt bij SUBSCRIBED komt binnen via het system-bericht 'postgres_changes ok'", async () => {
    // SUBSCRIBED komt vóór de databasekoppeling klaar is. Een afmelding in dat
    // tussenstuk geeft geen event én zat nog niet in de herlaadbeurt.
    const { result } = renderHook(() => usePotje(POTJE_ID))
    await beantwoord(0, [t1])
    act(() => nep.statusCallback('SUBSCRIBED'))
    await beantwoord(1, [t1])
    expect(result.current.deelnemer.actief).toBe(true)

    expect(nep.systeemCallback).toBeTypeOf('function')
    act(() => nep.systeemCallback({ extension: 'postgres_changes', status: 'ok', message: 'Subscribed to PostgreSQL' }))
    expect(nep.vragen.potjes).toHaveLength(3)
    const afgemeld = [{ ...deelnemers[0], actief: false }]
    await act(async () => {
      nep.vragen.potjes[2].resolve({ data: potje, error: null })
      nep.vragen.deelnemers[2].resolve({ data: afgemeld, error: null })
      nep.vragen.transacties[2].resolve({ data: [t1], error: null })
    })
    await waitFor(() => expect(result.current.deelnemer.actief).toBe(false))
    expect(result.current.deelnemers).toEqual(afgemeld)
  })

  it("een system-bericht met status 'error' start geen herlaadbeurt", async () => {
    renderHook(() => usePotje(POTJE_ID))
    act(() => nep.systeemCallback({ extension: 'postgres_changes', status: 'error', message: 'Unable to subscribe' }))
    expect(nep.vragen.potjes).toHaveLength(1)
  })
})
