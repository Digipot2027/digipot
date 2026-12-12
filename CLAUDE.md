# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository-structuur (sinds traject 4, app sinds traject 7)

npm-workspaces monorepo. Draai alle commando's vanuit de root.

| Map | Pakket | Inhoud |
|---|---|---|
| `web/` | `@digipot/web` | React/Vite webapp — `web/src/`, `web/e2e/`, `web/public/` |
| `shared/` | `@digipot/shared` | Platformonafhankelijke logica in `shared/src/`, tests in `shared/test/` |
| `app/` | `@digipot/app` | Expo/React Native-app (iOS + Android) — routes in `app/src/app/`, schermen in `app/src/schermen/`, tests in `app/test/` |

**Regels voor `shared/`:** geen browser-API's (`window`, `document`, `navigator`, `localStorage`, `sessionStorage`), geen React/Sentry/PostHog/Supabase. ESLint dwingt dit af; tests draaien in Node. Importeer altijd via `@digipot/shared/<module>`, nooit met een relatief pad naar `shared/`.

Platformspecifiek (blijft in `web/src/utils/`): `storage`, `deelLink`, `formulierBuffer`, `logFout`, `logMelding`. De app heeft eigen versies met dezelfde interface in `app/src/utils/` (zie TO §3a).

**Regels voor `app/`:** geen browser-API's (`window`, `document`, `localStorage`, `navigator` — ESLint dwingt dit af). Reken-, validatie- en foutclassificatielogica alleen via `@digipot/shared`, nooit kopiëren. Links naar een potje altijd via `bouwPotjeUrl()` (`@digipot/shared/deelUrl`, vast domein `https://digipotapp.nl`). Route-parameters (potje-ID) valideren als UUID v4 vóór gebruik. React staat in web én app exact op dezelfde versie als de Expo SDK voorschrijft (nu 19.3.0) — samen ophogen. Bundle ID / package: `nl.digipotapp.app` (permanent na store-registratie).

`.env.local` staat in de **root** (`web/vite.config.js` gebruikt `envDir: '..'`; `app/app.config.js` laadt hem ook, maar neemt alleen een allowlist van publieke waarden over — zie `app/config/publiekeConfig.js`).

## Commands

```bash
npm run dev       # Start Vite dev server with HMR
npm run build     # Production build (outputs to dist/)
npm run lint      # ESLint check
npm run preview   # Preview production build locally
npm run test      # Run tests in watch mode (Vitest)
npm run test:run  # Run tests once (CI-mode) — shared/ + web/ + app/
npm run app       # Expo dev server voor de app (scan QR met Expo Go)
npm run test:app  # App-unit tests in watch mode
npm run test:ui   # Run tests with Vitest UI
npm run e2e           # Alle 5 browsers (lokaal)
npm run e2e:chromium  # Chromium only — snelste feedback
npm run e2e:report    # HTML rapport openen
npm run e2e:app       # App-e2e met Maestro (iOS-simulator, e2e-build met DIGIPOT_E2E=1, zie TO §18)
npm run e2e:app:opruimen  # [APP-E2E]-testpotjes uit Digipot-test verwijderen
```

**E2e draait tegen de testdatabase Digipot-test, nooit tegen productie (securityreview M1, TO §18 *Testdatabase*).** Lokaal uit `.env.e2e.local` (repo-root), in CI uit de secrets `E2E_SUPABASE_*`. `web/e2e/testomgeving.js` laat alleen de host van Digipot-test toe (allowlist) en stopt elke andere run. De app-e2e (Maestro, `.github/workflows/app-e2e.yml`) bouwt met `DIGIPOT_E2E=1`: `app/config/e2eOmgeving.js` laadt dan `.env.e2e.local`, staat alleen Digipot-test toe en haalt Sentry/PostHog uit de bundle. Selecteer in Maestro-flows op toegankelijke naam, niet op `testID`. Nieuwe migraties eerst op Digipot-test toepassen, daarna op productie.

## Git-workflow

Elke wijziging gaat via een feature branch en Pull Request — nooit direct naar `main`.

```bash
# 1. Nieuwe branch aanmaken
git checkout -b beschrijvende-naam

# 2. Wijzigingen maken, committen
git add <bestanden>
git commit -m "beschrijving"

# 3. Branch naar GitHub pushen
git push -u origin beschrijvende-naam

# 4. Pull Request aanmaken op GitHub
# → CI draait automatisch (unit tests + e2e)
# → Pas als beide checks groen zijn kan "Merge pull request"
# → Rood of flaky? Job opnieuw draaien of fixen, niet omzeilen

# 5. Lokaal bijwerken na merge
git checkout main
git pull
```

**Branch protection op `main`** (ruleset `main-protection`, sinds 2026-12-12 zonder bypass, TO §19):
- Elke wijziging via een Pull Request (0 verplichte reviews: er is één beheerder)
- Checks `Unit tests` en `E2e tests (Chromium)` moeten groen zijn voor merge
- Geen force push en branch `main` niet te verwijderen
- **Niemand kan de regels omzeilen, ook de eigenaar niet en Claude niet.** Noodgeval: ruleset tijdelijk op *Disabled* (Settings → Rules → Rulesets) en daarna direct terug op *Active*; vastleggen in de PR waarom
- App e2e (Maestro) is nog niet verplicht (draait alleen bij app-wijzigingen; zie issue #138)
- Deploy naar Cloudflare Pages gebeurt automatisch na merge op `main`

**Backlog:** open werk staat als GitHub Issue (labels o.a. `app`, `test`, `infra`, `toegankelijkheid`, `geparkeerd`, `wacht op besluit`) op het Project-bord "Digipot beheer". Nieuw werk eerst als issue; een PR verwijst naar het issue (`Closes #nr`). De repo is publiek: geen persoonsgegevens, cijfers uit productie of geheimen in issues.

**Branch-naamgeving:** elke feature branch krijgt een unieke naam per traject. Gebruik het patroon `feat/traject-N-korte-omschrijving`, bijvoorbeeld:
- `feat/traject-3-storten-ux-redesign`
- `feat/traject-4-venster-regel`

Nooit twee trajecten op dezelfde branch combineren. Na een merge begin je altijd een nieuwe branch.

**Commit-naamgeving:** kort en beschrijvend, in het Nederlands of Engels.
Voorbeelden: `css: fase 3 — kleine modals`, `fix: RLS race condition in supabaseClient`

---

## Lokale kwaliteitswaarborg

Vóór elke push naar `main` moeten de volgende checks slagen — identiek aan CI:

```bash
npm run lint && npm run test:run && npm run e2e:chromium
```

De pre-push hook (`.git/hooks/pre-push`) doet dit automatisch bij `git push`. Installatie éénmalig per developer:

```bash
cp scripts/pre-push-hook.sh .git/hooks/pre-push
chmod +x .git/hooks/pre-push
```

Overslaan bij noodgeval: `git push --no-verify` (documenteer waarom in de commit).

**Test framework: Vitest + @testing-library/react + @testing-library/jest-dom** (`web/`: `jsdom` environment, setup in `web/src/test/setup.js`; `shared/`: Node environment).

Current test coverage (`shared/test/` voor berekenSaldi, formatBedrag, vertaalFout, valideer e.d.; overige in `web/src/test/`):
- `berekenSaldi.test.js` — settlement calculation, all 5 reference scenarios (unit)
- `berekenSaldi.regressie.test.js` — regression gaps: null transacties, unknown deelnemer_id, string bedragen (Supabase JSON), aandeel=ingelegd invariant, scenario D (five members, one inactive)
- `formatBedrag.test.js` — currency formatting and parsing (unit)
- `logFout.test.js` — error logging and Sentry routing (unit)
- `vertaalFout.test.js` — error code translation (unit)
- `deelLink.test.js` — all 6 share/clipboard code paths: native share (success, AbortError, fallback), clipboard API, execCommand fallback, both failing
- `paginaStorten.test.jsx`, `paginaEindafrekening.test.jsx`, `paginaOverzichtProfiel.test.jsx`, `modals.test.jsx`, `componenten.test.jsx`, `usePotje.test.jsx` — echte render-/hooktests (TO 9.33)
- `useMijnPotjes.test.jsx` — echte hook (renderHook + nep-Supabase): Open/Gesloten potjes op `user_id`, verrijking, foutpaden, realtime (TO 9.31)

Not yet covered by unit tests: `ModalSluiten`, `DeelKnop`, `PaginaPotje`, lijst-/instellingenpagina's (gemotiveerd in TO §18; via e2e). **Geen kopie-tests:** test altijd de echte module; logica die alleen via een kopie te testen is, eerst naar een geëxporteerde functie verplaatsen.

## Architecture

**Digipot** is a Dutch-language collaborative group expense pot app — groups create a shared pot, members join via link, deposit funds, and record expenses. A settlement algorithm calculates who owes what.

**Stack:** React 19 + React Router 7 + Vite 8 + Supabase (PostgreSQL + Realtime). No TypeScript, no UI library, no global state manager.

### Routing

```
/              → PaginaNieuwPotje   (create pot)
/potje/:id     → PaginaPotje        (main interaction + settlement view)
```

`PaginaEindafrekening` is rendered inline within `PaginaPotje` when the pot is closed (not a separate route).

### Supabase tables

- `potjes` — pot records (`id`, `naam`, `status`, `valuta`, `aangemaakt_op`, `gesloten_op`, `gesloten_door`)
- `deelnemers` — participants (`id`, `potje_id`, `naam`, `user_id`, `actief`, `afgemeld_op`, `aangemaakt_op`; `device_id` legacy, NULL)
- `transacties` — transactions (`id`, `potje_id`, `deelnemer_id`, `type`, `bedrag`, `idempotency_key`, `aangemaakt_op`)

Key constraints: unique `(potje_id, naam)` én `(potje_id, lower(naam))`, naam getrimd zonder controle-/zero-width-/bidi-tekens (CHECK `*_naam_opgeschoond`, traject 13; clients sturen altijd `schoonNaamOp(naam)` uit `@digipot/shared/valideer`, nooit alleen `naam.trim()`), unique `(potje_id, user_id)` (partiële index, `user_id IS NOT NULL`), `bedrag` between €0.01–€999.99, `naam` max 30 chars, max 20 deelnemers (trigger).

**Rechten (traject 11 + 12, zie TO 9.7 en 9.10):** lezen alleen voor deelnemers (niet-deelnemers via RPC `potje_voor_deelname`). Schrijven: alleen INSERT op vaste kolommen; **geen UPDATE of DELETE** voor anon/authenticated. Sluiten via RPC `sluit_potje`, afmelden via RPC `meld_af` (`@digipot/shared/potjeSchrijfacties`); de database zet tijdstippen met `now()`. Nooit een tijdstip of status van de client vertrouwen.

Supabase credentials come from `.env.local` (`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`) and are validated at startup in `web/src/supabaseClient.js`.

### Real-time sync

`PaginaPotje` opens three Supabase Postgres Changes subscriptions (pot status, participant joins, new transactions) and tracks `online` state to show a disconnection banner. Subscriptions are cleaned up on unmount.

### User identification

Supabase anonymous auth: elk apparaat krijgt een anonieme sessie (`bootstrapAnonAuth`). De eigen deelnemer is de rij met `deelnemers.user_id = auth.uid()`; RLS werkt op `auth.uid()`. `digipot_device_id` bestaat nog in localStorage maar wordt niet meer voor identificatie of RLS gebruikt.

### localStorage keys

| Key | Inhoud | Beheerd door |
|---|---|---|
| `digipot_device_id` | UUID (legacy; web leest/schrijft hem niet meer sinds TO 9.31, app nog via `haalDeviceId`) | — |
| `digipot_profiel_naam` | Naam uit Profielscherm (optioneel) | `PaginaProfiel` (S4) |
| `digipot_tekstgrootte` | `normaal` / `groot` / `extra-groot` | `PaginaProfiel` (S4) |

### Deelneemflow bij nieuw potje bezoek

Als `deelnemer` null is (geen deelnemer met `user_id = auth.uid()` in dit potje):
1. **`digipot_profiel_naam` aanwezig** → naam alvast ingevuld in Deelneemscherm, gebruiker bevestigt met één tik → Stortingscherm
2. **Geen profielnaam** → naam invoeren in Deelneemscherm → Stortingscherm

Na succesvol deelnemen navigeert `PaginaPotje` altijd naar `/potje/:id/storten`.

### Settlement calculation

`shared/src/berekenSaldi.js` — inleg/factor-based model: verrekening = werkelijk betaald − ingelegd. For active members a factor is applied (total paid ÷ total contributed by actives). Inactive members always contribute their full inleg. Returns per-member `gestort` (contributed), `betaald` (paid to venue), `aandeel` (netto bijdrage), and `verrekening` (net balance).

### Modals

All interactions use bottom-sheet modals controlled by a `modaal` state string in `PaginaPotje`. Components: `ModalDeelnemen` (join), `ModalTransactie` (deposit/expense), `ModalSluiten` (close pot).

---

## Schermnamen (officiële terminologie)

Gebruik altijd deze namen in FO, TO, code-commentaar en gesprekken. Nooit de bestandsnaam als schermnaam.

### Hoofdschermen (gebruikersflow)

| # | Schermnaam | Huidig component | Route | Tandwiel ⚙️ |
|---|---|---|---|---|
| 1 | **Aanmaken** | `PaginaNieuwPotje` | `/` | ✅ |
| 2 | **Deelnemer** | `ModalDeelnemen` (inline in PaginaPotje) | `/potje/:id` | ❌ |
| 3 | **Storten/Inleggen** | `ModalTransactie` (inline in PaginaPotje) | `/potje/:id` | ❌ |
| 4 | **Overzicht** | `PaginaPotje` (kern) | `/potje/:id` | ✅ |
| 5 | **Eindafrekening** | `PaginaEindafrekening` | `/potje/:id` (inline bij gesloten pot) | ✅ |

### Instellingenschermen (via tandwiel ⚙️)

Het tandwiel staat rechtsboven op scherm 1 (Aanmaken) en scherm 4 (Overzicht). Klikken opent een aparte volledige pagina. De drie sub-schermen zijn bereikbaar vanuit dat instellingenscherm.

| # | Schermnaam | Component | Route |
|---|---|---|---|
| S1 | **Instellingen** | `PaginaInstellingen` (web), `SchermInstellingen` (app) | `/instellingen` |
| S2 | **Open potjes** | `PaginaOpenPotjes` *(nieuw)* | `/instellingen/open` |
| S3 | **Gesloten potjes** | `PaginaGeslotenPotjes` *(nieuw)* | `/instellingen/gesloten` |
| S4 | **Profiel** | `PaginaProfiel` *(nieuw)* | `/instellingen/profiel` |

### Regels schermnamen
- Gebruik **altijd** de schermnaam uit bovenstaande tabel, nooit de componentnaam in gesprekken of documentatie
- Schermen 2 en 3 zijn momenteel modals — dit wordt in een toekomstige iteratie omgebouwd naar eigen routes
- Het tandwiel staat **alleen** op scherm 1 en 4, op geen enkel ander scherm

## Berekenlogica eindafrekening

### Terminologie

| Term | Betekenis |
|---|---|
| `gestort` | Totaal ingelegd door een deelnemer in het potje (virtueel) |
| `betaald` | Wat een deelnemer werkelijk aan de horeca heeft voorgeschoten |
| `aandeel` | Netto bijdrage van de deelnemer (voor weergave op eindafrekening) |
| `verrekening` | `betaald − netto bijdrage` (+ = ontvangt terug, − = moet bijbetalen) |

### Rekenregels

1. **Verrekening = werkelijk betaald − ingelegd** (basisformule)
2. **Afgemelde deelnemers** — vaste bijdrage = volledige inleg. Verrekening = betaald − ingelegd
3. **Actieve deelnemers** — netto bijdrage = ingelegd × factor
   - Factor = resterend voor actieven ÷ totaal ingelegd door actieven
   - Resterend voor actieven = totaal betaald aan horeca − bijdrage afgemelde deelnemers
4. **Cap** — verrekening nooit lager dan `−gestort` (je betaalt nooit meer bij dan je hebt ingelegd)
5. **Tekorten verdwijnen** — worden NIET doorgeschoven naar anderen
6. **Virtueel saldo verdwijnt** — resterend saldo bij sluiting wordt niet verdeeld of teruggestort

### Gelijktijdigheidsregels (bij sluiting)

- **Aanmelden op zelfde moment als sluiting** → deelnemer telt **mee** (actief)
- **Afmelden op zelfde moment als sluiting** → deelnemer telt **niet** mee (afgemeld)
- **Uitzondering: niemand meer actief** (laatste afmelding sluit het potje via trigger) → de deelnemer(s) met het laatste afmeldtijdstip tellen als **actief** en dragen het restant (BS-5, FO 6.16)
- Actief/afgemeld wordt bepaald op basis van `potje.gesloten_op` via `wasActiefOp()`

### Systeemregels

- **V2 (primaire beveiliging)** — databasetrigger blokkeert elke betaling waarbij `SUM(betalingen) > SUM(stortingen)` voor dat potje; advisory lock per potje voorkomt dat gelijktijdige betalingen samen het saldo overschrijden (traject 13)
- **Afmelden alleen mogelijk als `gestort > 0`** — afgedwongen in UI én database (RPC `meld_af`, `NIET_GESTORT`)
- **Geen heractivatie** — afmelden is definitief (RPC `meld_af`; geen UPDATE-recht op `deelnemers`)
- **Transacties zijn onveranderlijk** — geen UPDATE of DELETE (traject 12)
- **Minimaal 2 deelnemers** per potje

### Uitgesloten scenario's

- Afmelden vóór storten — niet mogelijk (systeemregel)
- Betaald > gestort — niet mogelijk (V2 databasetrigger)

### Referentiescenario's (volledige testdekking)

**Scenario A — Vier deelnemers, niemand afgemeld**
```
Alice: ingelegd €25, betaald €36 → factor 0,700 → netto €17,50 → +€18,50
Bob:   ingelegd €35, betaald €20 → netto €24,50 → −€4,50
Charlie: ingelegd €45, betaald €20 → netto €31,50 → −€11,50
David: ingelegd €55, betaald €36 → netto €38,50 → −€2,50
```

**Scenario B — Vier deelnemers, één afgemeld (Charlie)**
```
Charlie afgemeld: vaste bijdrage €25
Resterend actieven: €112 − €25 = €87, factor = 87/135 = 0,6444
Alice: betaald €56, netto €16,11 → +€39,89
Bob:   betaald €24, netto €29,00 → −€5,00
David: betaald €32, netto €41,89 → −€9,89
```

**Scenario C — Vijf deelnemers, twee afgemeld (Bob, David)**
```
Bob afgemeld: €20. David afgemeld: €45. Totaal: €65
Resterend actieven: €90 − €65 = €25, factor = 25/110 = 0,2273
Alice: betaald €30, netto €4,55 → +€25,45
Charlie: betaald €30, netto €10,23 → +€19,77
Eva: betaald €30, netto €10,23 → +€19,77
```

## Foutafhandeling en logging (verplicht)

### Richtlijn
Alle foutmeldingen die zichtbaar zijn voor eindgebruikers moeten worden gelogd via Sentry.
Logs worden periodiek geanalyseerd op terugkerende problemen en trends.

Een fout is pas afgehandeld wanneer:
1. De oorzaak is vastgesteld
2. De code is hersteld
3. Een unit test is toegevoegd die aantoont dat de fout niet opnieuw kan optreden

### Implementatie
Alle zichtbare fouten lopen via `web/src/utils/logFout.js`:
- `logFout(error, context)` — logt naar Sentry met context, geeft vertaalde gebruikerstekst terug
- Sentry is geconfigureerd in `main.jsx` (alleen actief in productie)
- Fouten zonder Sentry-DSN worden alleen naar `console.error` geschreven

### Regels
- Nooit een fout tonen aan de gebruiker zonder deze te loggen
- `vertaalFout()` alleen gebruiken via `logFout()` — niet rechtstreeks aanroepen
- Context meegeven bij logging: minimaal de componentnaam en actie
- Geen persoonlijke data (namen, bedragen) in de Sentry-context

## Regel: Synchronisatie Code ↔ Functioneel Ontwerp (FO)

Bij elke wijziging in de code moet het functioneel ontwerp direct worden bijgewerkt:

1. **Beschrijf de functionele impact** — wat verandert er voor de gebruiker of het systeem?
2. **Bepaal welke FO-sectie geraakt wordt** en update die met:
   - Nieuwe of gewijzigde functionaliteit
   - Gewijzigde validaties
   - UI/UX-wijzigingen
3. **Voeg een regel toe aan de wijzigingslog** met:
   - Datum
   - Wijziging
   - Reden
   - Impact

### Localization & error handling

- All UI text is in Dutch (`nl-NL`)
- `shared/src/formatBedrag.js` — formats/parses currency (accepts both `,` and `.` as decimal separator)
- `shared/src/vertaalFout.js` — translates Supabase/network errors to Dutch user-facing messages
