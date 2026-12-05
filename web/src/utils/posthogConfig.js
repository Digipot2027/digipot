/**
 * PostHog-initconfiguratie voor Digipot.
 *
 * Apart van main.jsx zodat de privacy-instellingen met een unit test geborgd
 * kunnen worden (zie test/posthogConfig.test.js).
 *
 * Uitgangspunten:
 *   - EU-hosting (api_host uit VITE_POSTHOG_HOST, eu.i.posthog.com)
 *   - Geen persoonsprofielen, geen autocapture, geen pageviews, geen sessie-opnames
 *   - Alleen expliciete events via logMelding()
 *
 * Traject 6 (2026-12-05):
 *   Sinds posthog-js 1.457 haalt de SDK bij elke paginalading een remote config op
 *   van eu-assets.i.posthog.com. Onze CSP (web/public/_headers) staat dat niet toe,
 *   wat op elke pagina een console-fout gaf. In plaats van de CSP te verruimen
 *   schakelen we het ophalen uit:
 *     - advanced_disable_flags: geen remote config / feature flags → geen request
 *       naar eu-assets. Daarmee kan PostHog-projectinstellingen ook geen extra
 *       functies (surveys, heatmaps, web vitals) meer aanzetten in de app.
 *     - disable_external_dependency_loading: SDK laadt geen extra scripts van
 *       PostHog (extensies, site apps). Past bij script-src 'self'.
 *
 * @module posthogConfig
 */

/**
 * Bouwt het config-object voor posthog.init().
 *
 * @param {string|undefined} apiHost  Waarde van VITE_POSTHOG_HOST
 * @returns {object}                  Config voor posthog.init()
 */
export function bouwPosthogConfig(apiHost) {
  return {
    api_host: apiHost,
    person_profiles: 'never',         // geen persoonsprofielen aanmaken
    autocapture: false,               // geen automatische click/pageview events
    capture_pageview: false,          // pageviews loggen we niet
    capture_pageleave: false,         // pageleave events niet nodig
    disable_session_recording: true,  // geen sessie-opnames
    mask_all_text: true,              // alle tekst gemaskeerd als session recording ooit aan gaat
    advanced_disable_flags: true,               // geen remote config ophalen (CSP, privacy)
    disable_external_dependency_loading: true,  // geen extra PostHog-scripts laden
    loaded: (ph) => {
      // IP-masking via $ip property — PostHog slaat geen IP op
      ph.register({ $ip: null })
    },
  }
}
