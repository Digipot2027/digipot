/**
 * Eindafrekening (web) — echte render-test (TO 9.33)
 *
 * Rendert PaginaEindafrekening met de échte rekenmodules. Vervangt de kopie-tests
 * paginaEindafrekening.regressie (11, gedateerde kopie van de sluittekst) en het
 * openTikkie-deel van paginaNieuwPotje.uuid.tikkieFallback.regressie.
 *
 *   EA-01  referentiescenario A (CLAUDE.md): totalen, verrekening per deelnemer, status
 *   EA-02  vereffening: 3 overboekingen, wie → wie, bedragen, Tikkie-labels
 *   EA-03  sluitregel: handmatig (met naam en tijd) of automatisch; onbekende sluiter = automatisch
 *   EA-04  alles vereffend → geen vereffening, wel "Alles vereffend"
 *   EA-05  details per deelnemer open/dicht (aria-expanded/-controls), transacties gesorteerd
 *   EA-06  afgemelde deelnemer: badge; valuta USD
 *   EA-07  openTikkie: Tikkie-app opent (pagina verborgen) → geen fallback; anders tikkie.me na 1,5 s
 *   EA-08  knoppen Nieuw potje / Naar instellingen / tandwiel
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { formatBedrag } from '@digipot/shared/formatBedrag'
import PaginaEindafrekening from '../pages/PaginaEindafrekening'

const bedrag = (n, valuta = 'EUR') => formatBedrag(n, valuta).replace(/\s+/g, ' ')
const t = (uur, min = 0) => new Date(2026, 11, 12, uur, min).toISOString()
const SLUIT = t(23, 15)

const deelnemers = [
  { id: 'a', naam: 'Alice', actief: true, aangemaakt_op: t(18) },
  { id: 'b', naam: 'Bob', actief: true, aangemaakt_op: t(18) },
  { id: 'c', naam: 'Charlie', actief: true, aangemaakt_op: t(18) },
  { id: 'd', naam: 'David', actief: true, aangemaakt_op: t(18) },
]
let n = 0
const tx = (deelnemer_id, type, b, uur) => ({ id: `t${++n}`, deelnemer_id, type, bedrag: b, aangemaakt_op: t(uur) })
// Scenario A: ingelegd 25/35/45/55, betaald 36/20/20/36.
const scenarioA = [
  tx('a', 'storting', 25, 19), tx('b', 'storting', 35, 19), tx('c', 'storting', 45, 19), tx('d', 'storting', 55, 19),
  tx('a', 'betaling', 20, 21), tx('a', 'betaling', 16, 20), tx('b', 'betaling', 20, 20),
  tx('c', 'betaling', 20, 20), tx('d', 'betaling', 36, 20),
]

function renderPagina({ potje = {}, dn = deelnemers, txs = scenarioA } = {}) {
  const p = { id: 'p1', naam: 'Vrijmibo', status: 'gesloten', gesloten_op: SLUIT, gesloten_door: 'b', ...potje }
  return render(
    <MemoryRouter initialEntries={['/potje/p1']}>
      <Routes>
        <Route path="/potje/p1" element={<PaginaEindafrekening potje={p} deelnemers={dn} transacties={txs} />} />
        <Route path="/" element={<p>Aanmaken</p>} />
        <Route path="/instellingen" element={<p>Instellingen</p>} />
      </Routes>
    </MemoryRouter>
  )
}

const blokVan = naam => screen.getByText(naam, { selector: 'strong.ea-deelnemer__naam' }).closest('.ea-deelnemer')

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('Eindafrekening — bedragen', () => {
  it('EA-01: scenario A — totalen en verrekening per deelnemer', () => {
    renderPagina()
    expect(screen.getByText('Totaal in de pot gestort').nextSibling).toHaveTextContent(bedrag(160))
    expect(screen.getByText('Totaal uitgegeven').nextSibling).toHaveTextContent(bedrag(112))
    const verwacht = { Alice: '+' + bedrag(18.5), Bob: '-' + bedrag(4.5), Charlie: '-' + bedrag(11.5), David: '-' + bedrag(2.5) }
    for (const [naam, v] of Object.entries(verwacht)) {
      const blok = blokVan(naam)
      expect(blok.querySelector('.ea-deelnemer__bedrag')).toHaveTextContent(v)
      expect(blok).toHaveTextContent(v.startsWith('+') ? 'Ontvangt geld terug' : 'Moet bijbetalen')
    }
    expect(blokVan('Alice')).toHaveTextContent(`Betaald: ${bedrag(36)}`)
    expect(blokVan('Alice')).toHaveTextContent(`In de pot: ${bedrag(25)}`)
  })

  it('EA-02: vereffening — 3 overboekingen naar Alice, grootste eerst, met Tikkie-label', () => {
    renderPagina()
    expect(screen.getByText('3 overboekingen om alles te vereffenen')).toBeInTheDocument()
    const rijen = [...document.querySelectorAll('.vereffening-rij')]
    expect(rijen.map(r => r.querySelector('.vereffening-rij__namen').textContent)).toEqual(['Charlie→Alice', 'Bob→Alice', 'David→Alice'])
    expect(rijen[0].querySelector('.vereffening-rij__bedrag')).toHaveTextContent(bedrag(11.5))
    expect(within(rijen[0]).getByRole('button')).toHaveAttribute('aria-label', `Alice: stuur Tikkie naar Charlie, ${formatBedrag(11.5, 'EUR')}`)
    expect(screen.queryByText('Alles vereffend')).toBeNull()
  })

  it('EA-04: één overboeking → enkelvoud; alles gelijk → "Alles vereffend"', () => {
    const twee = deelnemers.slice(0, 2)
    const { unmount } = renderPagina({ dn: twee, txs: [tx('a', 'storting', 10, 19), tx('b', 'storting', 10, 19), tx('a', 'betaling', 20, 20)] })
    expect(screen.getByText('Eén overboeking om alles te vereffenen')).toBeInTheDocument()
    unmount()
    renderPagina({ dn: twee, txs: [tx('a', 'storting', 10, 19), tx('b', 'storting', 10, 19), tx('a', 'betaling', 10, 20), tx('b', 'betaling', 10, 20)] })
    expect(screen.getByText('Alles vereffend')).toBeInTheDocument()
    expect(screen.queryByText('Vereffening')).toBeNull()
    expect(blokVan('Alice').querySelector('.ea-deelnemer__bedrag')).toHaveTextContent('+' + bedrag(0))
  })

  it('EA-06: afgemelde deelnemer krijgt badge; bedragen in de valuta van het potje', () => {
    const dn = deelnemers.map(d => d.id === 'c' ? { ...d, actief: false, afgemeld_op: t(22) } : d)
    renderPagina({ dn, potje: { valuta: 'USD' } })
    expect(within(blokVan('Charlie')).getByText('Afgemeld')).toBeInTheDocument()
    expect(within(blokVan('Alice')).queryByText('Afgemeld')).toBeNull()
    expect(screen.getByText('Totaal in de pot gestort').nextSibling).toHaveTextContent(bedrag(160, 'USD'))
  })
})

describe('Eindafrekening — sluitregel', () => {
  const datum = new Date(SLUIT).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })
  const tijd = new Date(SLUIT).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })

  it('EA-03a: handmatig gesloten → naam en tijd van de sluiter', () => {
    renderPagina()
    expect(screen.getByText(`Gesloten op ${datum} door Bob om ${tijd}.`)).toBeInTheDocument()
    expect(screen.getByText('Dit potje wordt na 7 dagen volledig verwijderd.')).toBeInTheDocument()
  })

  it('EA-03b: automatisch gesloten (gesloten_door null) of sluiter onbekend → "Automatisch gesloten"', () => {
    const { unmount } = renderPagina({ potje: { gesloten_door: null } })
    expect(screen.getByText(`Automatisch gesloten op ${datum} om ${tijd}.`)).toBeInTheDocument()
    unmount()
    renderPagina({ potje: { gesloten_door: 'onbekend-id' } })
    expect(screen.getByText(`Automatisch gesloten op ${datum} om ${tijd}.`)).toBeInTheDocument()
  })
})

describe('Eindafrekening — details en navigatie', () => {
  it('EA-05: details klappen open en dicht; transacties op tijd; één tegelijk open', () => {
    renderPagina()
    const knopAlice = blokVan('Alice').querySelector('button.ea-deelnemer__knop')
    expect(knopAlice).toHaveAttribute('aria-expanded', 'false')
    expect(knopAlice).toHaveAttribute('aria-controls', 'detail-inhoud-a')
    fireEvent.click(knopAlice)
    expect(knopAlice).toHaveAttribute('aria-expanded', 'true')
    const detail = document.getElementById('detail-inhoud-a')
    const betalingen = [...detail.querySelectorAll('.ea-detail-transactie-rij__bedrag--groen')].map(e => e.textContent.replace(/\s+/g, ' '))
    expect(betalingen).toEqual([bedrag(16), bedrag(20)])
    expect(detail).toHaveTextContent('In de pot gestort')
    fireEvent.click(blokVan('Bob').querySelector('button.ea-deelnemer__knop'))
    expect(knopAlice).toHaveAttribute('aria-expanded', 'false')
    expect(detail).toBeEmptyDOMElement()
  })

  it('EA-05b: deelnemer zonder transacties → "Geen transacties."', () => {
    renderPagina({ dn: [...deelnemers, { id: 'e', naam: 'Eva', actief: true, aangemaakt_op: t(18) }] })
    fireEvent.click(blokVan('Eva').querySelector('button.ea-deelnemer__knop'))
    expect(document.getElementById('detail-inhoud-e')).toHaveTextContent('Geen transacties.')
  })

  it('EA-08: knoppen navigeren naar Aanmaken en Instellingen', () => {
    const { unmount } = renderPagina()
    fireEvent.click(screen.getByRole('button', { name: 'Nieuw potje starten' }))
    expect(screen.getByText('Aanmaken')).toBeInTheDocument()
    unmount()
    renderPagina()
    fireEvent.click(screen.getByRole('button', { name: 'Instellingen openen' }))
    expect(screen.getByText('Instellingen')).toBeInTheDocument()
  })
})

describe('Eindafrekening — openTikkie', () => {
  function stubLocatie() {
    const locatie = { href: '' }
    const origineel = window.location
    Object.defineProperty(window, 'location', { value: locatie, configurable: true })
    return { locatie, herstel: () => Object.defineProperty(window, 'location', { value: origineel, configurable: true }) }
  }

  it('EA-07a: Tikkie-app niet geïnstalleerd (pagina blijft zichtbaar) → na 1,5 s tikkie.me', () => {
    vi.useFakeTimers()
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    renderPagina()
    const { locatie, herstel } = stubLocatie()
    try {
      fireEvent.click(screen.getByRole('button', { name: /stuur Tikkie naar Charlie/ }))
      expect(locatie.href).toBe('tikkie://')
      act(() => { vi.advanceTimersByTime(1499) })
      expect(open).not.toHaveBeenCalled()
      act(() => { vi.advanceTimersByTime(1) })
      expect(open).toHaveBeenCalledWith('https://tikkie.me', '_blank', 'noopener,noreferrer')
    } finally { herstel() }
  })

  it('EA-07b: Tikkie-app opent (pagina verborgen) → geen fallback', () => {
    vi.useFakeTimers()
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    renderPagina()
    const { herstel } = stubLocatie()
    try {
      fireEvent.click(screen.getByRole('button', { name: /stuur Tikkie naar Charlie/ }))
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      act(() => { vi.advanceTimersByTime(5000) })
      expect(open).not.toHaveBeenCalled()
    } finally {
      herstel()
      delete document.visibilityState
    }
  })
})
