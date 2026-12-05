import { describe, it, expect } from 'vitest'
import { bouwPosthogOpties } from '../src/utils/posthogConfig'

describe('bouwPosthogOpties — zelfde privacy als web', () => {
  const o = bouwPosthogOpties('https://eu.i.posthog.com')

  it('gebruikt de EU-host', () => expect(o.host).toBe('https://eu.i.posthog.com'))
  it('maakt geen persoonsprofielen', () => expect(o.personProfiles).toBe('never'))
  it('bewaart geen PostHog-ID op het toestel', () => expect(o.persistence).toBe('memory'))
  it('geen automatische events of sessie-opnames', () => {
    expect(o.captureAppLifecycleEvents).toBe(false)
    expect(o.enableSessionReplay).toBe(false)
  })
  it('haalt geen remote flags of surveys op', () => {
    expect(o.disableRemoteFeatureFlags).toBe(true)
    expect(o.preloadFeatureFlags).toBe(false)
    expect(o.disableSurveys).toBe(true)
  })
  it('geen GeoIP en geen error tracking via PostHog', () => {
    expect(o.disableGeoip).toBe(true)
    expect(o.errorTracking).toEqual({ autocapture: false })
  })
})
