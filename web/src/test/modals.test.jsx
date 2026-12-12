/**
 * Modals Storten/Inleggen en Deelnemer — echte render-tests (TO 9.33)
 *
 * Rendert de échte ModalTransactie en ModalDeelnemen. Vervangt de kopie-tests
 * modalTransactie.saldo.regressie (18) en modalDeelnemen.naambotsing.regressie (23).
 * De dubbele-submit-guards blijven in modal*.dubbelSubmit.regressie.test.jsx.
 *
 *   MT-*  ModalTransactie (scherm Storten/Inleggen, betaling registreren)
 *   MD-*  ModalDeelnemen (scherm Deelnemer)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { formatBedrag } from '@digipot/shared/formatBedrag'

vi.mock('../utils/logMelding', () => ({ logMelding: vi.fn() }))
vi.mock('../utils/logFout', () => ({ logFout: vi.fn(() => 'Er ging iets mis.') }))
vi.mock('../utils/formulierBuffer', () => ({ slaagFormulierOp: vi.fn(), wisFormulier: vi.fn() }))

const { logMelding } = await import('../utils/logMelding')
const { logFout } = await import('../utils/logFout')
const { slaagFormulierOp, wisFormulier } = await import('../utils/formulierBuffer')
const { default: ModalTransactie } = await import('../components/ModalTransactie')
const { default: ModalDeelnemen } = await import('../components/ModalDeelnemen')

const bedrag = (n, valuta = 'EUR') => formatBedrag(n, valuta).replace(/\s+/g, ' ')

beforeEach(() => vi.clearAllMocks())

// ── ModalTransactie ─────────────────────────────────────────────────────────
function renderTransactie(props = {}) {
  const onBevestig = props.onBevestig ?? vi.fn().mockResolvedValue()
  const onAnnuleer = vi.fn()
  render(<ModalTransactie type="betaling" potSaldo={25} potjeId="p1" onBevestig={onBevestig} onAnnuleer={onAnnuleer} {...props} />)
  const veld = screen.getByLabelText(props.type === 'storting' ? 'Bedrag' : 'Betaald bedrag')
  const typ = waarde => fireEvent.change(veld, { target: { value: waarde } })
  const verstuur = () => fireEvent.submit(veld.closest('form'))
  return { onBevestig, onAnnuleer, veld, typ, verstuur }
}

describe('ModalTransactie — weergave', () => {
  it('MT-01: betaling toont beschikbaar saldo en "Bevestig <bedrag>"; storting niet', () => {
    const { typ } = renderTransactie()
    expect(screen.getByRole('heading', { name: 'Betaling registreren' })).toBeInTheDocument()
    expect(screen.getByText(/Beschikbaar saldo/)).toHaveTextContent(bedrag(25))
    expect(screen.getByRole('button', { name: 'Bevestigen' })).toBeDisabled()
    typ('12,5')
    expect(screen.getByRole('button', { name: `Bevestig ${formatBedrag(12.5, 'EUR')}` })).toBeEnabled()
  })

  it('MT-02: storting — titel, geen saldo-hint, knop "Storten <bedrag>", saldo telt niet', () => {
    const { typ } = renderTransactie({ type: 'storting', potSaldo: 0 })
    expect(screen.getByRole('heading', { name: 'Storting toevoegen' })).toBeInTheDocument()
    expect(screen.queryByText(/Beschikbaar saldo/)).toBeNull()
    typ('50')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: `Storten ${formatBedrag(50, 'EUR')}` })).toBeEnabled()
  })

  it('MT-03: afgemeld → melding, veld en knop uit, geen saldo-hint', () => {
    const { veld } = renderTransactie({ ikBenActief: false })
    expect(screen.getByText('Je hebt je afgemeld en kunt geen transacties meer invoeren.')).toBeInTheDocument()
    expect(veld).toBeDisabled()
    expect(screen.queryByText(/Beschikbaar saldo/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Bevestigen' })).toBeDisabled()
  })
})

describe('ModalTransactie — validatie tijdens typen', () => {
  it('MT-04: betaling boven saldo → direct "Maximaal beschikbaar", gekoppeld aan het veld; precies saldo mag', () => {
    const { typ, veld } = renderTransactie({ potSaldo: 0.01 })
    typ('0,02')
    const melding = screen.getByRole('alert')
    expect(melding).toHaveTextContent(`Maximaal beschikbaar: ${bedrag(0.01)}.`)
    expect(veld).toHaveAttribute('aria-invalid', 'true')
    expect(veld).toHaveAttribute('aria-describedby', melding.id)
    typ('0,01')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(veld).not.toHaveAttribute('aria-invalid')
  })

  it('MT-05: boven € 999,99 → foutmelding en knop uit; meer dan 2 decimalen worden afgekapt', () => {
    const { typ, veld } = renderTransactie({ type: 'storting' })
    typ('1000')
    expect(screen.getByRole('alert')).toHaveTextContent('999,99')
    expect(screen.getByRole('button', { name: 'Bevestigen' })).toBeDisabled()
    typ('12,345')
    expect(veld).toHaveValue('12,34')
  })

  it('MT-06: potsaldo 0 → elke betaling geeft direct een melding', () => {
    const { typ } = renderTransactie({ potSaldo: 0 })
    typ('1')
    expect(screen.getByRole('alert')).toHaveTextContent(`Maximaal beschikbaar: ${bedrag(0)}.`)
  })
})

describe('ModalTransactie — versturen', () => {
  it('MT-07: geldig → onBevestig(type, getal), buffer gewist, geen fout', async () => {
    const { typ, verstuur, onBevestig } = renderTransactie()
    typ('12,50')
    verstuur()
    await waitFor(() => expect(onBevestig).toHaveBeenCalledWith('betaling', 12.5))
    await waitFor(() => expect(wisFormulier).toHaveBeenCalledWith('digipot:betaling:p1'))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('MT-08: boven saldo versturen → saldo-melding, onBevestig niet aangeroepen', () => {
    const { typ, verstuur, onBevestig } = renderTransactie({ potSaldo: 5 })
    typ('6')
    verstuur()
    expect(screen.getByRole('alert')).toHaveTextContent(`Het potje heeft niet genoeg saldo. Maximaal beschikbaar: ${bedrag(5)}.`)
    expect(onBevestig).not.toHaveBeenCalled()
  })

  it('MT-09: leeg versturen → "Voer een bedrag in"', () => {
    const { verstuur, onBevestig } = renderTransactie()
    verstuur()
    expect(screen.getByRole('alert')).toHaveTextContent('Voer een bedrag in van minimaal €0,01.')
    expect(onBevestig).not.toHaveBeenCalled()
  })

  it.each([
    ['SALDO_TE_LAAG:7.50', `Het potje heeft niet genoeg saldo. Maximaal beschikbaar: ${bedrag(7.5)}.`, 'fout_gebruiker_saldo_te_laag'],
    ['NIET_ACTIEF', 'Je hebt je afgemeld en kunt geen transacties meer invoeren.', 'fout_gebruiker_niet_actief'],
    ['DEELNEMER_ONTBREEKT', 'Er is iets misgegaan. Ververs de pagina en probeer opnieuw.', 'fout_gebruiker_deelnemer_ontbreekt'],
  ])('MT-10: serverfout %s → eigen melding + logMelding, niet naar logFout', async (code, tekst, event) => {
    const { typ, verstuur } = renderTransactie({ onBevestig: vi.fn().mockRejectedValue(new Error(code)) })
    typ('5')
    verstuur()
    expect(await screen.findByRole('alert')).toHaveTextContent(tekst)
    expect(logMelding).toHaveBeenCalledWith(event, { component: 'ModalTransactie', actie: 'betaling' })
    expect(logFout).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: `Bevestig ${formatBedrag(5, 'EUR')}` })).toBeEnabled()
  })

  it.each(['REQUEST_TIMEOUT', 'fetch failed', 'NetworkError when attempting'])(
    'MT-11: netwerkfout "%s" → bedrag bewaard voor herstel + melding via logFout', async (bericht) => {
      const err = new Error(bericht)
      const { typ, verstuur } = renderTransactie({ onBevestig: vi.fn().mockRejectedValue(err) })
      typ('5')
      verstuur()
      expect(await screen.findByRole('alert')).toHaveTextContent('Er ging iets mis.')
      expect(slaagFormulierOp).toHaveBeenCalledWith('digipot:betaling:p1', { bedrag: 5, type: 'betaling' })
      expect(logFout).toHaveBeenCalledWith(err, { component: 'ModalTransactie', actie: 'betaling' })
    })

  it('MT-12: andere fout → logFout, maar niets bewaard', async () => {
    const { typ, verstuur } = renderTransactie({ onBevestig: vi.fn().mockRejectedValue(new Error('onbekend')) })
    typ('5')
    verstuur()
    expect(await screen.findByRole('alert')).toHaveTextContent('Er ging iets mis.')
    expect(slaagFormulierOp).not.toHaveBeenCalled()
  })

  it('MT-13: tijdens versturen → "Betaling registreren…" en uitgeschakeld', async () => {
    let klaar
    const { typ, verstuur } = renderTransactie({ onBevestig: vi.fn(() => new Promise(r => { klaar = r })) })
    typ('5')
    verstuur()
    expect(await screen.findByRole('button', { name: 'Betaling registreren…' })).toBeDisabled()
    klaar()
    await waitFor(() => expect(screen.getByRole('button', { name: `Bevestig ${formatBedrag(5, 'EUR')}` })).toBeEnabled())
  })

  it('MT-14: annuleren via knop, overlay, Escape en vegen; klik in paneel niet', () => {
    const { onAnnuleer } = renderTransactie()
    const dialoog = screen.getByRole('dialog')
    fireEvent.click(dialoog.querySelector('.modal-panel'))
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }))
    fireEvent.click(dialoog)
    fireEvent.keyDown(document, { key: 'Escape' })
    const handle = dialoog.querySelector('.modal-handle')
    fireEvent.touchStart(handle, { touches: [{ clientY: 0 }] })
    fireEvent.touchEnd(handle, { changedTouches: [{ clientY: 60 }] })
    expect(onAnnuleer).toHaveBeenCalledTimes(3)
    fireEvent.touchStart(handle, { touches: [{ clientY: 0 }] })
    fireEvent.touchEnd(handle, { changedTouches: [{ clientY: 61 }] })
    expect(onAnnuleer).toHaveBeenCalledTimes(4)
  })
})

// ── ModalDeelnemen ──────────────────────────────────────────────────────────
function renderDeelnemen(props = {}) {
  const onDeelnemen = props.onDeelnemen ?? vi.fn().mockResolvedValue()
  render(<ModalDeelnemen potjeNaam="Vrijmibo" deelnemers={[{ naam: 'Jan' }]} onDeelnemen={onDeelnemen} {...props} />)
  const veld = screen.getByLabelText('Jouw naam')
  return { onDeelnemen, veld, typ: v => fireEvent.change(veld, { target: { value: v } }), verstuur: () => fireEvent.submit(veld.closest('form')) }
}

describe('ModalDeelnemen', () => {
  it('MD-01: titel met potjenaam; zonder profielnaam focus op het veld, geen annuleerknop', () => {
    const { veld } = renderDeelnemen()
    expect(screen.getByRole('heading', { name: 'Meedoen aan Vrijmibo' })).toBeInTheDocument()
    expect(veld).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Annuleren' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Meedoen →' })).toBeDisabled()
  })

  it('MD-02: met profielnaam → ingevuld, hint, focus op Meedoen', () => {
    const { veld } = renderDeelnemen({ profielNaam: 'Piet' })
    expect(veld).toHaveValue('Piet')
    expect(screen.getByText('Uit je profiel. Je kunt de naam aanpassen.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Meedoen →' })).toHaveFocus()
    expect(screen.getByText('4/30')).toBeInTheDocument()
  })

  it.each(['Jan', 'jan', ' JAN '])('MD-03: bezette naam "%s" (hoofdletterongevoelig) → melding, niet meedoen', (naam) => {
    const { typ, verstuur, onDeelnemen, veld } = renderDeelnemen({ profielNaam: 'x' })
    typ(naam)
    verstuur()
    const melding = screen.getByRole('alert')
    expect(melding).toHaveTextContent('Deze naam is al bezet in dit potje. Kies een andere naam.')
    expect(veld).toHaveAttribute('aria-describedby', melding.id)
    expect(screen.queryByText('Uit je profiel. Je kunt de naam aanpassen.')).toBeNull()
    expect(onDeelnemen).not.toHaveBeenCalled()
    expect(logMelding).toHaveBeenCalledWith('fout_validatie_deelnemen', expect.objectContaining({ component: 'ModalDeelnemen' }))
  })

  it('MD-04: typen wist de melding', () => {
    const { typ, verstuur } = renderDeelnemen()
    typ('Jan'); verstuur()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    typ('Jans')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('MD-05: potje vol (20) → melding', () => {
    const vol = Array.from({ length: 20 }, (_, i) => ({ naam: `D${i}` }))
    const { typ, verstuur, onDeelnemen } = renderDeelnemen({ deelnemers: vol })
    typ('Nieuw'); verstuur()
    expect(screen.getByRole('alert')).toHaveTextContent('Dit potje heeft het maximum van 20 deelnemers bereikt.')
    expect(onDeelnemen).not.toHaveBeenCalled()
  })

  it('MD-06: vrije naam → onDeelnemen met opgeschoonde naam; tijdens laden "Bezig…"', async () => {
    let klaar
    const onDeelnemen = vi.fn(() => new Promise(r => { klaar = r }))
    const { typ, verstuur } = renderDeelnemen({ onDeelnemen })
    typ('  Piet  ')
    verstuur()
    expect(onDeelnemen).toHaveBeenCalledWith('Piet')
    expect(await screen.findByRole('button', { name: 'Bezig…' })).toBeDisabled()
    klaar()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Meedoen →' })).toBeEnabled())
  })

  it('MD-07: serverfout (bijv. naam net bezet) → melding via logFout', async () => {
    const err = new Error('duplicate key')
    const { typ, verstuur } = renderDeelnemen({ onDeelnemen: vi.fn().mockRejectedValue(err) })
    typ('Piet'); verstuur()
    expect(await screen.findByRole('alert')).toHaveTextContent('Er ging iets mis.')
    expect(logFout).toHaveBeenCalledWith(err, { component: 'ModalDeelnemen', actie: 'deelnemen' })
  })

  it('MD-08: terugkerende deelnemer (onAnnuleer) → annuleerknop en Escape sluiten', () => {
    const onAnnuleer = vi.fn()
    renderDeelnemen({ onAnnuleer })
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onAnnuleer).toHaveBeenCalledTimes(2)
  })
})
