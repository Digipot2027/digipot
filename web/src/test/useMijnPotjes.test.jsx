/**
 * useMijnPotjes (web) — echte hooktest (TO 9.31, SCHULD I7)
 *
 * Draait de échte hook (renderHook) met een nep-Supabase-client die elke query
 * vastlegt en een vooraf ingesteld antwoord geeft. Vervangt 84 kopie-tests
 * (useMijnPotjes.*.test.js, filterLogica FL-1..7) die een kopie van de oude
 * device_id/profielnaam-logica testten en zo verborgen dat web zonder
 * profielnaam een lege lijst toonde.
 *
 *   MP-01  geen sessie → lege lijst, geen query op deelnemers
 *   MP-01b sessie weg / geen potjes meer → lijst na herladen leeg
 *   MP-02  zoekt eigen deelnemers op user_id = auth.uid(), nooit op naam of device_id
 *   MP-03  zonder profielnaam toch je potjes (de oude bug)
 *   MP-04  open: aantal deelnemers en potsaldo, filter op status + sortering
 *   MP-05  gesloten: mijn verrekening hoort bij user_id, niet bij een naamgenoot (I7)
 *   MP-06  geen deelnemers → leeg, geen potjes-query
 *   MP-07  dubbele potje-ID's worden één keer opgevraagd
 *   MP-08  geen potjes met deze status → leeg
 *   MP-09  fout in elke query → foutmelding via logFout, laden klaar
 *   MP-10  herlaad() laadt opnieuw en wist de fout
 *   MP-11  realtime: UPDATE eigen potje → herladen; ander potje → niet
 *   MP-12  realtime: DELETE eigen potje → uit de lijst
 *   MP-13  realtime: nieuwe deelnemer in eigen potje → herladen
 *   MP-14  unmount → kanaal opgeruimd
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

const nep = vi.hoisted(() => ({
  user: { id: 'ik' },
  antwoorden: {},   // sleutel → { data, error }
  queries: [],      // vastgelegde ketens: [{ tabel, stappen: [[methode, ...args]] }]
  handlers: {},     // `${event}:${tabel}` → callback
  removeChannel: null,
  channelNamen: [],
}))

vi.mock('../supabaseClient', () => {
  // Elke keten is thenable: de sleutel van het antwoord volgt uit tabel + eerste filter.
  function keten(tabel) {
    const q = { tabel, stappen: [] }
    nep.queries.push(q)
    const k = {}
    for (const m of ['select', 'eq', 'in', 'ilike', 'or', 'order']) {
      k[m] = (...args) => { q.stappen.push([m, ...args]); return k }
    }
    k.then = (res, rej) => {
      const filter = q.stappen.find(([m]) => m === 'eq' || m === 'in' || m === 'ilike')
      const sleutel = `${tabel}:${filter?.[0]}:${filter?.[1]}`
      const antwoord = nep.antwoorden[sleutel] ?? { data: [], error: null }
      return Promise.resolve(antwoord).then(res, rej)
    }
    return k
  }
  const kanaal = {
    on: (type, { event, schema, table }, cb) => {
      nep.handlers[`${type}:${event}:${schema}.${table}`] = cb
      return kanaal
    },
    subscribe: () => kanaal,
  }
  nep.removeChannel = vi.fn()
  return {
    supabase: {
      from: keten,
      auth: { getUser: () => Promise.resolve({ data: { user: nep.user } }) },
      channel: naam => { nep.channelNamen.push(naam); return kanaal },
      removeChannel: (...a) => nep.removeChannel(...a),
    },
  }
})

vi.mock('../utils/logFout', () => ({ logFout: vi.fn(() => 'Er ging iets mis.') }))

const { useMijnPotjes } = await import('../hooks/useMijnPotjes')
const { logFout } = await import('../utils/logFout')

// ── Testdata ────────────────────────────────────────────────────────────────
const P1 = { id: 'p1', naam: 'Vrijmibo', status: 'open', aangemaakt_op: '2026-12-01T10:00:00Z' }
const P2 = { id: 'p2', naam: 'Uitje', status: 'gesloten', aangemaakt_op: '2026-12-01T10:00:00Z', gesloten_op: '2026-12-02T10:00:00Z' }

const deelnemersP1 = [
  { id: 'd1', potje_id: 'p1', naam: 'Jan', user_id: 'ik', actief: true, aangemaakt_op: '2026-12-01T10:00:00Z' },
  { id: 'd2', potje_id: 'p1', naam: 'Piet', user_id: 'ander', actief: true, aangemaakt_op: '2026-12-01T10:00:00Z' },
]
// In P2 heet de ander zoals mijn profielnaam ("Piet"); ik ben "Jan".
const deelnemersP2 = [
  { id: 'd3', potje_id: 'p2', naam: 'Jan', user_id: 'ik', actief: true, aangemaakt_op: '2026-12-01T10:00:00Z' },
  { id: 'd4', potje_id: 'p2', naam: 'Piet', user_id: 'ander', actief: true, aangemaakt_op: '2026-12-01T10:00:00Z' },
]
const transactiesP1 = [
  { id: 't1', potje_id: 'p1', deelnemer_id: 'd1', type: 'storting', bedrag: 20, aangemaakt_op: '2026-12-01T11:00:00Z' },
  { id: 't2', potje_id: 'p1', deelnemer_id: 'd2', type: 'storting', bedrag: 10, aangemaakt_op: '2026-12-01T11:00:00Z' },
  { id: 't3', potje_id: 'p1', deelnemer_id: 'd1', type: 'betaling', bedrag: 12.5, aangemaakt_op: '2026-12-01T12:00:00Z' },
]
// P2: beiden storten 20, Jan betaalt 30 → Jan ontvangt +15, Piet −15.
const transactiesP2 = [
  { id: 't4', potje_id: 'p2', deelnemer_id: 'd3', type: 'storting', bedrag: 20, aangemaakt_op: '2026-12-01T11:00:00Z' },
  { id: 't5', potje_id: 'p2', deelnemer_id: 'd4', type: 'storting', bedrag: 20, aangemaakt_op: '2026-12-01T11:00:00Z' },
  { id: 't6', potje_id: 'p2', deelnemer_id: 'd3', type: 'betaling', bedrag: 30, aangemaakt_op: '2026-12-01T12:00:00Z' },
]

function antwoord(sleutel, data, error = null) {
  nep.antwoorden[sleutel] = { data, error }
}

function standaardOpen() {
  antwoord('deelnemers:eq:user_id', [{ id: 'd1', potje_id: 'p1' }])
  antwoord('potjes:in:id', [P1])
  antwoord('deelnemers:in:potje_id', deelnemersP1)
  antwoord('transacties:in:potje_id', transactiesP1)
}

function standaardGesloten() {
  antwoord('deelnemers:eq:user_id', [{ id: 'd3', potje_id: 'p2' }])
  antwoord('potjes:in:id', [P2])
  antwoord('deelnemers:in:potje_id', deelnemersP2)
  antwoord('transacties:in:potje_id', transactiesP2)
}

async function render(status) {
  const hook = renderHook(() => useMijnPotjes(status))
  await waitFor(() => expect(hook.result.current.laden).toBe(false))
  return hook
}

const UPDATE = 'postgres_changes:UPDATE:public.potjes'
const DELETE = 'postgres_changes:DELETE:public.potjes'
const INSERT = 'postgres_changes:INSERT:public.deelnemers'

// Laat lopende (async) loads afronden, zodat "er is níét herladen" echt iets zegt.
async function rustig() {
  await act(async () => { await new Promise(r => setTimeout(r, 30)) })
}

const queriesOp = tabel => nep.queries.filter(q => q.tabel === tabel)

beforeEach(() => {
  nep.user = { id: 'ik' }
  nep.antwoorden = {}
  nep.queries = []
  nep.handlers = {}
  nep.channelNamen = []
  nep.removeChannel.mockClear()
  logFout.mockClear()
  localStorage.clear()
})

describe('useMijnPotjes — wie ben ik', () => {
  it('MP-01: zonder sessie een lege lijst en geen query op deelnemers', async () => {
    nep.user = null
    const { result } = await render('open')
    expect(result.current.potjes).toEqual([])
    expect(result.current.fout).toBe('')
    expect(nep.queries).toEqual([])
  })

  it('MP-02: zoekt op user_id = auth.uid(), nooit op naam of device_id', async () => {
    localStorage.setItem('digipot_profiel_naam', 'Piet')
    localStorage.setItem('digipot_device_id', 'apparaat-1')
    standaardOpen()
    await render('open')
    const eerste = nep.queries[0]
    expect(eerste.tabel).toBe('deelnemers')
    expect(eerste.stappen).toContainEqual(['select', 'id, potje_id'])
    expect(eerste.stappen).toContainEqual(['eq', 'user_id', 'ik'])
    expect(queriesOp('potjes')[0].stappen).toContainEqual(['select', '*'])
    expect(queriesOp('transacties')[0].stappen).toContainEqual(['select', '*'])
    expect(queriesOp('deelnemers')[1].stappen).toContainEqual(['select', '*'])
    const alleStappen = nep.queries.flatMap(q => q.stappen)
    expect(alleStappen.some(([m]) => m === 'ilike' || m === 'or')).toBe(false)
    expect(alleStappen.some(([, kolom]) => kolom === 'device_id' || kolom === 'naam')).toBe(false)
  })

  it('MP-01b: sessie weg of geen potjes meer → lijst na herladen leeg (oude data blijft niet staan)', async () => {
    standaardOpen()
    const { result } = await render('open')
    expect(result.current.potjes).toHaveLength(1)
    nep.user = null
    act(() => result.current.herlaad())
    await waitFor(() => expect(result.current.laden).toBe(false))
    expect(result.current.potjes).toEqual([])
    nep.user = { id: 'ik' }
    standaardOpen()
    act(() => result.current.herlaad())
    await waitFor(() => expect(result.current.potjes).toHaveLength(1))
    antwoord('deelnemers:eq:user_id', [])
    act(() => result.current.herlaad())
    await waitFor(() => expect(result.current.potjes).toEqual([]))
    // Lijst is leeg, dus een UPDATE van p1 hoort niet meer bij "mijn" potjes.
    const voor = nep.queries.length
    act(() => nep.handlers[UPDATE]({ new: { id: 'p1' } }))
    await rustig()
    expect(nep.queries.length).toBe(voor)
  })

  it('MP-03: zonder profielnaam toch je eigen potjes (bug tot TO 9.31)', async () => {
    standaardOpen()
    const { result } = await render('open')
    expect(result.current.potjes.map(p => p.id)).toEqual(['p1'])
  })
})

describe('useMijnPotjes — verrijking', () => {
  it('MP-04: open potje krijgt aantal deelnemers en potsaldo; filtert op status en sorteert', async () => {
    standaardOpen()
    const { result } = await render('open')
    expect(result.current.potjes).toEqual([{ ...P1, aantalDeelnemers: 2, potSaldo: 17.5 }])
    const potjesQuery = queriesOp('potjes')[0]
    expect(potjesQuery.stappen).toContainEqual(['in', 'id', ['p1']])
    expect(potjesQuery.stappen).toContainEqual(['eq', 'status', 'open'])
    expect(potjesQuery.stappen).toContainEqual(['order', 'aangemaakt_op', { ascending: false }])
    expect(queriesOp('deelnemers')[1].stappen).toContainEqual(['in', 'potje_id', ['p1']])
    expect(queriesOp('transacties')[0].stappen).toContainEqual(['in', 'potje_id', ['p1']])
  })

  it('MP-05: gesloten potje — mijn verrekening hoort bij mijn user_id, niet bij naamgenoot van profielnaam (I7)', async () => {
    localStorage.setItem('digipot_profiel_naam', 'Piet')
    standaardGesloten()
    const { result } = await render('gesloten')
    expect(result.current.potjes).toHaveLength(1)
    expect(result.current.potjes[0].id).toBe('p2')
    expect(result.current.potjes[0].mijnVerrekening).toBe(15)
    expect(queriesOp('potjes')[0].stappen).toContainEqual(['order', 'gesloten_op', { ascending: false }])
  })

  it('MP-06: geen eigen deelnemers → lege lijst zonder potjes-query', async () => {
    antwoord('deelnemers:eq:user_id', [])
    const { result } = await render('open')
    expect(result.current.potjes).toEqual([])
    expect(queriesOp('potjes')).toHaveLength(0)
  })

  it('MP-07: dubbele potje-ID\'s worden één keer opgevraagd', async () => {
    standaardOpen()
    antwoord('deelnemers:eq:user_id', [{ id: 'd1', potje_id: 'p1' }, { id: 'dx', potje_id: 'p1' }])
    await render('open')
    expect(queriesOp('potjes')[0].stappen).toContainEqual(['in', 'id', ['p1']])
  })

  it('MP-08: geen potjes met deze status → lege lijst, geen verdere queries', async () => {
    antwoord('deelnemers:eq:user_id', [{ id: 'd1', potje_id: 'p1' }])
    antwoord('potjes:in:id', [])
    const { result } = await render('gesloten')
    expect(result.current.fout).toBe('')
    expect(result.current.potjes).toEqual([])
    expect(queriesOp('transacties')).toHaveLength(0)
  })
})

describe('useMijnPotjes — fouten en herladen', () => {
  it.each([
    ['deelnemers:eq:user_id'],
    ['potjes:in:id'],
    ['deelnemers:in:potje_id'],
    ['transacties:in:potje_id'],
  ])('MP-09: fout in %s → foutmelding, laden klaar', async (sleutel) => {
    standaardOpen()
    const err = new Error('stuk')
    antwoord(sleutel, null, err)
    const { result } = await render('open')
    expect(result.current.fout).toBe('Er ging iets mis.')
    expect(result.current.potjes).toEqual([])
    expect(logFout).toHaveBeenCalledWith(err, { component: 'useMijnPotjes', actie: 'laadPotjes' })
  })

  it('MP-10: herlaad() laadt opnieuw, wist de fout en toont nieuwe data', async () => {
    antwoord('deelnemers:eq:user_id', null, new Error('stuk'))
    const { result } = await render('open')
    expect(result.current.fout).not.toBe('')
    standaardOpen()
    act(() => result.current.herlaad())
    expect(result.current.fout).toBe('')
    expect(result.current.laden).toBe(true)
    await waitFor(() => expect(result.current.potjes).toHaveLength(1))
    expect(result.current.laden).toBe(false)
  })
})

describe('useMijnPotjes — realtime', () => {
  it('MP-11: UPDATE van een eigen potje herlaadt; ander potje niet', async () => {
    standaardOpen()
    await render('open')
    const voor = nep.queries.length
    act(() => nep.handlers[UPDATE]({ new: { id: 'vreemd' } }))
    act(() => nep.handlers[UPDATE]({}))
    await rustig()
    expect(nep.queries.length).toBe(voor)
    act(() => nep.handlers[UPDATE]({ new: { id: 'p1', status: 'gesloten' } }))
    await waitFor(() => expect(nep.queries.length).toBeGreaterThan(voor))
  })

  it('MP-12: DELETE van een eigen potje haalt alleen dát potje uit de lijst', async () => {
    const P3 = { ...P1, id: 'p3', naam: 'Borrel' }
    antwoord('deelnemers:eq:user_id', [{ id: 'd1', potje_id: 'p1' }, { id: 'd9', potje_id: 'p3' }])
    antwoord('potjes:in:id', [P1, P3])
    antwoord('deelnemers:in:potje_id', deelnemersP1)
    antwoord('transacties:in:potje_id', transactiesP1)
    const { result } = await render('open')
    expect(result.current.potjes.map(p => p.id)).toEqual(['p1', 'p3'])
    act(() => nep.handlers[DELETE]({ old: { id: 'vreemd' } }))
    act(() => nep.handlers[DELETE]({}))
    expect(result.current.potjes.map(p => p.id)).toEqual(['p1', 'p3'])
    act(() => nep.handlers[DELETE]({ old: { id: 'p1' } }))
    expect(result.current.potjes.map(p => p.id)).toEqual(['p3'])
    // p1 is niet meer "mijn" potje: een UPDATE ervan herlaadt niet, van p3 wel.
    const voor = nep.queries.length
    act(() => nep.handlers[UPDATE]({ new: { id: 'p1' } }))
    await rustig()
    expect(nep.queries.length).toBe(voor)
    act(() => nep.handlers[UPDATE]({ new: { id: 'p3' } }))
    await waitFor(() => expect(nep.queries.length).toBeGreaterThan(voor))
  })

  it('MP-13: nieuwe deelnemer in een eigen potje herlaadt; in ander potje niet', async () => {
    standaardOpen()
    await render('open')
    const voor = nep.queries.length
    act(() => nep.handlers[INSERT]({ new: { potje_id: 'vreemd' } }))
    act(() => nep.handlers[INSERT]({}))
    await rustig()
    expect(nep.queries.length).toBe(voor)
    act(() => nep.handlers[INSERT]({ new: { potje_id: 'p1' } }))
    await waitFor(() => expect(nep.queries.length).toBeGreaterThan(voor))
  })

  it('MP-14: kanaal per status, opgeruimd bij unmount', async () => {
    standaardOpen()
    const { unmount } = await render('open')
    expect(nep.channelNamen).toEqual(['mijn-potjes-open'])
    unmount()
    expect(nep.removeChannel).toHaveBeenCalledTimes(1)
  })
})
