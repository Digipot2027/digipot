import PostHog from 'posthog-react-native'
import { omgeving } from '../config/omgeving'
import { bouwPosthogOpties } from './posthogConfig'

/**
 * Logt een gebruiksgebeurtenis naar PostHog — zelfde interface als web.
 *
 *   logMelding('succes_potje_aangemaakt', { component: 'SchermAanmaken' })
 *
 * Regels (identiek aan web):
 * - Nooit PII meesturen (geen namen, bedragen, device-IDs)
 * - Alleen actief buiten development (__DEV__ === false) én met een PostHog-sleutel
 * - context.component is verplicht voor traceerbaarheid
 *
 * Elk event krijgt `platform: 'app'` zodat web en app in één PostHog-project
 * te onderscheiden zijn.
 */

let client // undefined = nog niet geprobeerd, null = uit, anders PostHog-instantie

function haalClient() {
  if (client !== undefined) return client
  client = null
  if (__DEV__ || !omgeving.posthogKey) return client
  try {
    client = new PostHog(omgeving.posthogKey, bouwPosthogOpties(omgeving.posthogHost))
  } catch {
    client = null // PostHog mag de app nooit breken
  }
  return client
}

export function logMelding(eventNaam, context = {}) {
  if (__DEV__) return
  const ph = haalClient()
  if (!ph) return
  try {
    ph.capture(eventNaam, {
      component: context.component || 'onbekend',
      ...(context.actie ? { actie: context.actie } : {}),
      platform: 'app',
      $ip: null,
      // Geen namen, bedragen, device-IDs of andere PII
    })
  } catch {
    // PostHog mag nooit de applicatie breken
  }
}

/** Alleen voor tests: vergeet de PostHog-instantie. */
export function _resetVoorTest() {
  client = undefined
}
