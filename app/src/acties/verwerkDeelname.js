/**
 * Wat het potjescherm doet direct na een geslaagde deelname (app).
 *
 * Vóór de deelname zag de gebruiker het potje als gast: via de RPC
 * `potje_voor_deelname` komen alleen namen mee, géén transacties (zie
 * @digipot/shared/gastToegang). In de app blijft het potjescherm onder Storten
 * gemount, dus zonder herladen toonde het Overzicht daarna "€ 0,00 in de pot"
 * en € 0 per deelnemer tot een pull-to-refresh of app-wissel. Op het web
 * speelt dit niet: daar vervangt Storten de potjespagina en laadt hij opnieuw.
 * Gevonden met Maestro-flow 02 (traject 15).
 *
 * @param {object}   args
 * @param {object}   args.nieuw          - nieuw deelnemer-record
 * @param {Function} args.setDeelnemer
 * @param {Function} args.herlaad        - laadt potje, deelnemers en transacties opnieuw (nu als deelnemer)
 * @param {Function} args.naarStorten    - navigatie naar Storten
 */
export function verwerkDeelname({ nieuw, setDeelnemer, herlaad, naarStorten }) {
  setDeelnemer(nieuw)
  // Niet wachten: Storten opent meteen; het Overzicht eronder vult zich intussen.
  Promise.resolve(herlaad()).catch(() => {}) // herlaad toont en logt zijn eigen fout
  naarStorten()
}
