/**
 * usePotjeActies — tests op de échte hook
 *
 * Vervangt de oudere "logica-extractie"-tests (kopieën van de hooklogica in het
 * testbestand). Die bleven groen als de hook zelf veranderde; een deel testte
 * zelfs handleUndo, dat sinds 2026-04-26 niet meer bestaat. Deze tests renderen
 * de hook met renderHook en een nep-Supabase-client, en controleren wat er
 * werkelijk naar Supabase gaat en welke setters/toasts worden aangeroepen.
 *
 * Coverage-analyse 2026-12-11 (stap 5): usePotjeActies.js stond op 0%.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { formatBedrag } from '@digipot/shared/formatBedrag'

const nep = vi.hoisted(() => ({
  inserts: [],
  insertAntwoord: { error: null },
  rpcs: [],
  rpcAntwoord: { data: null, error: null },
  gebruiker: { id: 'gebruiker-1' },
  navigeer: null,
}))

vi.mock('../supabaseClient', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: nep.gebruiker } }) },
    from: tabel => ({
      insert: payload => {
        nep.inserts.push({ tabel, payload })
        return Promise.resolve(nep.insertAntwoord)
      },
    }),
    rpc: (naam, args) => {
      nep.rpcs.push({ naam, args })
      const antwoord = Promise.resolve(nep.rpcAntwoord)
      return { maybeSingle: () => antwoord, then: (ok, fout) => antwoord.then(ok, fout) }
    },
  },
}))

vi.mock('../utils/logFout', () => ({ logFout: vi.fn(() => 'Vertaalde fout') }))

vi.mock('react-router-dom', async origineel => ({
  ...(await origineel()),
  useNavigate: () => nep.navigeer,
}))

const { usePotjeActies } = await import('../hooks/usePotjeActies')

const POTJE_ID = '11111111-1111-4111-8111-111111111111'
const ik = { id: 'd-ik', naam: 'Ik', actief: true, user_id: 'gebruiker-1' }
const ander = { id: 'd-ander', naam: 'Ander', actief: true, user_id: null }
const storting = (id, deelnemer_id, bedrag) => ({ id, deelnemer_id, type: 'storting', bedrag })
const betaling = (id, deelnemer_id, bedrag) => ({ id, deelnemer_id, type: 'betaling', bedrag })

function render(overrides = {}) {
  const props = {
    potjeId: POTJE_ID,
    potje: { id: POTJE_ID, status: 'open', valuta: 'EUR' },
    deelnemers: [ik, ander],
    transacties: [storting('t1', ik.id, 20), storting('t2', ander.id, 10)],
    deelnemer: ik,
    setDeelnemer: vi.fn(),
    setDeelnemers: vi.fn(),
    toonToast: vi.fn(),
    setModaal: vi.fn(),
    setAfmeldenLaden: vi.fn(),
    ...overrides,
  }
  const { result } = renderHook(() => usePotjeActies(props), { wrapper: MemoryRouter })
  return { acties: result.current, props }
}

beforeEach(() => {
  nep.inserts = []
  nep.insertAntwoord = { error: null }
  nep.rpcs = []
  nep.rpcAntwoord = { data: null, error: null }
  nep.gebruiker = { id: 'gebruiker-1' }
  nep.navigeer = vi.fn()
})

// ── handleDeelnemen ──────────────────────────────────────────────────────────

describe('handleDeelnemen', () => {
  it('UA-D1: insert met exact id, potje_id, naam en user_id uit de sessie; daarna naar storten', async () => {
    const { acties, props } = render({ deelnemer: null })
    await act(() => acties.handleDeelnemen('Nieuw'))

    expect(nep.inserts).toHaveLength(1)
    const { tabel, payload } = nep.inserts[0]
    expect(tabel).toBe('deelnemers')
    expect(Object.keys(payload).sort()).toEqual(['id', 'naam', 'potje_id', 'user_id'])
    expect(payload.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(payload).toMatchObject({ potje_id: POTJE_ID, naam: 'Nieuw', user_id: 'gebruiker-1' })

    expect(props.setDeelnemer).toHaveBeenCalledWith(expect.objectContaining({
      id: payload.id, naam: 'Nieuw', user_id: 'gebruiker-1', actief: true, afgemeld_op: null,
    }))
    expect(nep.navigeer).toHaveBeenCalledWith(`/potje/${POTJE_ID}/storten`)
  })

  it('UA-D2: zonder sessie gaat user_id null mee (database weigert dat, SEC-A2)', async () => {
    nep.gebruiker = null
    const { acties } = render({ deelnemer: null })
    await act(() => acties.handleDeelnemen('Nieuw'))
    expect(nep.inserts[0].payload.user_id).toBeNull()
  })

  it('UA-D3: databasefout wordt doorgegooid; geen deelnemer gezet en niet genavigeerd', async () => {
    nep.insertAntwoord = { error: new Error('naam bezet') }
    const { acties, props } = render({ deelnemer: null })
    await expect(acties.handleDeelnemen('Nieuw')).rejects.toThrow('naam bezet')
    expect(props.setDeelnemer).not.toHaveBeenCalled()
    expect(nep.navigeer).not.toHaveBeenCalled()
  })
})

// ── handleTransactie ─────────────────────────────────────────────────────────

describe('handleTransactie', () => {
  it('UA-T1: storting gaat met potje, deelnemer, type en bedrag naar transacties; modal dicht en toast', async () => {
    const { acties, props } = render()
    await act(() => acties.handleTransactie('storting', 12.5))

    expect(nep.inserts).toEqual([{
      tabel: 'transacties',
      payload: { potje_id: POTJE_ID, deelnemer_id: ik.id, type: 'storting', bedrag: 12.5 },
    }])
    expect(props.setModaal).toHaveBeenCalledWith(null)
    expect(props.toonToast).toHaveBeenCalledWith(`Storting van ${formatBedrag(12.5, 'EUR')} geregistreerd.`, 'ok')
  })

  it('UA-T2: betaling boven het potsaldo wordt geweigerd vóór de database', async () => {
    const { acties } = render() // potsaldo 30
    await expect(acties.handleTransactie('betaling', 30.01)).rejects.toThrow('SALDO_TE_LAAG:30')
    expect(nep.inserts).toEqual([])
  })

  it('UA-T3: betaling precies gelijk aan het potsaldo mag (grenswaarde)', async () => {
    const { acties, props } = render({
      transacties: [storting('t1', ik.id, 20), storting('t2', ander.id, 10), betaling('t3', ander.id, 5)],
    }) // potsaldo 25
    await act(() => acties.handleTransactie('betaling', 25))
    expect(nep.inserts).toHaveLength(1)
    expect(props.toonToast).toHaveBeenCalledWith(`Betaling van ${formatBedrag(25, 'EUR')} geregistreerd.`, 'ok')
  })

  it('UA-T4: zonder eigen deelnemer → DEELNEMER_ONTBREEKT, niets verstuurd', async () => {
    const { acties } = render({ deelnemer: null })
    await expect(acties.handleTransactie('storting', 5)).rejects.toThrow('DEELNEMER_ONTBREEKT')
    expect(nep.inserts).toEqual([])
  })

  it('UA-T5: afgemelde deelnemer → NIET_ACTIEF, niets verstuurd', async () => {
    const { acties } = render({ deelnemer: { ...ik, actief: false } })
    await expect(acties.handleTransactie('storting', 5)).rejects.toThrow('NIET_ACTIEF')
    expect(nep.inserts).toEqual([])
  })

  it('UA-T6: gesloten potje → POTJE_GESLOTEN, niets verstuurd', async () => {
    // Tot 2026-12-12 gaf web de potjestatus niet door; de database weigerde
    // dan via RLS (42501) en de gebruiker zag "Je sessie is niet herkend".
    const { acties } = render({ potje: { id: POTJE_ID, status: 'gesloten', valuta: 'EUR' } })
    await expect(acties.handleTransactie('storting', 5)).rejects.toThrow('POTJE_GESLOTEN')
    expect(nep.inserts).toEqual([])
  })

  it('UA-T7: databasefout wordt doorgegooid; modal blijft open, geen succes-toast', async () => {
    nep.insertAntwoord = { error: new Error('SALDO_TE_LAAG:3') }
    const { acties, props } = render()
    await expect(acties.handleTransactie('betaling', 3)).rejects.toThrow('SALDO_TE_LAAG:3')
    expect(props.setModaal).not.toHaveBeenCalled()
    expect(props.toonToast).not.toHaveBeenCalled()
  })

  it('UA-T8: toast gebruikt de valuta van het potje', async () => {
    const { acties, props } = render({ potje: { id: POTJE_ID, status: 'open', valuta: 'USD' } })
    await act(() => acties.handleTransactie('storting', 7))
    expect(props.toonToast).toHaveBeenCalledWith(`Storting van ${formatBedrag(7, 'USD')} geregistreerd.`, 'ok')
  })
})

// ── handleSluiten ────────────────────────────────────────────────────────────

describe('handleSluiten', () => {
  it('UA-S1: zonder eigen deelnemer → DEELNEMER_ONTBREEKT, geen RPC', async () => {
    const { acties } = render({ deelnemer: null })
    await expect(acties.handleSluiten()).rejects.toThrow('DEELNEMER_ONTBREEKT')
    expect(nep.rpcs).toEqual([])
  })

  it('UA-S2: roept sluit_potje aan met het potje-ID en sluit de modal', async () => {
    const { acties, props } = render()
    await act(() => acties.handleSluiten())
    expect(nep.rpcs).toEqual([{ naam: 'sluit_potje', args: { p_potje_id: POTJE_ID } }])
    expect(props.setModaal).toHaveBeenCalledWith(null)
  })

  it('UA-S3: fout uit de RPC wordt doorgegooid; modal blijft open', async () => {
    nep.rpcAntwoord = { data: null, error: new Error('NIET_ACTIEF: geen deelnemer') }
    const { acties, props } = render()
    await expect(acties.handleSluiten()).rejects.toThrow('NIET_ACTIEF')
    expect(props.setModaal).not.toHaveBeenCalled()
  })
})

// ── handleAfmelden ───────────────────────────────────────────────────────────

describe('handleAfmelden', () => {
  it('UA-A1: zonder eigen deelnemer gebeurt er niets', async () => {
    const { acties, props } = render({ deelnemer: null })
    await act(() => acties.handleAfmelden())
    expect(nep.rpcs).toEqual([])
    expect(props.toonToast).not.toHaveBeenCalled()
  })

  it('UA-A2: niet gestort → foutmelding, geen RPC en geen laadstatus', async () => {
    const { acties, props } = render({ transacties: [storting('t2', ander.id, 10), betaling('t3', ik.id, 2)] })
    await act(() => acties.handleAfmelden())
    expect(props.toonToast).toHaveBeenCalledWith('Je kunt je pas afmelden als je hebt gestort.', 'fout')
    expect(nep.rpcs).toEqual([])
    expect(props.setAfmeldenLaden).not.toHaveBeenCalled()
  })

  it('UA-A3: geslaagd → meld_af, eigen record en lijst bijgewerkt, info-toast, laden aan en uit', async () => {
    const afgemeld = { ...ik, actief: false, afgemeld_op: '2026-12-12T01:00:00Z' }
    nep.rpcAntwoord = { data: afgemeld, error: null }
    const { acties, props } = render()
    await act(() => acties.handleAfmelden())

    expect(nep.rpcs).toEqual([{ naam: 'meld_af', args: { p_deelnemer_id: ik.id } }])
    expect(props.setDeelnemer).toHaveBeenCalledWith(afgemeld)
    const bijwerker = props.setDeelnemers.mock.calls[0][0]
    expect(bijwerker([ik, ander])).toEqual([afgemeld, ander])
    expect(props.toonToast).toHaveBeenCalledWith('Je bent afgemeld. Je telt niet meer mee bij nieuwe betalingen.', 'info')
    expect(props.setAfmeldenLaden.mock.calls).toEqual([[true], [false]])
  })

  it('UA-A4: RPC geeft geen rij (record niet van deze sessie) → foutmelding, niets bijgewerkt', async () => {
    nep.rpcAntwoord = { data: null, error: null }
    const { acties, props } = render()
    await act(() => acties.handleAfmelden())
    expect(props.toonToast).toHaveBeenCalledWith('Afmelden mislukt. Je deelnemersprofiel is niet meer beschikbaar.', 'fout')
    expect(props.setDeelnemer).not.toHaveBeenCalled()
    expect(props.setAfmeldenLaden.mock.calls).toEqual([[true], [false]])
  })

  it('UA-A5: fout uit de RPC → vertaalde foutmelding, laadstatus weer uit', async () => {
    nep.rpcAntwoord = { data: null, error: new Error('POTJE_GESLOTEN: afmelden kan alleen in een open potje') }
    const { acties, props } = render()
    await act(() => acties.handleAfmelden())
    expect(props.toonToast).toHaveBeenCalledWith('Vertaalde fout', 'fout')
    expect(props.setDeelnemer).not.toHaveBeenCalled()
    expect(props.setAfmeldenLaden.mock.calls).toEqual([[true], [false]])
  })
})
