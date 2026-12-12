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

/**
 * Statushandler voor `kanaal.subscribe(...)`: zet online/offline en laadt de
 * data opnieuw zodra het kanaal (weer) verbonden is.
 *
 * Waarom herladen: de eerste dataload start vóórdat het kanaal is aangesloten.
 * Een wijziging tussen die load en `SUBSCRIBED` komt dus niet als event binnen
 * en ontbrak tot de volgende herlaadbeurt (e2e PW-12b/d wankel, dec 2026). Na
 * een verbroken verbinding (CHANNEL_ERROR / TIMED_OUT / CLOSED) geldt hetzelfde
 * voor alles wat tijdens de onderbreking gebeurde. Bij elke `SUBSCRIBED` opnieuw
 * laden dicht beide gaten. Kosten: één extra set queries per verbinding.
 *
 * @param {{ herlaad: () => unknown, setOnline: (online: boolean) => void }} opties
 * @returns {(status: string) => void}
 */
export function maakKanaalStatusHandler({ herlaad, setOnline }) {
  return status => {
    const verbonden = status === 'SUBSCRIBED'
    setOnline(verbonden)
    if (verbonden) herlaad()
  }
}

/**
 * Handler voor het `system`-bericht van het kanaal: laadt de data opnieuw zodra
 * de server meldt dat `postgres_changes` écht luistert.
 *
 * Waarom: `SUBSCRIBED` komt al binnen zodra het kanaal is aangesloten, maar de
 * server zet de databasekoppeling (replicatie) daarna pas op. Een wijziging in
 * dat tussenstuk (gemeten 1 tot 3 s) komt níet als event binnen, en de
 * herlaadbeurt bij `SUBSCRIBED` kan hem ook al gemist hebben (e2e PW-13b,
 * dec 2026). De server stuurt een `system`-bericht met
 * `{ extension: 'postgres_changes', status: 'ok' }` zodra hij luistert; opnieuw
 * laden op dát moment dicht het gat. Zie Supabase "Realtime: Postgres Changes
 * Troubleshooting", stap 6.
 *
 * Een `system`-bericht met een andere status (bijv. 'error') laadt niet opnieuw:
 * dan komen er geen events en blijft de herlaadbeurt bij `SUBSCRIBED` staan.
 * Het bericht is (nog) niet formeel gedocumenteerd; blijft het weg, dan geldt
 * het oude gedrag (alleen herladen bij `SUBSCRIBED`).
 *
 * Gebruik: `kanaal.on('system', {}, maakDatabaseKlaarHandler({ herlaad }))`.
 *
 * @param {{ herlaad: () => unknown }} opties
 * @returns {(payload: unknown) => void}
 */
export function maakDatabaseKlaarHandler({ herlaad }) {
  return payload => {
    if (payload?.extension === 'postgres_changes' && payload?.status === 'ok') herlaad()
  }
}

/**
 * Volgorde van dataloads bewaken: een resultaat wordt alleen toegepast als er
 * nog geen nieuwer resultaat is toegepast. Zo kan de eerste load (gestart vóór
 * het abonnement) de data van de herlaadbeurt na `SUBSCRIBED` niet meer
 * overschrijven, maar beëindigt hij wel het laadscherm als hij als eerste klaar
 * is.
 *
 * Eerdere versie (TO 9.26) liet alleen de láátst gestarte load toe. Elke nieuwe
 * `SUBSCRIBED` (of terugkeer naar de app) hield het laadscherm dan vast tot die
 * load klaar was; bij herhaalde herverbindingen bleef het laadscherm > 30 s
 * staan (Maestro flow 02, PR 112).
 *
 * @returns {{ start: () => number, magToepassen: (nr: number) => boolean }}
 *   `magToepassen` markeert het resultaat meteen als toegepast als het mag.
 */
export function maakLaadVolgorde() {
  let gestart = 0
  let toegepast = 0
  return {
    start: () => ++gestart,
    magToepassen: nr => {
      if (nr <= toegepast) return false
      toegepast = nr
      return true
    },
  }
}
