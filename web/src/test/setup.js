import '@testing-library/jest-dom'
import { vi } from 'vitest'

// Globale mock voor posthog-js — posthog is niet beschikbaar in jsdom.
// Alle component-tests die logMelding (indirect) importeren hoeven dit
// niet zelf te mocken.
vi.mock('posthog-js', () => ({
  default: {
    capture: vi.fn(),
    init: vi.fn(),
  },
}))

// Globale mock voor logMelding — no-op in de testomgeving.
vi.mock('../utils/logMelding', () => ({
  logMelding: vi.fn(),
}))

// jsdom laadt web/src/index.css niet. Sinds jsdom 27 is de display van een <span>
// 'inline' (was leeg), en dan plakt dom-accessibility-api tekstdelen aan elkaar
// ("Details vanJan"). In een echte browser zijn deze spans blokken: absoluut
// gepositioneerd (.visueel-verborgen) of kind van een flexcontainer
// (.deelnemer-rij__naam-inhoud). Hier dezelfde display als in de browser (TO 9.42).
const browserDisplay = document.createElement('style')
browserDisplay.textContent =
  '.visueel-verborgen, .deelnemer-rij__naam-inhoud, .deelnemer-rij__naam-inhoud > * { display: block }'
document.head.append(browserDisplay)
