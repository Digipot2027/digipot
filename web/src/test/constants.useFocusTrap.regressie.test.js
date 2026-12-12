/**
 * Regressietests — Stap 1: constants + useFocusTrap
 *
 * Teststrategie: echte hook via renderHook (useDeviceId verwijderd in TO 9.31: web gebruikt geen device-ID meer).
 * Tests verifiëren:
 *   1. constants — correcte waarden, geen typefouten
 *   2. useFocusTrap — Escape-callback + Tab-cycling (DOM-interactie via jsdom)
 *
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

// ── 1. Constants ─────────────────────────────────────────────────────────────

import {
  DEVICE_ID_KEY,
  PROFIEL_NAAM_KEY,
  TEKSTGROOTTE_KEY,
  MAX_NAAM,
  MAX_DEELNEMERS,
  MAX_BEDRAG,
} from '@digipot/shared/constants'

describe('constants', () => {
  it('localStorage-sleutels zijn correcte strings', () => {
    expect(DEVICE_ID_KEY).toBe('digipot_device_id')
    expect(PROFIEL_NAAM_KEY).toBe('digipot_profiel_naam')
    expect(TEKSTGROOTTE_KEY).toBe('digipot_tekstgrootte')
  })

  it('invoerlimieten kloppen met DB-constraints', () => {
    expect(MAX_NAAM).toBe(30)
    expect(MAX_DEELNEMERS).toBe(20)
    expect(MAX_BEDRAG).toBe(999.99)
  })
})

// ── 2. useFocusTrap ───────────────────────────────────────────────────────────

import { useFocusTrap } from '../hooks/useFocusTrap'

/**
 * Bouwt een minimaal DOM-panel met knoppen en registreert de hook.
 * Retourneert elementen en een fireKey-helper.
 */
function setupFocusTrap(selector) {
  const onSluiten = vi.fn()

  const panelEl = document.createElement('div')
  const knop1 = document.createElement('button')
  const knop2 = document.createElement('button')
  knop1.textContent = 'Annuleren'
  knop2.textContent = 'Bevestigen'
  panelEl.appendChild(knop1)
  panelEl.appendChild(knop2)
  document.body.appendChild(panelEl)

  const ref = { current: panelEl }
  const opties = selector ? { selector } : undefined
  renderHook(() => useFocusTrap(ref, onSluiten, opties))

  function fireKey(key, shiftKey = false) {
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }))
    })
  }

  return { panelEl, knop1, knop2, onSluiten, fireKey }
}

describe('useFocusTrap', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('roept onSluiten aan bij Escape', () => {
    const { onSluiten, fireKey } = setupFocusTrap()
    fireKey('Escape')
    expect(onSluiten).toHaveBeenCalledOnce()
  })

  it('reageert niet op andere toetsen', () => {
    const { onSluiten, fireKey } = setupFocusTrap()
    fireKey('Enter')
    fireKey('Space')
    fireKey('ArrowDown')
    expect(onSluiten).not.toHaveBeenCalled()
  })

  it('Tab vanaf laatste knop springt naar eerste knop', () => {
    const { knop1, knop2, fireKey } = setupFocusTrap()
    knop2.focus()
    expect(document.activeElement).toBe(knop2)
    fireKey('Tab', false)
    expect(document.activeElement).toBe(knop1)
  })

  it('Shift+Tab vanaf eerste knop springt naar laatste knop', () => {
    const { knop1, knop2, fireKey } = setupFocusTrap()
    knop1.focus()
    expect(document.activeElement).toBe(knop1)
    fireKey('Tab', true)
    expect(document.activeElement).toBe(knop2)
  })

  it('Tab midden in panel wikkelt niet (cycling alleen op eerste/laatste)', () => {
    const onSluiten = vi.fn()
    const panelEl = document.createElement('div')
    const knoppen = ['A', 'B', 'C'].map(t => {
      const b = document.createElement('button')
      b.textContent = t
      panelEl.appendChild(b)
      return b
    })
    document.body.appendChild(panelEl)
    renderHook(() => useFocusTrap({ current: panelEl }, onSluiten))

    knoppen[1].focus()
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    })
    // Geen cycling bij middelste knop — activeElement ongewijzigd
    expect(document.activeElement).toBe(knoppen[1])
    expect(onSluiten).not.toHaveBeenCalled()
  })

  it('werkt met aangepaste selector', () => {
    const { onSluiten, fireKey } = setupFocusTrap('button:not([disabled])')
    fireKey('Escape')
    expect(onSluiten).toHaveBeenCalledOnce()
  })

  it('verwijdert de event-listener bij unmount — geen geheugenlek', () => {
    const panelEl = document.createElement('div')
    const k1 = document.createElement('button')
    const k2 = document.createElement('button')
    panelEl.appendChild(k1)
    panelEl.appendChild(k2)
    document.body.appendChild(panelEl)

    const spy = vi.fn()
    const { unmount } = renderHook(() => useFocusTrap({ current: panelEl }, spy))
    unmount()

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(spy).not.toHaveBeenCalled()
  })
})
