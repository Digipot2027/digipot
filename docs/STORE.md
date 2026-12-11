# Digipot in de App Store en Google Play

**Versie:** 1.6 — 2026-12-11 (privacyverklaring 2.0: stap 22 PostHog-IP en stap 23 bewaartermijnen toegevoegd)

Alles wat nodig is om Digipot in te dienen. Wat in de repo kan, staat klaar; dit document beschrijft wat je nog moet invullen of aanklikken.

---

## 1. Checklist — als de gegevens binnen zijn

### Eenmalig: Expo / EAS
1. `npm install -g eas-cli` en `eas login` (account **beekelaar**).
2. ~~`eas init`~~ — gedaan op 2026-12-09: project @beekelaar/digipot, ID `5c71b738-8db5-4def-816c-bea8f630dacf`, vast in `app/app.config.js`.
3. EAS-omgevingsvariabelen voor `preview` en `production` (`eas env:create`, zichtbaarheid **plain text** tenzij anders vermeld):
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`, `APP_SENTRY_DSN`
   - `SENTRY_AUTH_TOKEN` — **secret** (Sentry → Settings → Auth Tokens → organisatietoken met `project:releases`). Voor het uploaden van sourcemaps.
   - **Nooit** `SUPABASE_SERVICE_ROLE_KEY` (de app weigert te bouwen als de anon key een geheime sleutel blijkt).

### iOS (account van je broer)
4. ~~Uitnodiging accepteren als **App Manager** of **Admin** in App Store Connect.~~ — gedaan op 2026-12-11: rol **App Manager** in team Capica B.V., inclusief het recht *Create and delete certificates and profiles*.
5. ~~Certificaten en profielen~~ — gedaan op 2026-12-11: aangemaakt door `eas build` bij de eerste iOS-build (team J6P3R2FVUJ), beheerd door EAS.
6. ~~App aanmaken in App Store Connect~~ — gedaan op 2026-12-11: naam **Digipot**, bundle ID `nl.digipotapp.app` (geregistreerd), SKU `digipot-ios`, primaire taal Nederlands, User Access *Limited Access*. Apple ID van de app: **6846003044**, staat als `"ascAppId"` in `app/eas.json` (`submit.production.ios`). Daardoor gebruikt `eas submit` dit app-record en probeert het geen nieuwe app aan te maken.
7. Uploaden naar App Store Connect: `app/eas.json` bevat bewust **geen** API-sleutelvelden (lege `$ASC_API_KEY_*`-verwijzingen lieten `eas submit` falen met *"is not allowed to be empty"*). `eas submit` vraagt bij de eerste keer om in te loggen met je Apple ID en om een App Store Connect API-sleutel. Mag je rol geen teamsleutel aanmaken (App Manager), kies dan **Use an existing API key** met een *individuele* sleutel (App Store Connect → Users and Access → Integrations → Individual Keys) of laat je broer een teamsleutel maken. EAS bewaart de sleutel daarna bij het project; de `.p8` hoort **nooit in de repo of chat**.
8. GitHub-secret `APPLE_TEAM_ID` = `J6P3R2FVUJ` (Team ID van Capica B.V.; staat al als `appleTeamId` in `app/eas.json`). De volgende deploy publiceert `/.well-known/apple-app-site-association`.
9. Bouwen en uploaden (in `app/`): `npx eas-cli@latest build -p ios --profile production` en daarna `npx eas-cli@latest submit -p ios --latest`. Eerste build geslaagd op 2026-12-11. De build komt in **TestFlight**, nog niet in de App Store.
10. **Testen in TestFlight (verplicht vóór indienen):**
    - App Store Connect → TestFlight → interne testers: jezelf (en je broer) toevoegen. Interne tests hebben geen Apple-review nodig; de build is na verwerking (±15–30 min) beschikbaar.
    - TestFlight-app op je iPhone → Digipot installeren.
    - Doorloop de testlijst in §5. Alles groen? Door naar stap 11. Iets mis? Melden, fix, nieuwe build (het buildnummer loopt automatisch op), opnieuw testen.
11. In App Store Connect: teksten (§2), schermafbeeldingen, privacylabels (§3), review-notities (§2.5), de geteste build kiezen → **Submit for Review**.

### Android (eigen account)
12. Google Play-ontwikkelaarsaccount aanmaken (persoonlijk of als Capica B.V. — bij een organisatieaccount vervalt de verplichte gesloten test).
13. App aanmaken, package `nl.digipotapp.app`. `eas build -p android --profile production` → eerste `.aab` **handmatig** uploaden in de Play Console (track Gesloten test).
14. Gesloten test met **minimaal 12 testers, 14 dagen** (vereist voor nieuwe persoonlijke accounts), daarna productie aanvragen.
15. Play Console → App-integriteit → App-ondertekening: kopieer de SHA-256-vingerafdruk(ken) → GitHub-secret `ANDROID_SHA256_FINGERPRINTS` (komma-gescheiden). De volgende deploy publiceert `/.well-known/assetlinks.json`.
16. Service-account (Play Console → API-toegang) voor `eas submit`: JSON lokaal, `export GOOGLE_SERVICE_ACCOUNT_KEY_PATH=...`.
17. Data safety-formulier (§4), contentbeoordeling, doelgroep (18+ niet nodig; "niet voor kinderen").

### Vóór indienen (beide)
18. **digipotapp.nl live** op Cloudflare Pages (SCHULD I2): `https://digipotapp.nl/privacy` en `/support` moeten bereikbaar zijn.
19. ~~Migratie bewaartermijn controlelog~~ — toegepast op 2026-12-05 (SCHULD I8).
20. Sentry-projecten `digipot-app` én het webproject: Settings → Security & Privacy → **Prevent Storing of IP Addresses** aan.
21. Verwerkersovereenkomsten (DPA) geaccepteerd bij Supabase, Sentry, PostHog en Cloudflare (staat in de privacyverklaring).
22. PostHog-project (EU): Settings → Project → **Discard client IP data** aan. `$ip: null` in de client is geen garantie; de privacyverklaring belooft "zonder IP-adres".
23. Bewaartermijnen kloppen met de privacyverklaring 2.0: Sentry-foutmeldingen max. 90 dagen (Team-plan; Developer 30), PostHog max. 1 jaar (gratis plan; bij een betaald plan inkorten naar 1 jaar), Supabase-logs max. 7 dagen.

---

## 2. App Store-teksten (NL)

| Veld | Tekst |
|---|---|
| Naam (max 30) | Digipot |
| Ondertitel (max 30) | Samen een potje, eerlijk delen |
| Categorie | Financiën (secundair: Lifestyle) |
| Privacy-URL | https://digipotapp.nl/privacy |
| Support-URL | https://digipotapp.nl/support |
| Copyright | 2026 Capica B.V. |
| Trefwoorden (max 100) | potje,groep,kosten,delen,splitsen,vrijmibo,kroeg,borrel,rekening,tikkie,afrekenen,vrienden |

**Promotietekst (max 170):** Op stap met vrienden? Leg samen in, betaal uit één potje en zie aan het eind precies wie wat terugkrijgt.

**Beschrijving:**
> Met Digipot houd je op een avond uit met vrienden of collega's één gezamenlijk potje bij.
>
> • Maak een potje en deel de link — meedoen kan meteen, ook zonder app.
> • Iedereen legt geld in de pot; wie aan de bar betaalt, registreert dat.
> • Je ziet live hoeveel er nog in de pot zit en wat het gemiddelde per persoon is.
> • Ga je eerder weg? Meld je af en tel niet meer mee voor nieuwe rondes.
> • Sluit het potje en zie direct wie geld terugkrijgt en wie moet bijbetalen, met het kleinste aantal overboekingen.
>
> Geen account nodig, geen advertenties. Digipot is een administratie: er gaat geen echt geld door de app — afrekenen doe je zelf, bijvoorbeeld met een betaalverzoek.

### 2.5 Review-notities voor Apple
> Digipot is a shared-expense tracker for a group night out. "Storten" (deposit) and "Betaling" (payment) are bookkeeping entries only: no money is transferred, stored or processed by the app, and there are no in-app purchases. Users are anonymous (Supabase anonymous auth, no account, no login needed).
>
> How to test: open the app → enter a pot name → "Potje aanmaken" → choose a name → pick €20 → "storten". On the overview tap "Betaling" and enter €12,50. To see the settlement, tap "Pot sluiten" and confirm. The share button opens the iOS share sheet with a link to the pot; invitees without the app can join on the web.
>
> Native functionality beyond the website (guideline 4.2): native share sheet, secure on-device storage (Keychain) for the anonymous session, live updates while the app is open, pull-to-refresh, VoiceOver and Dynamic Type support, and universal links to open shared pots directly in the app.

**Leeftijdsclassificatie:** alle vragen "Nee" → 4+. (Geen gokken: er worden geen inzetten of prijzen gespeeld.)

**Schermafbeeldingen:** iPhone 6,9" (1320×2868) verplicht; maak ze met de simulator (iPhone 17 Pro Max) van: Aanmaken, Overzicht met deelnemers, Storten, Eindafrekening.

---

## 3. App Store-privacylabels ("App Privacy")

Moet overeenkomen met `app/config/privacyManifest.js` en de privacyverklaring.

**Do you or your third-party partners collect data from this app?** Ja.
**Tracking:** Nee, voor alle categorieën.

| Categorie › type | Gebruikt voor | Gekoppeld aan identiteit? |
|---|---|---|
| Contact Info › **Name** | App Functionality | Ja (via de anonieme gebruikers-ID) |
| Identifiers › **User ID** | App Functionality | Ja |
| Financial Info › **Other Financial Info** | App Functionality | Ja |
| Diagnostics › **Crash Data** | App Functionality | Nee |
| Diagnostics › **Performance Data** | App Functionality | Nee |
| Usage Data › **Product Interaction** | Analytics | Nee |

Niet verzameld: e-mail, telefoon, locatie, contacten, foto's, zoekgeschiedenis, browsegeschiedenis, apparaat-ID's (de lokale device-ID verlaat het toestel niet), aankopen, gezondheid, gevoelige info.

---

## 4. Google Play — Data safety

- Gegevens verzameld of gedeeld: **Ja, verzameld; niet gedeeld** met derden (verwerkers tellen niet als delen).
- Versleuteld tijdens overdracht: **Ja** (HTTPS).
- Verzoek tot verwijdering: **Ja**, via e-mail (privacyverklaring); daarnaast automatisch na 7 dagen.

| Type | Verzameld | Verplicht | Doel |
|---|---|---|---|
| Persoonlijke info › Naam | Ja | Ja | App-functionaliteit |
| Persoonlijke info › Gebruikers-ID's | Ja | Ja | App-functionaliteit |
| Financiële info › Overige financiële info | Ja | Ja | App-functionaliteit |
| App-info en -prestaties › Crashlogs, Diagnostiek | Ja | Ja | App-functionaliteit |
| App-activiteit › App-interacties | Ja | Ja | Analyse |

Doelgroep: 16+; niet bedoeld voor kinderen. Advertenties: nee.

---

## 5. Testlijst TestFlight (iOS) en gesloten test (Android)

Op de echte app, niet in Expo Go. Twee toestellen of twee personen voor de stappen met "B".

| # | Stap | Verwacht |
|---|---|---|
| 1 | App openen | Splash met het glas, daarna Aanmaken. Geen crash. |
| 2 | Potje aanmaken ("Test 1") | Je komt op Deelnemer. |
| 3 | Naam kiezen en meedoen | Je komt op Storten. |
| 4 | €20 storten | Bevestiging, terug naar Overzicht: "€ 20,00 in de pot". |
| 5 | Vrienden uitnodigen | iOS-deelmenu opent met een link op digipotapp.nl. |
| 6 | B opent de link (zodra digipotapp.nl live is) | Met app: opent direct in de app. Zonder app: webversie. B doet mee en stort €10. |
| 7 | A kijkt naar Overzicht | B en €10 verschijnen vanzelf (live). |
| 8 | A: Betaling €12,50 | Toast "Betaling van € 12,50 geregistreerd." Saldo € 17,50. |
| 9 | A: betaling van €100 | Melding "niet genoeg saldo". |
| 10 | B: Afmelden | Waarschuwing met achtergelaten bedrag; daarna "Afgemeld" bij B. |
| 11 | A: Pot sluiten | Eindafrekening op beide toestellen; Tikkie-knop opent Tikkie of tikkie.me. |
| 12 | Tandwiel → Gesloten potjes | "Test 1" met jouw verrekening. |
| 13 | Profiel: naam opslaan; nieuw potje → Deelnemer | Naam staat al ingevuld. |
| 14 | Instellingen → Privacyverklaring / Hulp | Pagina's openen in de browser. |
| 15 | iOS-tekstgrootte op maximaal | Alles leesbaar, niets afgesneden. |
| 16 | VoiceOver aan, stap 2–4 | Knoppen en meldingen worden voorgelezen. |
| 17 | Vliegtuigmodus aan op Overzicht | Banner "Verbinding verbroken"; uit → "Verbinding hersteld". |
| 18 | App sluiten en heropenen | Je potjes staan nog onder Open/Gesloten potjes (sessie bewaard). |
| 19 | Sentry (na een build met DSN) | Geen onverwachte fouten in project `digipot-app`. |
