/**
 * Unieke namen voor Supabase-realtimekanalen.
 *
 * `supabase.channel(naam)` geeft een BESTAAND kanaal terug als er al een kanaal
 * met dezelfde naam is. Is dat kanaal al gesubscribed, dan gooit `.on()` de fout
 * "cannot add `postgres_changes` callbacks for realtime:<naam> after `subscribe()`"
 * (Sentry DIGIPOT-APP-1). Dat gebeurt zodra twee hook-instanties tegelijk
 * hetzelfde potje volgen, bijvoorbeeld in de app waar het potjescherm in de
 * navigatiestack blijft staan terwijl het stortenscherm erbovenop opent.
 *
 * Elke aanroep levert daarom een nieuwe, unieke naam op. Roep dit één keer aan
 * per abonnement (in het effect), niet per render.
 *
 * Bevat geen gevoelige gegevens: de naam bestaat uit het potje-ID (dat al in de
 * filter staat) plus een volgnummer binnen deze app-sessie.
 */
let volgnummer = 0

/**
 * @param {string} basis - bijvoorbeeld `potje-<uuid>`
 * @returns {string} `<basis>-<volgnummer>`, uniek binnen dit proces
 */
export function uniekeKanaalNaam(basis) {
  volgnummer += 1
  return `${basis}-${volgnummer}`
}
