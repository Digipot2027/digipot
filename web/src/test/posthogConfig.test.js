/**
 * Traject 6 — PostHog remote config uit (2026-12-05)
 *
 * Borgt:
 *  PH-01  privacy-instellingen blijven aan (geen profielen, autocapture, pageviews, opnames)
 *  PH-02  remote config en externe scripts staan uit
 *  PH-03  api_host komt uit de meegegeven waarde
 *  PH-04  loaded() maskeert het IP-adres
 *
 * Niet in deze test: het netwerkgedrag van de echte posthog-js SDK. posthog.init()
 * initialiseert niet in jsdom (geeft undefined terug), dus een unit test kan niet
 * aantonen dat de request naar eu-assets.i.posthog.com wegblijft. Alternatief:
 * verificatie na deploy in een echte browser — console zonder CSP-fout en geen
 * request naar /array/<token>/config (zie TO-wijzigingslog 9.1).
 */
import { describe, it, expect, vi } from 'vitest'
import { bouwPosthogConfig } from '../utils/posthogConfig'

const HOST = 'https://eu.i.posthog.com'

describe('bouwPosthogConfig', () => {
  it('PH-01: privacy-instellingen blijven aan', () => {
    const c = bouwPosthogConfig(HOST)
    expect(c.person_profiles).toBe('never')
    expect(c.autocapture).toBe(false)
    expect(c.capture_pageview).toBe(false)
    expect(c.capture_pageleave).toBe(false)
    expect(c.disable_session_recording).toBe(true)
    expect(c.mask_all_text).toBe(true)
  })

  it('PH-02: remote config en externe scripts staan uit', () => {
    const c = bouwPosthogConfig(HOST)
    expect(c.advanced_disable_flags).toBe(true)
    expect(c.disable_external_dependency_loading).toBe(true)
  })

  it('PH-03: api_host komt uit de meegegeven waarde', () => {
    expect(bouwPosthogConfig(HOST).api_host).toBe(HOST)
  })

  it('PH-04: loaded() maskeert het IP-adres', () => {
    const register = vi.fn()
    bouwPosthogConfig(HOST).loaded({ register })
    expect(register).toHaveBeenCalledWith({ $ip: null })
  })
})
