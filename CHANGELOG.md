# Changelog — Digipot-app

Per app-build: versie, buildnummer, commit waarvan gebouwd is en wat er voor de gebruiker veranderde. De nieuwste build staat bovenaan. Hoe je een build maakt en deze lijst bijwerkt: [docs/RELEASE.md](docs/RELEASE.md).

- **Versie** (`version` in `app/app.config.js`) verandert alleen bij een nieuwe store-release. **Buildnummer** telt EAS automatisch op (`autoIncrement`, `appVersionSource: remote`).
- **Commit** is de commit op `main` waarvan de build gemaakt is. Een build van een niet-gecommitte werkmap is niet toegestaan (zie RELEASE.md stap 3).
- De **website** heeft geen builds: elke merge op `main` gaat via CI automatisch naar Cloudflare Pages. Websitewijzigingen staan in de PR's en in de wijzigingslog van FO/TO, niet hier.
- Alleen wat de gebruiker merkt staat onder *Gewijzigd* en *Opgelost*. Tests, CI en documentatie staan kort onder *Intern*.
- Geen persoonsgegevens, e-mailadressen of gebruikscijfers: deze repo is publiek.

## [Niet gebouwd]

Wijzigingen op `main` na build 3 die de app raken. Bij de volgende build verplaatsen naar een nieuwe kop.

**Opgelost**
- Een wijziging in de eerste seconden na het openen van een potje (bijvoorbeeld een afmelding op een ander apparaat) werd soms pas na verversen zichtbaar (TO 9.41).

## 1.0.0 (3) — 2026-12-12

| | |
|---|---|
| Commit | `5981721` (merge PR #129) |
| Kanaal | TestFlight |
| Vorige build | 1.0.0 (2), `f2c3645` |

**Opgelost**
- Eindafrekening: meldde de laatste deelnemer zich af (waardoor het potje vanzelf sloot), dan stond er een niet-bestaande schuld "moet bijbetalen" naast "Alles vereffend". De laatste afmelder telt nu als actief en draagt het restant (BS-5, PR #114, FO 6.16).
- Overzicht toonde € 0,00 na meedoen via een gedeelde link; het herlaadt nu na het meedoen (I15, PR #112).
- Live-updates: een wijziging vlak na het openen van een potje of tijdens een verbroken verbinding kwam niet binnen. Het scherm herlaadt nu zodra de live-verbinding (weer) staat (PR #118, FO 6.20). Het laadscherm bleef daarna soms lang staan bij herhaald herverbinden; ook opgelost (PR #120, FO 6.21).
- Instellingen: weigert de telefoon de browser te openen voor Privacyverklaring of Hulp en contact, dan verschijnt een melding met het adres in plaats van niets. Hetzelfde voor de knop naar de telefooninstellingen op Profiel (SCHULD I16, PR #124, FO 6.28). Gevonden via Sentry tijdens de Apple-betareview van build 2.

**Toegankelijkheid**
- VoiceOver las de naam van een invoerveld twee keer voor, en een tik op het label boven een veld zette de cursor niet in het veld. Labels zijn nu verborgen voor de schermlezer; het veld zelf draagt de naam (Aanmaken, Deelnemer, Storten, Profiel, Betaling; PR #112).

**Intern**
- Native e2e-tests met Maestro op een iOS-simulator in CI: aanmaken, meedoen via link, live-updates, betalen, afmelden, sluiten (PR #112, #128).
- Coverage-gate per pakket (PR #121), tests op de echte code in plaats van kopieën (PR #119, #122, #123, #125–#127), automatische WCAG-scan van de website (PR #129). Geen gedragswijziging in de app.

## 1.0.0 (2) — 2026-12-11

| | |
|---|---|
| Commit | `f2c3645` (merge PR #111) |
| Kanaal | TestFlight; ingediend voor Apple-betareview (externe testers) |
| Vorige build | 1.0.0 (1) |

**Opgelost**
- Storten: het stortenscherm kreeg geen live-updates en Sentry meldde een fout, omdat het potjescherm eronder een realtime-kanaal met dezelfde naam had. Elk scherm heeft nu een eigen kanaal (Sentry DIGIPOT-APP-1, PR #111, TO 9.20).

**Intern**
- `app/eas.json`: lege API-sleutelvelden weg, zodat `eas submit` niet meer faalt (PR #110). Geen invloed op de app zelf.

## 1.0.0 (1) — 2026-12-11

| | |
|---|---|
| Commit | waarschijnlijk `2f68166` (merge PR #109); app-code gelijk aan `a226e64` |
| Kanaal | TestFlight, interne groep |

Eerste store-build. Bevat de volledige app tot en met traject 14: Aanmaken, Deelnemer, Storten, Overzicht met Betaling, Afmelden en Pot sluiten, Eindafrekening met vereffening en Tikkie-knop, Instellingen (Open potjes, Gesloten potjes, Profiel), anonieme sessie in de Keychain, deellinks, alleen-lezen voor niet-deelnemers en de vergrendelingen uit de securityreview van 9 december.

*Commit:* build 1 is gemaakt op 11 december tussen de merge van PR #109 (`2f68166`) en PR #110 (`a226e64`). PR #110 wijzigde alleen `eas.json`, dus de app-code is in beide commits gelijk; welke van de twee het precies was, maakt voor de inhoud niet uit. Vanaf build 2 is de commit exact vastgelegd.
