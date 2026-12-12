/**
 * Validatiefuncties voor gebruikersinvoer.
 *
 * Bewust losgekoppeld van componenten zodat deze functies unit-testbaar zijn
 * zonder React, zonder DOM en zonder Supabase.
 *
 * Gebruik:
 *   import { valideerDeelnemerNaam, valideerTransactieBedrag, valideerPotjeNaam, beperkDecimalen } from '../utils/valideer'
 *
 * Alle functies retourneren:
 *   - null   → invoer is geldig, geen fout
 *   - string → foutmelding voor de gebruiker
 *
 * beperkDecimalen retourneert een string (de al-dan-niet afgekorte invoer).
 */

/**
 * Beperkt een bedrag-invoerstring tot maximaal 2 decimalen.
 *
 * Bedoeld voor gebruik in onChange-handlers van bedragsveldem. Voorkomt dat de
 * gebruiker meer dan 2 cijfers na de komma (of punt) invoert. Accepteert zowel
 * komma als punt als decimaalteken (nl-NL én en-US stijl).
 *
 * Gedrag:
 *   - Geen decimaalteken aanwezig → waarde ongewijzigd teruggegeven
 *   - 0, 1 of 2 decimalen → ongewijzigd
 *   - 3 of meer decimalen → afgekapt tot 2 decimalen (niet afgerond)
 *   - Niet-string invoer → omgezet naar string vóór verwerking
 *
 * @param {string} waarde - De ruwe invoerstring uit het tekstveld
 * @returns {string} De invoerstring met maximaal 2 decimalen
 */
export function beperkDecimalen(waarde) {
  const s = String(waarde ?? '')
  // Verwijder alle tekens die geen cijfer, komma of punt zijn
  const gefilterd = s.replace(/[^0-9,.]/g, '')
  // Zoek het eerste komma- of puntscheidingsteken
  const scheidingsIndex = gefilterd.search(/[,.]/)
  if (scheidingsIndex === -1) return gefilterd
  // Alles vóór het scheidingsteken + het scheidingsteken zelf + max 2 tekens erna
  return gefilterd.slice(0, scheidingsIndex + 3)
}

/**
 * Tekens die nooit in een naam mogen (traject 13, SCHULD E8/L1): controletekens,
 * zero-width-tekens en bidi-richtingstekens. Daarmee kan een naam er in de lijst
 * anders uitzien dan hij is (bijv. 'Anna' gevolgd door een onzichtbaar teken).
 * Zelfde tekenklasse als de CHECK-constraints *_naam_opgeschoond in de database.
 */
// eslint-disable-next-line no-control-regex
const ONGELDIGE_NAAMTEKENS = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/

/**
 * Geeft true als de naam een teken bevat dat niet is toegestaan.
 * @param {string} naam
 * @returns {boolean}
 */
export function bevatOngeldigeTekens(naam) {
  return ONGELDIGE_NAAMTEKENS.test(String(naam ?? ''))
}

// Onzichtbare opmaaktekens (zero-width, bidi, BOM): worden stil weggehaald.
const ONZICHTBARE_TEKENS = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g
// Controletekens (tab, regeleinde e.d.): worden een spatie.
// eslint-disable-next-line no-control-regex
const CONTROLETEKENS = /[\u0000-\u001F\u007F-\u009F]/g

/**
 * Schoont een naam op zoals de database hem eist (traject 14, UX-verbetering op
 * traject 13). Onzichtbare tekens komen vaak mee bij plakken uit WhatsApp of een
 * notitie-app; de gebruiker ziet ze niet en kan ze dus ook niet zelf weghalen.
 *   - zero-width-, bidi- en BOM-tekens: weg
 *   - controletekens (tab, regeleinde): spatie
 *   - daarna trimmen
 * Het resultaat voldoet altijd aan CHECK *_naam_opgeschoond. Gebruik deze functie
 * zowel voor validatie als voor de waarde die naar de database gaat.
 *
 * @param {string} naam
 * @returns {string}
 */
export function schoonNaamOp(naam) {
  return String(naam ?? '')
    .replace(ONZICHTBARE_TEKENS, '')
    .replace(CONTROLETEKENS, ' ')
    .trim()
}

/**
 * Valideert de naam van een nieuw potje.
 *
 * Volgorde van checks (identiek aan de volgorde in PaginaNieuwPotje):
 *   1. Naam mag niet leeg zijn (na opschonen met schoonNaamOp)
 *   2. Geen controle-, zero-width- of bidi-tekens (vangnet; schoonNaamOp haalt ze al weg)
 *   3. Naam mag maximaal maxNaam tekens zijn (na opschonen)
 *
 * @param {string} naam - De ingevoerde naam (nog niet getrimd)
 * @param {Object} [opties]
 * @param {number} [opties.maxNaam=30] - Maximale naamlengte
 * @returns {string|null} Foutmelding of null bij geldige invoer
 */
export function valideerPotjeNaam(naam, { maxNaam = 30 } = {}) {
  const naamTrimmed = schoonNaamOp(naam)

  if (!naamTrimmed) {
    return 'Geef het potje een naam.'
  }

  // Vangnet, onbereikbaar zolang schoonNaamOp deze tekens weghaalt; uitgesloten
  // van de coverage-gate (TO 9.30). De database-CHECK is de echte grens.
  /* v8 ignore next 3 */
  if (bevatOngeldigeTekens(naamTrimmed)) {
    return 'De naam bevat tekens die niet zijn toegestaan.'
  }

  if (naamTrimmed.length > maxNaam) {
    return `De naam van het potje mag maximaal ${maxNaam} tekens zijn.`
  }

  return null
}

/**
 * Valideert de naam die een deelnemer invoert bij het meedoen aan een potje.
 *
 * Volgorde van checks (identiek aan de oorspronkelijke volgorde in ModalDeelnemen):
 *   1. Naam mag niet leeg zijn (na opschonen met schoonNaamOp)
 *   1a. Geen controle-, zero-width- of bidi-tekens (vangnet; schoonNaamOp haalt ze al weg)
 *   2. Naam mag maximaal MAX_NAAM tekens zijn (na opschonen)
 *   3. Potje mag maximaal MAX_DEELNEMERS deelnemers hebben
 *   4. Naam mag niet al bezet zijn (case-insensitief)
 *
 * @param {string} naam - De ingevoerde naam (nog niet getrimd)
 * @param {Array<{naam: string}>} deelnemers - Bestaande deelnemers van het potje
 * @param {Object} [opties]
 * @param {number} [opties.maxNaam=30] - Maximale naamlengte
 * @param {number} [opties.maxDeelnemers=20] - Maximaal aantal deelnemers
 * @returns {string|null} Foutmelding of null bij geldige invoer
 */
export function valideerDeelnemerNaam(naam, deelnemers, { maxNaam = 30, maxDeelnemers = 20 } = {}) {
  const naamTrimmed = schoonNaamOp(naam)

  if (!naamTrimmed) {
    return 'Vul je naam in om deel te nemen.'
  }

  // Vangnet, onbereikbaar zolang schoonNaamOp deze tekens weghaalt; uitgesloten
  // van de coverage-gate (TO 9.30). De database-CHECK is de echte grens.
  /* v8 ignore next 3 */
  if (bevatOngeldigeTekens(naamTrimmed)) {
    return 'Je naam bevat tekens die niet zijn toegestaan.'
  }

  if (naamTrimmed.length > maxNaam) {
    return `Je naam mag maximaal ${maxNaam} tekens zijn.`
  }

  if (deelnemers.length >= maxDeelnemers) {
    return `Dit potje heeft het maximum van ${maxDeelnemers} deelnemers bereikt.`
  }

  const bestaatAl = deelnemers.some(
    d => d.naam.toLowerCase() === naamTrimmed.toLowerCase()
  )
  if (bestaatAl) {
    return 'Deze naam is al bezet in dit potje. Kies een andere naam.'
  }

  return null
}

/**
 * Valideert een bedrag-invoerstring realtime (tijdens typen).
 *
 * Bedoeld voor gebruik in onChange-handlers. Geeft alleen een fout terug
 * als het bedrag boven MAX uitkomt — lege of onvolledige invoer geeft null
 * zodat de gebruiker rustig kan typen.
 *
 * @param {string} invoer - De ruwe invoerstring
 * @param {number} [max=999.99] - Maximaal toegestaan bedrag
 * @returns {string|null} Foutmelding of null
 */
export function valideerBedragRealtime(invoer, max = 999.99) {
  const s = String(invoer ?? '').trim()
  if (!s) return null

  // Spaties of letters zijn nooit een geldig bedrag
  // Uitzondering: een enkel decimaalteken (, of .) is nog-in-aantocht
  if (s === ',' || s === '.') return null

  const num = Number(s.replace(',', '.'))
  if (isNaN(num)) return 'Voer alleen cijfers in.'

  if (num > max) return 'Het maximale bedrag per storting is \u20ac999,99.'
  return null
}

/**
 * Valideert het bedrag dat een gebruiker invoert voor een storting of betaling.
 *   1. Bedrag moet aanwezig, numeriek en groter dan 0 zijn
 *   2. Bedrag mag niet boven MAX uitkomen
 *   3. Bij betaling: bedrag mag het potsaldo niet overschrijden (client-side check)
 *
 * @param {string} bedragInvoer - De ruwe invoerstring uit het tekstveld
 * @param {number} bedragNum - Het geparseerde getal (via parseBedrag)
 * @param {Object} opties
 * @param {boolean} opties.isStorting - true = storting, false = betaling
 * @param {number} opties.potSaldo - Huidig potsaldo (alleen relevant bij betaling)
 * @param {Function} opties.formatBedrag - Formatteringsfunctie voor bedragen in foutmeldingen
 * @param {number} [opties.max=999.99] - Maximaal toegestaan bedrag
 * @returns {string|null} Foutmelding of null bij geldige invoer
 */
export function valideerTransactieBedrag(bedragInvoer, bedragNum, { isStorting, potSaldo, formatBedrag, max = 999.99 }) {
  if (!bedragInvoer || isNaN(bedragNum) || bedragNum <= 0) {
    return 'Voer een bedrag in van minimaal €0,01.'
  }

  // Verdediging in de diepte: meer dan 2 decimalen is geen geldig eurobedrag.
  // Normaal gesproken filtert beperkDecimalen() dit al op invoerniveau weg;
  // deze check vangt edge-cases op zoals programmatisch ingestelde waarden.
  const decDeel = String(bedragInvoer).replace(',', '.').split('.')[1]
  if (decDeel !== undefined && decDeel.length > 2) {
    return 'Voer maximaal 2 cijfers achter de komma in.'
  }

  if (bedragNum > max) {
    return 'Het maximale bedrag per transactie is €999,99.'
  }

  if (!isStorting && bedragNum > potSaldo) {
    return `Het potje heeft niet genoeg saldo. Maximaal beschikbaar: ${formatBedrag(potSaldo)}.`
  }

  return null
}
