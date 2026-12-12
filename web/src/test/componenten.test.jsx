/**
 * Componenten — echte render-tests (TO 9.33)
 *
 * Rendert de échte componenten met @testing-library/react. Vervangt de
 * kopie-tests deelnemerRij.regressie (14), deelnemerDetailSheet.valuta.regressie (8),
 * errorBoundary.regressie (10) en modalAfmelden.saldocheck.standaardValuta.regressie (12)
 * die een kopie van de logica testten (mutation score van deze componenten: 0%).
 *
 *   DR-*  DeelnemerRij      (Overzicht, deelnemerstabel)
 *   DS-*  DeelnemerDetailSheet
 *   EB-*  ErrorBoundary
 *   MA-*  ModalAfmelden
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { formatBedrag } from '@digipot/shared/formatBedrag'

vi.mock('@sentry/react', () => ({ captureException: vi.fn() }))
vi.mock('../utils/logMelding', () => ({ logMelding: vi.fn() }))
vi.mock('../utils/logFout', () => ({ logFout: vi.fn(() => 'Afmelden lukte niet.') }))

const Sentry = await import('@sentry/react')
const { logMelding } = await import('../utils/logMelding')
const { logFout } = await import('../utils/logFout')
const { default: DeelnemerRij } = await import('../components/DeelnemerRij')
const { default: DeelnemerDetailSheet } = await import('../components/DeelnemerDetailSheet')
const { default: ErrorBoundary } = await import('../components/ErrorBoundary')
const { default: ModalAfmelden } = await import('../components/ModalAfmelden')

beforeEach(() => vi.clearAllMocks())

// toHaveTextContent normaliseert witruimte (ook de harde spatie in "€ 10,00"); de verwachting dus ook.
const bedrag = (n, valuta = 'EUR') => formatBedrag(n, valuta).replace(/\s+/g, ' ')
const normaal = tekst => tekst.replace(/\s+/g, ' ')

// ── DeelnemerRij ────────────────────────────────────────────────────────────
function renderRij(props) {
  const onClick = vi.fn()
  render(
    <table><tbody>
      <DeelnemerRij deelnemer={{ id: 'd1', naam: 'Jan', actief: true }} saldi={{ gestort: 20, betaald: 7.5 }}
        isIkzelf={false} onClick={onClick} {...props} />
    </tbody></table>
  )
  return { onClick, rij: screen.getByRole('button') }
}

describe('DeelnemerRij', () => {
  it('DR-01: actieve deelnemer — naam, bedragen, toegankelijke naam = zichtbare tekst (WCAG 2.5.3)', () => {
    const { rij } = renderRij()
    expect(rij).toHaveAccessibleName(/^Details van Jan /)
    expect(rij).not.toHaveAttribute('aria-label')
    expect(rij).toHaveTextContent('Jan')
    expect(rij).not.toHaveTextContent('(jij)')
    expect(rij).not.toHaveTextContent('Afgemeld')
    expect(rij).not.toHaveClass('deelnemer-rij--afgemeld')
    const cellen = within(rij).getAllByRole('cell')
    expect(cellen[1]).toHaveTextContent(bedrag(20, 'EUR'))
    expect(cellen[2]).toHaveTextContent(bedrag(7.5, 'EUR'))
    expect(cellen[2]).toHaveClass('deelnemer-rij__betaald-cel--actief')
  })

  it('DR-02: afgemelde deelnemer — badge, klasse en "Afgemeld" in de toegankelijke naam', () => {
    const { rij } = renderRij({ deelnemer: { id: 'd1', naam: 'Jan', actief: false } })
    expect(rij).toHaveAccessibleName(/^Details van Jan Afgemeld /)
    expect(rij).toHaveClass('deelnemer-rij--afgemeld')
    expect(within(rij).getByText('Afgemeld')).toBeInTheDocument()
  })

  it('DR-03: eigen deelnemer krijgt "(jij)"', () => {
    const { rij } = renderRij({ isIkzelf: true })
    expect(within(rij).getByText('Jan (jij)')).toBeInTheDocument()
  })

  it('DR-04: zonder saldi of betaling → € 0,00 en geen "actief"-markering', () => {
    const { rij } = renderRij({ saldi: undefined })
    const cellen = within(rij).getAllByRole('cell')
    expect(cellen[1]).toHaveTextContent(bedrag(0, 'EUR'))
    expect(cellen[2]).toHaveTextContent(bedrag(0, 'EUR'))
    expect(cellen[2]).not.toHaveClass('deelnemer-rij__betaald-cel--actief')
  })

  it('DR-05: valuta wordt doorgegeven', () => {
    const { rij } = renderRij({ valuta: 'USD' })
    expect(within(rij).getAllByRole('cell')[1]).toHaveTextContent(bedrag(20, 'USD'))
  })

  it('DR-06: klik, Enter en spatie openen de details; andere toetsen niet (WCAG 2.1.1)', () => {
    const { rij, onClick } = renderRij()
    fireEvent.click(rij)
    fireEvent.keyDown(rij, { key: 'Enter' })
    const spatie = fireEvent.keyDown(rij, { key: ' ' })
    fireEvent.keyDown(rij, { key: 'a' })
    expect(onClick).toHaveBeenCalledTimes(3)
    expect(spatie).toBe(false) // preventDefault: pagina scrolt niet
  })
})

// ── DeelnemerDetailSheet ────────────────────────────────────────────────────
const tx = (id, deelnemer_id, type, bedrag, uur) =>
  ({ id, deelnemer_id, type, bedrag, aangemaakt_op: new Date(2026, 11, 12, uur).toISOString() })

describe('DeelnemerDetailSheet', () => {
  const transacties = [
    tx('t2', 'd1', 'storting', 15, 12),
    tx('t1', 'd1', 'storting', '10.00', 10),
    tx('t3', 'd1', 'betaling', 7.5, 11),
    tx('t4', 'd2', 'storting', 99, 10),
  ]

  it('DS-01: totalen alleen van deze deelnemer (stringbedragen meegeteld)', () => {
    render(<DeelnemerDetailSheet deelnemer={{ id: 'd1', naam: 'Jan' }} transacties={transacties} onSluiten={vi.fn()} />)
    const dialoog = screen.getByRole('dialog', { name: 'Jan' })
    const totalen = dialoog.querySelector('.detail-totalen')
    expect(totalen).toHaveTextContent(bedrag(25, 'EUR'))
    expect(totalen).toHaveTextContent(bedrag(7.5, 'EUR'))
    expect(dialoog).not.toHaveTextContent(bedrag(99, 'EUR'))
  })

  it('DS-02: stortingen op tijd gesorteerd, betalingen met minteken', () => {
    render(<DeelnemerDetailSheet deelnemer={{ id: 'd1', naam: 'Jan' }} transacties={transacties} onSluiten={vi.fn()} />)
    const [stortSectie, betaalSectie] = screen.getByRole('dialog').querySelectorAll('.detail-sectie')
    const bedragen = [...stortSectie.querySelectorAll('.detail-transactie-rij__bedrag')].map(e => normaal(e.textContent))
    expect(bedragen).toEqual([`+${bedrag(10, 'EUR')}`, `+${bedrag(15, 'EUR')}`])
    expect(betaalSectie).toHaveTextContent(`-${bedrag(7.5, 'EUR')}`)
  })

  it('DS-03: valuta wordt gebruikt (USD)', () => {
    render(<DeelnemerDetailSheet deelnemer={{ id: 'd1', naam: 'Jan' }} transacties={transacties} onSluiten={vi.fn()} valuta="USD" />)
    expect(screen.getByRole('dialog')).toHaveTextContent(bedrag(25, 'USD'))
  })

  it('DS-04: zonder transacties → "Nog geen transacties." en € 0,00; afgemeld-badge', () => {
    render(<DeelnemerDetailSheet deelnemer={{ id: 'd3', naam: 'Kees', actief: false }} transacties={transacties} onSluiten={vi.fn()} />)
    const dialoog = screen.getByRole('dialog')
    expect(dialoog).toHaveTextContent('Nog geen transacties.')
    expect(dialoog).toHaveTextContent('Afgemeld')
    expect(dialoog.querySelectorAll('.detail-sectie')).toHaveLength(0)
  })

  it('DS-05: sluiten via kruisje, knop, overlay en Escape; klik in het paneel sluit niet', () => {
    const onSluiten = vi.fn()
    render(<DeelnemerDetailSheet deelnemer={{ id: 'd1', naam: 'Jan' }} transacties={[]} onSluiten={onSluiten} />)
    const dialoog = screen.getByRole('dialog')
    expect(screen.getAllByRole('button', { name: 'Sluiten' })[0]).toHaveFocus()
    fireEvent.click(dialoog.querySelector('.detail-panel'))
    expect(onSluiten).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('button', { name: 'Sluiten' })[0])
    fireEvent.click(screen.getAllByRole('button', { name: 'Sluiten' })[1])
    fireEvent.click(dialoog)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onSluiten).toHaveBeenCalledTimes(4)
  })
})

// ── ErrorBoundary ───────────────────────────────────────────────────────────
function Bom({ fout }) { throw fout }

describe('ErrorBoundary', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })

  it('EB-01: zonder fout → children, titel ongewijzigd', () => {
    document.title = 'Digipot'
    render(<ErrorBoundary><p>Inhoud</p></ErrorBoundary>)
    expect(screen.getByText('Inhoud')).toBeInTheDocument()
    expect(document.title).toBe('Digipot')
  })

  it('EB-02: crash in een child → foutscherm, titel aangepast, Sentry + melding', () => {
    const fout = new TypeError('kapot')
    render(<ErrorBoundary><Bom fout={fout} /></ErrorBoundary>)
    expect(screen.getByRole('heading', { name: 'Er ging iets mis' })).toBeInTheDocument()
    expect(document.title).toBe('Er ging iets mis — Digipot')
    expect(Sentry.captureException).toHaveBeenCalledWith(fout, expect.objectContaining({
      contexts: { react: { componentStack: expect.any(String) } },
    }))
    expect(logMelding).toHaveBeenCalledWith('fout_technisch_crash', { component: 'ErrorBoundary' })
  })

  it('EB-03: foutbericht uit de fout, of "Onbekende fout" zonder bericht', () => {
    expect(ErrorBoundary.getDerivedStateFromError(new RangeError('x'))).toEqual({ heeftFout: true, foutBericht: 'x' })
    expect(ErrorBoundary.getDerivedStateFromError(null)).toEqual({ heeftFout: true, foutBericht: 'Onbekende fout' })
  })

  it('EB-04: knoppen verversen de pagina en gaan naar home', () => {
    const locatie = { reload: vi.fn(), href: '/potje/x' }
    vi.stubGlobal('location', locatie)
    const origineel = window.location
    Object.defineProperty(window, 'location', { value: locatie, configurable: true })
    try {
      render(<ErrorBoundary><Bom fout={new Error('x')} /></ErrorBoundary>)
      fireEvent.click(screen.getByRole('button', { name: /Ververs de pagina/ }))
      expect(locatie.reload).toHaveBeenCalledTimes(1)
      fireEvent.click(screen.getByRole('button', { name: /Terug naar home/ }))
      expect(locatie.href).toBe('/')
    } finally {
      Object.defineProperty(window, 'location', { value: origineel, configurable: true })
      vi.unstubAllGlobals()
    }
  })
})

// ── ModalAfmelden ───────────────────────────────────────────────────────────
describe('ModalAfmelden', () => {
  it('MA-01: standaard 3 gevolgen, geen sluit-waarschuwing, geen achtergelaten bedrag; focus op afmelden', () => {
    render(<ModalAfmelden onBevestig={vi.fn()} onAnnuleer={vi.fn()} />)
    const dialoog = screen.getByRole('dialog', { name: 'Afmelden?' })
    expect(within(dialoog).getAllByRole('listitem')).toHaveLength(3)
    expect(dialoog).not.toHaveTextContent('Het potje wordt direct afgesloten')
    expect(screen.queryByRole('note')).toBeNull()
    expect(screen.getByRole('button', { name: 'Ja, meld me af' })).toHaveFocus()
  })

  it('MA-02: laatste actieve deelnemer → vierde punt: potje wordt direct afgesloten', () => {
    render(<ModalAfmelden isLaatsteActieve onBevestig={vi.fn()} onAnnuleer={vi.fn()} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByRole('dialog')).toHaveTextContent('Het potje wordt direct afgesloten')
  })

  it('MA-03: achtergelaten bedrag > 0 → melding met bedrag; 0 of null → geen melding', () => {
    const { rerender } = render(<ModalAfmelden achtergelatenBedrag={12.5} onBevestig={vi.fn()} onAnnuleer={vi.fn()} />)
    expect(screen.getByRole('note')).toHaveTextContent(normaal(`~${(12.5).toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' })}`))
    rerender(<ModalAfmelden achtergelatenBedrag={0} onBevestig={vi.fn()} onAnnuleer={vi.fn()} />)
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('MA-04: bevestigen → "Bezig…" en uitgeschakeld tot klaar, geen fout', async () => {
    let klaar
    const onBevestig = vi.fn(() => new Promise(r => { klaar = r }))
    render(<ModalAfmelden onBevestig={onBevestig} onAnnuleer={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ja, meld me af' }))
    const knop = screen.getByRole('button', { name: 'Bezig…' })
    expect(knop).toBeDisabled()
    klaar()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ja, meld me af' })).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(onBevestig).toHaveBeenCalledTimes(1)
  })

  it('MA-05: afmelden faalt → foutmelding via logFout, gekoppeld aan de knop, knop weer bruikbaar', async () => {
    const err = new Error('NIET_GESTORT')
    render(<ModalAfmelden onBevestig={vi.fn().mockRejectedValue(err)} onAnnuleer={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ja, meld me af' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Afmelden lukte niet.')
    expect(logFout).toHaveBeenCalledWith(err, { component: 'ModalAfmelden', actie: 'afmelden' })
    const knop = screen.getByRole('button', { name: 'Ja, meld me af' })
    expect(knop).toBeEnabled()
    expect(knop).toHaveAttribute('aria-describedby', 'modal-afmelden-fout')
  })

  it('MA-06: annuleren via knop, overlay, Escape en omlaag vegen (> 60 px); klein vegen niet', () => {
    const onAnnuleer = vi.fn()
    render(<ModalAfmelden onBevestig={vi.fn()} onAnnuleer={onAnnuleer} />)
    const dialoog = screen.getByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }))
    fireEvent.click(dialoog)
    fireEvent.click(dialoog.querySelector('.modal-panel'))
    fireEvent.keyDown(document, { key: 'Escape' })
    const handle = dialoog.querySelector('.modal-handle')
    fireEvent.touchStart(handle, { touches: [{ clientY: 100 }] })
    fireEvent.touchEnd(handle, { changedTouches: [{ clientY: 150 }] })
    expect(onAnnuleer).toHaveBeenCalledTimes(3)
    fireEvent.touchStart(handle, { touches: [{ clientY: 100 }] })
    fireEvent.touchEnd(handle, { changedTouches: [{ clientY: 161 }] })
    fireEvent.touchEnd(handle, { changedTouches: [{ clientY: 400 }] }) // zonder start: niets
    expect(onAnnuleer).toHaveBeenCalledTimes(4)
  })
})
