/**
 * paginaNieuwPotje.naamWcag.regressie.test.jsx — traject 14 (UX/WCAG-review 2026-12-09)
 *
 * Scherm Aanmaken (web):
 *   AW-01  foutmelding heeft role="alert" en is via aria-describedby aan het veld gekoppeld (WCAG 3.3.1 / 4.1.3)
 *   AW-02  veld krijgt aria-invalid alleen zolang er een fout is
 *   AW-03  naam met onzichtbare tekens wordt opgeschoond naar de database gestuurd
 *   AW-04  knop blijft uitgeschakeld als de naam alleen uit onzichtbare tekens bestaat
 *
 * Scherm Deelnemer (web, ModalDeelnemen):
 *   AW-05  naam met onzichtbare tekens gaat opgeschoond naar onDeelnemen
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const insert = vi.fn()
vi.mock('../supabaseClient', () => ({
  supabase: { from: () => ({ insert: (rij) => insert(rij) }) },
}))
vi.mock('../utils/logMelding', () => ({ logMelding: vi.fn() }))
vi.mock('../utils/logFout', () => ({ logFout: () => 'Er ging iets mis.' }))
vi.mock('../hooks/useFocusTrap', () => ({ useFocusTrap: () => {} }))

import PaginaNieuwPotje from '../pages/PaginaNieuwPotje'
import ModalDeelnemen from '../components/ModalDeelnemen'

function renderAanmaken() {
  return render(<MemoryRouter><PaginaNieuwPotje /></MemoryRouter>)
}

describe('Aanmaken (web) — foutmelding toegankelijk', () => {
  beforeEach(() => { insert.mockReset() })

  it('AW-01/02: fout is gekoppeld aan het veld, wordt voorgelezen en verdwijnt bij typen', async () => {
    insert.mockResolvedValue({ error: { message: 'fout' } })
    renderAanmaken()
    const veld = screen.getByLabelText('Naam van het potje')
    expect(veld).not.toHaveAttribute('aria-invalid')
    expect(veld).not.toHaveAttribute('aria-describedby')

    fireEvent.change(veld, { target: { value: 'Borrel' } })
    fireEvent.click(screen.getByRole('button', { name: /potje aanmaken/i }))

    const melding = await screen.findByRole('alert')
    expect(melding).toHaveTextContent('Er ging iets mis.')
    expect(veld).toHaveAttribute('aria-invalid', 'true')
    expect(veld).toHaveAttribute('aria-describedby', melding.id)

    fireEvent.change(veld, { target: { value: 'Borrel 2' } })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(veld).not.toHaveAttribute('aria-invalid')
  })

  it('AW-03: onzichtbare tekens worden weggehaald vóór de insert', async () => {
    insert.mockResolvedValue({ error: null })
    renderAanmaken()
    fireEvent.change(screen.getByLabelText('Naam van het potje'), { target: { value: '﻿Bor​rel‮ ' } })
    fireEvent.click(screen.getByRole('button', { name: /potje aanmaken/i }))
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1))
    expect(insert.mock.calls[0][0].naam).toBe('Borrel')
  })

  it('AW-04: alleen onzichtbare tekens → knop uitgeschakeld', () => {
    renderAanmaken()
    fireEvent.change(screen.getByLabelText('Naam van het potje'), { target: { value: '​​' } })
    expect(screen.getByRole('button', { name: /potje aanmaken/i })).toBeDisabled()
  })
})

describe('Deelnemer (web) — naam opgeschoond', () => {
  it('AW-05: naam met onzichtbare tekens gaat opgeschoond naar onDeelnemen', async () => {
    const onDeelnemen = vi.fn().mockResolvedValue(undefined)
    render(<ModalDeelnemen potjeNaam="Testpotje" deelnemers={[]} onDeelnemen={onDeelnemen} onAnnuleer={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Jouw naam'), { target: { value: 'An​na\t' } })
    fireEvent.click(screen.getByRole('button', { name: /meedoen/i }))
    await waitFor(() => expect(onDeelnemen).toHaveBeenCalledWith('Anna'))
  })
})
