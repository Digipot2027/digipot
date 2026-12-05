import * as Sentry from '@sentry/react'
import { vertaalFout } from '@digipot/shared/vertaalFout'
import { naarError, bepaalFoutCode, isGebruikersFout as isBekendeGebruikersFout } from '@digipot/shared/foutClassificatie'
import { logMelding } from './logMelding'

/**
 * Centrale foutafhandeling voor Digipot.
 *
 * Gebruik: const bericht = logFout(error, { component: 'ModalDeelnemen', actie: 'deelnemen' })
 *
 * - Logt de fout naar Sentry (alleen in productie, via Sentry.init enabled: PROD)
 * - Logt alle fouten naar PostHog voor frequentie-rapportages
 * - Geeft een vertaalde Nederlandse gebruikerstekst terug
 * - Voegt context toe zonder persoonlijke data (geen namen, bedragen)
 *
 * PII-risico (B3, gedocumenteerd 2026-04-21):
 *   De `error.message` wordt als onderdeel van de Error-instantie naar Sentry
 *   gestuurd. In de huidige codebase bevatten messages alleen door de code
 *   gegenereerde strings (foutcodes, DB-foutmeldingen) — geen gebruikersinvoer.
 *   Risico: als Supabase ooit gebruikersinvoer in een foutmelding opneemt, of
 *   als een toekomstige foutmelding gebruikersinput bevat, lekt die naar Sentry.
 *   Voor dit privéproject met voornamen als enige gebruikersinvoer is het risico
 *   momenteel verwaarloosbaar. Bewust geaccepteerd; geen sanitisatie geïmplementeerd.
 *   PostHog ontvangt alleen de foutcode (string), geen error.message.
 *
 * Traject 7 (2026-12-05): classificatie (naarError, bepaalFoutCode,
 * isGebruikersFout) verplaatst naar @digipot/shared/foutClassificatie zodat
 * web en app exact dezelfde beslissingen nemen.
 *
 * Regels:
 * - Altijd aanroepen voordat een fout getoond wordt aan de gebruiker
 * - vertaalFout() nooit rechtstreeks aanroepen in componenten
 * - context.component = naam van de component (verplicht)
 * - context.actie = wat de gebruiker probeerde te doen (verplicht)
 */

export function logFout(error, context = {}) {
  if (!error) return 'Er is iets misgegaan. Probeer het opnieuw.'

  // Supabase plain objects → Error-instantie (zie @digipot/shared/foutClassificatie)
  const errorInstantie = naarError(error)

  const bericht = errorInstantie.message || ''
  const foutCode = bepaalFoutCode(bericht)

  // Bekende gebruikersfouten (verwacht gedrag, geen bug) gaan niet naar Sentry.
  // Classificatie staat in @digipot/shared/foutClassificatie — identiek voor web en app.
  const isGebruikersFout = isBekendeGebruikersFout(bericht)

  if (!isGebruikersFout) {
    Sentry.captureException(errorInstantie, {
      extra: {
        component: context.component || 'onbekend',
        actie: context.actie || 'onbekend',
        supabaseCode: error.code,
        // Geen namen, bedragen of andere PII
      },
    })
    // Technische fouten ook naar PostHog voor frequentie-inzicht
    logMelding('fout_technisch', {
      component: context.component,
      actie: foutCode,
    })
  } else {
    // Bekende gebruiksfouten naar PostHog — voor rapportages op frequentie
    logMelding(`fout_gebruiker_${foutCode.toLowerCase()}`, {
      component: context.component,
      actie: context.actie,
    })
  }

  // Altijd naar console in development
  if (import.meta.env.DEV) {
    console.error(`[${context.component || '?'}/${context.actie || '?'}]`, error)
  }

  return vertaalFout(errorInstantie)
}
