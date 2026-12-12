/**
 * Storten (web, PaginaStorten) — echte render-test (TO 9.33)
 *
 * Rendert de échte pagina; usePotje en Supabase zijn nep. Vervangt de kopie-tests
 * paginaStorten.regressie (23), .dubbelsubmit (13), .gesloten (13), .insertFout (8)
 * en paginaStorten.usePotje.useMijnPotjes.regressie (15) — die testten een kopie
 * van de bedrag- en validatielogica (mutation score pagina: 0%).
 *
 *   ST-01  laden / fout / titel
 *   ST-02  snelkeuze: bedrag op de knop, aria-pressed, storten met dat bedrag
 *   ST-03  ander bedrag: komma/punt, 2 decimalen (status), boven max, snelkeuze wint
 *   ST-04  validatie bij versturen: geen bedrag, te hoog
 *   ST-05  geen deelnemer, afgemeld → geen insert; bedrag-check eerst
 *          (de gesloten-check in handleStorten is een vangnet: een gesloten potje stuurt
 *          de pagina al via ST-10 terug naar Overzicht vóórdat je kunt klikken)
 *   ST-06  insert: payload met UUID v4-idempotency-key, succes → "gestort" en na 1,2 s terug
 *   ST-07  dubbelklik → één insert
 *   ST-08  fout → melding via logFout, knop weer bruikbaar; netwerkfout → bedrag bewaard
 *   ST-09  bewaard bedrag wordt hersteld (melding), aanpassen verbergt melding
 *   ST-10  gesloten potje na laden → direct terug naar Overzicht; valuta
 *   ST-11  Annuleren / terugpijl
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { formatBedrag } from '@digipot/shared/formatBedrag'

const nep = vi.hoisted(() => ({ potjeState: null, insert: null, buffer: {} }))

vi.mock('../hooks/usePotje', () => ({ usePotje: () => nep.potjeState }))
vi.mock('../supabaseClient', () => ({ supabase: { from: () => ({ insert: rij => nep.insert(rij) }) } }))
vi.mock('../utils/logFout', () => ({ logFout: vi.fn(() => 'Opslaan mislukt.') }))
vi.mock('../utils/logMelding', () => ({ logMelding: vi.fn() }))
vi.mock('../utils/formulierBuffer', () => ({
  slaagFormulierOp: vi.fn((k, v) => { nep.buffer[k] = v }),
  laadFormulier: vi.fn(k => nep.buffer[k] ?? null),
  wisFormulier: vi.fn(k => { delete nep.buffer[k] }),
}))

const { logFout } = await import('../utils/logFout')
const { logMelding } = await import('../utils/logMelding')
const { slaagFormulierOp, wisFormulier } = await import('../utils/formulierBuffer')
const { default: PaginaStorten } = await import('../pages/PaginaStorten')

const ID = '11111111-1111-4111-8111-111111111111'
const knopNaam = (n, v = 'EUR') => formatBedrag(n, v) // toegankelijke naam behoudt de harde spatie

function zetPotje(over = {}) {
  nep.potjeState = {
    potje: { id: ID, naam: 'Vrijmibo', status: 'open', valuta: 'EUR' },
    deelnemer: { id: 'd1', naam: 'Jan', actief: true },
    laden: false, fout: '', ...over,
  }
}

function renderPagina() {
  return render(
    <MemoryRouter initialEntries={[`/potje/${ID}/storten`]}>
      <Routes>
        <Route path="/potje/:id/storten" element={<PaginaStorten />} />
        <Route path="/potje/:id" element={<p>Overzicht</p>} />
      </Routes>
    </MemoryRouter>
  )
}
const stortKnop = () => screen.getAllByRole('button').find(b => /storten →$|^Storten →$|Bezig|gestort/.test(b.textContent))
const alert = () => screen.queryByRole('alert')

beforeEach(() => {
  vi.clearAllMocks()
  nep.buffer = {}
  nep.insert = vi.fn().mockResolvedValue({ error: null })
  zetPotje()
})
afterEach(() => vi.useRealTimers())

describe('Storten — weergave', () => {
  it('ST-01: laadscherm, foutscherm met Terug, en normale pagina met potjenaam en titel', () => {
    zetPotje({ laden: true })
    const a = renderPagina()
    expect(screen.queryByRole('heading', { name: 'Storten' })).toBeNull()
    a.unmount()
    zetPotje({ fout: 'Dit potje bestaat niet. Controleer de link.' })
    const b = renderPagina()
    expect(screen.getByText('Dit potje bestaat niet. Controleer de link.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Terug' }))
    expect(screen.getByText('Overzicht')).toBeInTheDocument()
    b.unmount()
    zetPotje()
    renderPagina()
    expect(screen.getByRole('heading', { name: 'Storten' })).toBeInTheDocument()
    expect(screen.getByText('Vrijmibo')).toBeInTheDocument()
    expect(document.title).toBe('Storten — Digipot')
  })

  it('ST-10: potje blijkt gesloten na laden → direct naar Overzicht; valuta op de knoppen', () => {
    zetPotje({ potje: { id: ID, naam: 'X', status: 'gesloten' } })
    const a = renderPagina()
    expect(screen.getByText('Overzicht')).toBeInTheDocument()
    a.unmount()
    zetPotje({ potje: { id: ID, naam: 'X', status: 'open', valuta: 'USD' } })
    renderPagina()
    expect(screen.getByRole('button', { name: knopNaam(5, 'USD') })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ander bedrag' }))
    expect(screen.getByLabelText('Ander bedrag (USD)')).toBeInTheDocument()
  })
})

describe('Storten — bedrag kiezen', () => {
  it('ST-02: snelkeuze 5/10/20/50, aria-pressed, knop toont bedrag', () => {
    renderPagina()
    for (const n of [5, 10, 20, 50]) expect(screen.getByRole('button', { name: knopNaam(n) })).toHaveAttribute('aria-pressed', 'false')
    expect(stortKnop()).toHaveTextContent(/^Storten →$/)
    fireEvent.click(screen.getByRole('button', { name: knopNaam(20) }))
    expect(screen.getByRole('button', { name: knopNaam(20) })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: `${knopNaam(20)} storten →` })).toBeEnabled()
  })

  it('ST-03: ander bedrag — komma en punt, 2 decimalen-melding, afkappen, te hoog', () => {
    renderPagina()
    fireEvent.click(screen.getByRole('button', { name: knopNaam(10) }))
    fireEvent.click(screen.getByRole('button', { name: 'Ander bedrag' }))
    expect(screen.getByRole('button', { name: knopNaam(10) })).toHaveAttribute('aria-pressed', 'false')
    const veld = screen.getByLabelText('Ander bedrag (EUR)')
    fireEvent.change(veld, { target: { value: '12,5' } })
    expect(screen.getByRole('button', { name: `${knopNaam(12.5)} storten →` })).toBeInTheDocument()
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.change(veld, { target: { value: '7.255' } })
    expect(veld).toHaveValue('7.25')
    expect(screen.getByRole('status')).toHaveTextContent('Bedragen hebben maximaal 2 decimalen.')
    expect(screen.getByRole('button', { name: `${knopNaam(7.25)} storten →` })).toBeInTheDocument()
    fireEvent.change(veld, { target: { value: '1000' } })
    expect(alert()).toHaveTextContent('999,99')
    expect(veld).toHaveAttribute('aria-invalid', 'true')
    expect(veld).toHaveAttribute('aria-describedby', 'vrij-bedrag-fout')
    fireEvent.change(veld, { target: { value: '   ' } })
    expect(stortKnop()).toHaveTextContent(/^Storten →$/)
    // Snelkeuze daarna: vrije invoer verdwijnt
    fireEvent.click(screen.getByRole('button', { name: knopNaam(5) }))
    expect(screen.queryByLabelText('Ander bedrag (EUR)')).toBeNull()
    expect(screen.getByRole('button', { name: `${knopNaam(5)} storten →` })).toBeInTheDocument()
  })

  it('ST-04: versturen zonder bedrag → "Kies een bedrag"; te hoog → max-melding; geen insert', () => {
    renderPagina()
    fireEvent.click(stortKnop())
    expect(alert()).toHaveTextContent('Kies een bedrag of voer een bedrag in.')
    expect(logMelding).toHaveBeenCalledWith('fout_validatie_geen_bedrag', { component: 'PaginaStorten' })
    fireEvent.click(screen.getByRole('button', { name: 'Ander bedrag' }))
    fireEvent.change(screen.getByLabelText('Ander bedrag (EUR)'), { target: { value: '1000' } })
    fireEvent.click(stortKnop())
    expect(alert()).toHaveTextContent('Het maximale bedrag per storting is €999,99.')
    expect(logMelding).toHaveBeenCalledWith('fout_validatie_bedrag_te_hoog', { component: 'PaginaStorten' })
    fireEvent.change(screen.getByLabelText('Ander bedrag (EUR)'), { target: { value: '0' } })
    fireEvent.click(stortKnop())
    expect(alert()).toHaveTextContent('Kies een bedrag of voer een bedrag in.')
    expect(nep.insert).not.toHaveBeenCalled()
  })
})

describe('Storten — wie mag storten', () => {
  it.each([
    ['geen deelnemer', { deelnemer: null }, 'Je bent geen deelnemer van dit potje.', 'fout_gebruiker_geen_deelnemer'],
    ['afgemeld', { deelnemer: { id: 'd1', actief: false } }, 'Je hebt je afgemeld en kunt niet meer storten.', 'fout_gebruiker_niet_actief'],
  ])('ST-05: %s → melding, geen insert; daarna opnieuw proberen kan', (_, over, tekst, event) => {
    zetPotje(over)
    renderPagina()
    fireEvent.click(screen.getByRole('button', { name: knopNaam(10) }))
    fireEvent.click(stortKnop())
    expect(alert()).toHaveTextContent(tekst)
    expect(logMelding).toHaveBeenCalledWith(event, { component: 'PaginaStorten' })
    fireEvent.click(stortKnop())
    expect(logMelding).toHaveBeenCalledTimes(2) // guard is vrijgegeven
    expect(nep.insert).not.toHaveBeenCalled()
  })

  it('ST-05b: bedrag-check gaat vóór de deelnemer-check', () => {
    zetPotje({ deelnemer: null })
    renderPagina()
    fireEvent.click(stortKnop())
    expect(alert()).toHaveTextContent('Kies een bedrag of voer een bedrag in.')
  })
})

describe('Storten — opslaan', () => {
  it('ST-06: insert met potje, deelnemer, bedrag en UUID v4-sleutel; succes → "gestort", na 1,2 s naar Overzicht', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    nep.buffer[`digipot:storten:${ID}`] = { bedrag: 3 }
    renderPagina()
    fireEvent.click(screen.getByRole('button', { name: knopNaam(20) }))
    fireEvent.click(stortKnop())
    expect(await screen.findByRole('button', { name: `✓ ${knopNaam(20)} gestort` })).toBeDisabled()
    const rij = nep.insert.mock.calls[0][0]
    expect(rij).toMatchObject({ potje_id: ID, deelnemer_id: 'd1', type: 'storting', bedrag: 20 })
    expect(rij.idempotency_key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(wisFormulier).toHaveBeenCalledWith(`digipot:storten:${ID}`)
    expect(logMelding).toHaveBeenCalledWith('succes_storting_geslaagd', { component: 'PaginaStorten' })
    expect(screen.queryByText('Overzicht')).toBeNull()
    await act(async () => { vi.advanceTimersByTime(1200) })
    expect(screen.getByText('Overzicht')).toBeInTheDocument()
  })

  it('ST-07: dubbelklik → één insert, knop "Bezig..." tijdens opslaan', async () => {
    let klaar
    nep.insert = vi.fn(() => new Promise(r => { klaar = r }))
    renderPagina()
    fireEvent.click(screen.getByRole('button', { name: knopNaam(10) }))
    const knop = stortKnop()
    fireEvent.click(knop)
    fireEvent.click(knop)
    expect(await screen.findByRole('button', { name: 'Bezig...' })).toBeDisabled()
    expect(nep.insert).toHaveBeenCalledTimes(1)
    klaar({ error: null })
    expect(await screen.findByRole('button', { name: `✓ ${knopNaam(10)} gestort` })).toBeInTheDocument()
  })

  it.each([
    ['databasefout (RLS)', { code: '42501', message: 'permission denied' }, false],
    ['time-out', new Error('REQUEST_TIMEOUT'), true],
    ['netwerk', new Error('Failed to fetch'), true],
    ['netwerk (Firefox)', new Error('NetworkError when attempting to fetch resource.'), true],
  ])('ST-08: %s → melding via logFout, niet naar Overzicht, opnieuw proberen kan', async (_, fout, bewaren) => {
    nep.insert = vi.fn().mockResolvedValueOnce({ error: fout }).mockResolvedValue({ error: null })
    renderPagina()
    fireEvent.click(screen.getByRole('button', { name: knopNaam(10) }))
    fireEvent.click(stortKnop())
    expect(await screen.findByRole('alert')).toHaveTextContent('Opslaan mislukt.')
    expect(logFout).toHaveBeenCalledWith(fout, { component: 'PaginaStorten', actie: 'storten' })
    expect(screen.queryByText('Overzicht')).toBeNull()
    if (bewaren) expect(slaagFormulierOp).toHaveBeenCalledWith(`digipot:storten:${ID}`, { bedrag: 10 })
    else expect(slaagFormulierOp).not.toHaveBeenCalled()
    const knop = screen.getByRole('button', { name: `${knopNaam(10)} storten →` })
    expect(knop).toBeEnabled()
    fireEvent.click(knop)
    await waitFor(() => expect(nep.insert).toHaveBeenCalledTimes(2))
  })

  it('ST-09: bewaard bedrag wordt hersteld met melding; aanpassen of snelkeuze verbergt de melding', () => {
    nep.buffer[`digipot:storten:${ID}`] = { bedrag: 12.5 }
    const a = renderPagina()
    expect(screen.getByRole('status')).toHaveTextContent('Je vorige bedrag is hersteld.')
    expect(screen.getByLabelText('Ander bedrag (EUR)')).toHaveValue('12,5')
    expect(screen.getByRole('button', { name: `${knopNaam(12.5)} storten →` })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Ander bedrag (EUR)'), { target: { value: '13' } })
    expect(screen.queryByText(/vorige bedrag is hersteld/)).toBeNull()
    a.unmount()
    renderPagina()
    fireEvent.click(screen.getByRole('button', { name: knopNaam(5) }))
    expect(screen.queryByText(/vorige bedrag is hersteld/)).toBeNull()
  })

  it('ST-11: Annuleren en terugpijl gaan naar Overzicht', () => {
    const a = renderPagina()
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }))
    expect(screen.getByText('Overzicht')).toBeInTheDocument()
    a.unmount()
    renderPagina()
    fireEvent.click(screen.getByRole('button', { name: 'Terug naar overzicht' }))
    expect(screen.getByText('Overzicht')).toBeInTheDocument()
  })
})
