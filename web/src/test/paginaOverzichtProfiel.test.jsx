/**
 * Overzicht en Profiel (web) — echte render-tests (TO 9.33)
 *
 * Rendert de échte PaginaOverzicht en PaginaProfiel. Vervangt de kopie-tests
 * zombiePreventie.isLaatsteActieve.regressie (9) en
 * tijdUtils.profielPagina.heeftGestort.regressie (21; tijdUtils/heeftGestort
 * staan al echt getest in shared/, de profiel- en helptekst-delen waren kopieën).
 *
 *   OV-01  saldo, gemiddelde p.p., deelnemers (actief/totaal), (jij)
 *   OV-02  Betaling uit bij saldo 0 (met hint); Storten/Betaling uit als afgemeld
 *   OV-03  Afmelden pas na storten (hint); als laatste actieve → waarschuwing potje sluit (zombie-preventie)
 *   OV-04  meerdere actieven → geen sluit-waarschuwing; achtergelaten bedrag
 *   OV-05  Pot sluiten pas na een transactie; detail-sheet opent per deelnemer
 *   PR-01  profielnaam opslaan (opgeschoond), leeg/te lang geweigerd, verwijderen
 *   PR-02  tekstgrootte: klik en pijltjestoetsen, opgeslagen en toegepast
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { formatBedrag } from '@digipot/shared/formatBedrag'

vi.mock('../utils/logMelding', () => ({ logMelding: vi.fn() }))
vi.mock('../utils/deelLink', () => ({ deelLink: vi.fn() }))

const { logMelding } = await import('../utils/logMelding')
const { default: PaginaOverzicht } = await import('../pages/PaginaOverzicht')
const { default: PaginaProfiel } = await import('../pages/PaginaProfiel')

const bedrag = (n, v = 'EUR') => formatBedrag(n, v).replace(/\s+/g, ' ')

const ik = { id: 'd1', naam: 'Jan', actief: true }
const piet = { id: 'd2', naam: 'Piet', actief: true }
const st = (deelnemer_id, b, type = 'storting') => ({ id: `${deelnemer_id}-${type}-${b}`, deelnemer_id, type, bedrag: b, aangemaakt_op: '2026-12-12T10:00:00Z' })

function renderOverzicht({ deelnemers = [ik, piet], transacties = [], deelnemer = ik, ...props } = {}) {
  const cb = { onStorten: vi.fn(), onBetalen: vi.fn(), onSluiten: vi.fn(), onAfmelden: vi.fn().mockResolvedValue() }
  render(
    <MemoryRouter>
      <PaginaOverzicht potje={{ id: 'p1', naam: 'Vrijmibo', valuta: 'EUR' }} deelnemers={deelnemers}
        transacties={transacties} deelnemer={deelnemer} afmeldenLaden={false} {...cb} {...props} />
    </MemoryRouter>
  )
  return cb
}
const knop = naam => screen.getByRole('button', { name: naam })

beforeEach(() => { vi.clearAllMocks(); localStorage.clear() })

describe('Overzicht', () => {
  it('OV-01: saldo, gemiddelde per persoon, aantal actief/totaal, eigen rij met (jij)', () => {
    renderOverzicht({
      deelnemers: [ik, piet, { id: 'd3', naam: 'Kees', actief: false }],
      transacties: [st('d1', 30), st('d2', 10), st('d1', 10, 'betaling'), st('d3', 5)],
    })
    expect(screen.getByText(`${bedrag(35)} in de pot`)).toBeInTheDocument()
    expect(screen.getByText(`${bedrag(17.5)} gem. p.p.`)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Deelnemers (2/3)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Details van Jan \(jij\)/ })).toHaveTextContent('Jan (jij)')
    expect(screen.getByRole('button', { name: /^Details van Kees Afgemeld/ })).toBeInTheDocument()
  })

  it('OV-01b: één actieve deelnemer → geen gemiddelde', () => {
    renderOverzicht({ deelnemers: [ik], transacties: [st('d1', 10)] })
    expect(screen.queryByText(/gem\. p\.p\./)).toBeNull()
  })

  it('OV-02: saldo 0 → Betaling uit + hint; Storten werkt', () => {
    const cb = renderOverzicht()
    expect(knop('Betaling')).toBeDisabled()
    expect(screen.getByText('Geen saldo beschikbaar. Voeg eerst een storting toe.')).toBeInTheDocument()
    fireEvent.click(knop('Storten'))
    expect(cb.onStorten).toHaveBeenCalledTimes(1)
  })

  it('OV-02b: afgemeld → Storten en Betaling uit, badge, Afmelden toont "Al afgemeld", sluiten uit', () => {
    renderOverzicht({ deelnemer: { ...ik, actief: false }, deelnemers: [{ ...ik, actief: false }, piet], transacties: [st('d1', 10)] })
    expect(knop('Storten')).toBeDisabled()
    expect(knop('Betaling')).toBeDisabled()
    expect(screen.getByText('Je hebt je afgemeld en kunt geen transacties meer invoeren.')).toBeInTheDocument()
    fireEvent.click(knop('Al afgemeld'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(knop('Pot sluiten')).toBeDisabled()
  })

  it('OV-03: afmelden kan pas na storten', () => {
    renderOverzicht({ transacties: [st('d2', 10)] })
    expect(knop('Afmelden')).toBeDisabled()
    expect(knop('Afmelden')).toHaveAttribute('title', 'Eerst storten om je te kunnen afmelden')
    expect(screen.getByText('Eerst storten om je te kunnen afmelden.')).toBeInTheDocument()
  })

  it('OV-03b: laatste actieve deelnemer → waarschuwing dat het potje direct sluit (zombie-preventie)', async () => {
    const cb = renderOverzicht({ deelnemers: [ik, { ...piet, actief: false }], transacties: [st('d1', 10), st('d2', 10)] })
    fireEvent.click(knop('Afmelden'))
    const dialoog = screen.getByRole('dialog', { name: 'Afmelden?' })
    expect(dialoog).toHaveTextContent('Het potje wordt direct afgesloten')
    fireEvent.click(within(dialoog).getByRole('button', { name: 'Ja, meld me af' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(cb.onAfmelden).toHaveBeenCalledTimes(1)
  })

  it('OV-04: meerdere actieven → geen sluit-waarschuwing, wel achtergelaten bedrag; annuleren sluit', () => {
    // Jan 30, Piet 10 gestort, niets uitgegeven: Jan laat ~ 30 achter.
    renderOverzicht({ transacties: [st('d1', 30), st('d2', 10)] })
    fireEvent.click(knop('Afmelden'))
    const dialoog = screen.getByRole('dialog', { name: 'Afmelden?' })
    expect(dialoog).not.toHaveTextContent('Het potje wordt direct afgesloten')
    expect(within(dialoog).getByRole('note')).toHaveTextContent(`~${(30).toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' }).replace(/\s+/g, ' ')}`)
    fireEvent.click(within(dialoog).getByRole('button', { name: 'Annuleren' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('OV-04b: afmelden bezig → knop uit met "Bezig met afmelden"', () => {
    renderOverzicht({ transacties: [st('d1', 10)], afmeldenLaden: true })
    expect(knop('Bezig met afmelden')).toBeDisabled()
  })

  it('OV-05: Pot sluiten pas na een transactie; deelnemer aantikken opent details', () => {
    const a = renderOverzicht()
    expect(knop('Pot sluiten')).toBeDisabled()
    expect(a.onSluiten).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /^Details van Piet / }))
    const sheet = screen.getByRole('dialog', { name: 'Piet' })
    fireEvent.click(within(sheet).getAllByRole('button', { name: 'Sluiten' })[0])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('OV-05b: met transactie → Pot sluiten roept onSluiten aan; Betaling werkt bij saldo', () => {
    const cb = renderOverzicht({ transacties: [st('d1', 10)] })
    fireEvent.click(knop('Pot sluiten'))
    fireEvent.click(knop('Betaling'))
    expect(cb.onSluiten).toHaveBeenCalledTimes(1)
    expect(cb.onBetalen).toHaveBeenCalledTimes(1)
  })
})

// ── Profiel ─────────────────────────────────────────────────────────────────
function renderProfiel() {
  render(<MemoryRouter><PaginaProfiel /></MemoryRouter>)
  return screen.getByLabelText('Jouw naam')
}

describe('Profiel', () => {
  it('PR-01: naam opslaan (opgeschoond) → localStorage, bevestiging, knop uit zonder wijziging', () => {
    const veld = renderProfiel()
    expect(document.title).toBe('Profiel — Digipot')
    expect(knop('Opslaan →')).toBeDisabled()
    fireEvent.change(veld, { target: { value: '  Jan​  ' } })
    fireEvent.click(knop('Opslaan →'))
    expect(localStorage.getItem('digipot_profiel_naam')).toBe('Jan')
    expect(veld).toHaveValue('Jan')
    expect(knop('✓ Opgeslagen!')).toBeInTheDocument()
    expect(logMelding).toHaveBeenCalledWith('succes_profielnaam_opgeslagen', { component: 'PaginaProfiel' })
  })

  it('PR-01b: alleen spaties → foutmelding, niets opgeslagen; te lang → foutmelding', () => {
    localStorage.setItem('digipot_profiel_naam', 'Jan')
    const veld = renderProfiel()
    fireEvent.change(veld, { target: { value: '   ' } })
    fireEvent.submit(veld.closest('form'))
    const melding = screen.getByRole('alert')
    expect(melding).toHaveTextContent('Vul een naam in of gebruik "Naam verwijderen" om je naam te wissen.')
    expect(veld).toHaveAttribute('aria-describedby', melding.id)
    expect(localStorage.getItem('digipot_profiel_naam')).toBe('Jan')
    fireEvent.change(veld, { target: { value: 'x'.repeat(31) } })
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.submit(veld.closest('form'))
    expect(screen.getByRole('alert')).toHaveTextContent('Je naam mag maximaal 30 tekens zijn.')
    expect(localStorage.getItem('digipot_profiel_naam')).toBe('Jan')
  })

  it('PR-01c: naam verwijderen → leeg, uit localStorage, knop weg', () => {
    localStorage.setItem('digipot_profiel_naam', 'Jan')
    const veld = renderProfiel()
    expect(veld).toHaveValue('Jan')
    fireEvent.click(knop('Naam verwijderen'))
    expect(veld).toHaveValue('')
    expect(localStorage.getItem('digipot_profiel_naam')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Naam verwijderen' })).toBeNull()
  })

  it('PR-02: tekstgrootte via klik en pijltjes → opgeslagen, toegepast, één radio aangevinkt', () => {
    renderProfiel()
    const groep = screen.getByRole('radiogroup', { name: 'Tekstgrootte kiezen' })
    const radio = naam => within(groep).getByRole('radio', { name: new RegExp(`^A ?${naam}$`) })
    expect(radio('Normaal')).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(radio('Groot'))
    expect(localStorage.getItem('digipot_tekstgrootte')).toBe('groot')
    expect(document.documentElement).toHaveAttribute('data-tekstgrootte', 'groot')
    fireEvent.keyDown(radio('Groot'), { key: 'ArrowRight' })
    expect(localStorage.getItem('digipot_tekstgrootte')).toBe('extra-groot')
    expect(radio('Extra groot')).toHaveFocus()
    fireEvent.keyDown(radio('Extra groot'), { key: 'ArrowDown' }) // rondgaan naar het begin
    expect(localStorage.getItem('digipot_tekstgrootte')).toBe('normaal')
    fireEvent.keyDown(radio('Normaal'), { key: 'ArrowUp' })
    expect(localStorage.getItem('digipot_tekstgrootte')).toBe('extra-groot')
    fireEvent.keyDown(radio('Extra groot'), { key: 'a' })
    expect(localStorage.getItem('digipot_tekstgrootte')).toBe('extra-groot')
    expect(within(groep).getAllByRole('radio').filter(r => r.getAttribute('aria-checked') === 'true')).toHaveLength(1)
  })
})
