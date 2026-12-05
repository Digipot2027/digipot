import * as Sentry from '@sentry/react-native'
import { vertaalFout } from '@digipot/shared/vertaalFout'
import { naarError, bepaalFoutCode, isGebruikersFout as isBekendeGebruikersFout } from '@digipot/shared/foutClassificatie'
import { logMelding } from './logMelding'

/**
 * Centrale foutafhandeling van de app — zelfde interface en regels als web:
 *
 *   const bericht = logFout(error, { component: 'SchermAanmaken', actie: 'aanmaken' })
 *
 * - Bugs → Sentry (React Native) + PostHog `fout_technisch`
 * - Bekende gebruikersfouten → alleen PostHog `fout_gebruiker_<code>`
 * - Classificatie komt uit @digipot/shared/foutClassificatie (identiek aan web)
 * - Geeft de Nederlandse gebruikerstekst terug via vertaalFout()
 * - Geen namen, bedragen of andere PII in de context
 */
export function logFout(error, context = {}) {
  if (!error) return 'Er is iets misgegaan. Probeer het opnieuw.'

  const errorInstantie = naarError(error)
  const bericht = errorInstantie.message || ''
  const foutCode = bepaalFoutCode(bericht)

  if (!isBekendeGebruikersFout(bericht)) {
    Sentry.captureException(errorInstantie, {
      extra: {
        component: context.component || 'onbekend',
        actie: context.actie || 'onbekend',
        supabaseCode: error.code,
      },
    })
    logMelding('fout_technisch', { component: context.component, actie: foutCode })
  } else {
    logMelding(`fout_gebruiker_${foutCode.toLowerCase()}`, {
      component: context.component,
      actie: context.actie,
    })
  }

  if (__DEV__) {
    console.error(`[${context.component || '?'}/${context.actie || '?'}]`, error)
  }

  return vertaalFout(errorInstantie)
}
