# Digipot in de App Store en Google Play

**Versie:** 1.0 — 2026-12-05 (traject 10)

Alles wat nodig is om Digipot in te dienen. Wat in de repo kan, staat klaar; dit document beschrijft wat je nog moet invullen of aanklikken.

---

## 1. Checklist — als de gegevens binnen zijn

### Eenmalig: Expo / EAS
1. `npm install -g eas-cli` en `eas login` (account **beekelaar**).
2. In `app/`: `eas init` → noteer het project-ID. Zet het als `EAS_PROJECT_ID` in `.env.local` én in de EAS-omgevingsvariabelen (stap 3).
3. EAS-omgevingsvariabelen voor `preview` en `production` (`eas env:create`, zichtbaarheid **plain text** tenzij anders vermeld):
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`, `APP_SENTRY_DSN`, `EAS_PROJECT_ID`
   - `SENTRY_AUTH_TOKEN` — **secret** (Sentry → Settings → Auth Tokens → organisatietoken met `project:releases`). Voor het uploaden van sourcemaps.
   - **Nooit** `SUPABASE_SERVICE_ROLE_KEY` (de app weigert te bouwen als de anon key een geheime sleutel blijkt).

### iOS (account van je broer)
4. Uitnodiging accepteren als **App Manager** of **Admin** in App Store Connect.
5. Certificaten en profielen: `eas credentials -p ios` (laat EAS ze aanmaken; vereist Admin, of je broer doet deze stap).
6. App aanmaken in App Store Connect: naam **Digipot** (of alternatief als bezet), bundle ID `nl.digipotapp.app`, SKU `digipot`, primaire taal Nederlands.
7. App Store Connect API-sleutel (Users and Access → Integrations → Keys, rol App Manager). **Nooit in de repo of chat.** Lokaal bewaren, bijv. `~/.appstoreconnect/AuthKey_<KEYID>.p8`, en in de shell:
   ```bash
   export ASC_API_KEY_PATH=~/.appstoreconnect/AuthKey_XXXX.p8
   export ASC_API_KEY_ISSUER_ID=<issuer-id>
   export ASC_API_KEY_ID=<key-id>
   ```
8. GitHub-secret `APPLE_TEAM_ID` = Team ID (10 tekens). De volgende deploy publiceert `/.well-known/apple-app-site-association`.
9. Bouwen en indienen (in `app/`): `eas build -p ios --profile production` en daarna `eas submit -p ios --profile production`.
10. In App Store Connect: teksten (§2), schermafbeeldingen, privacylabels (§3), review-notities (§2.5) → **Submit for Review**.

### Android (eigen account)
11. Google Play-ontwikkelaarsaccount aanmaken (persoonlijk of als Capica B.V. — bij een organisatieaccount vervalt de verplichte gesloten test).
12. App aanmaken, package `nl.digipotapp.app`. `eas build -p android --profile production` → eerste `.aab` **handmatig** uploaden in de Play Console (track Gesloten test).
13. Gesloten test met **minimaal 12 testers, 14 dagen** (vereist voor nieuwe persoonlijke accounts), daarna productie aanvragen.
14. Play Console → App-integriteit → App-ondertekening: kopieer de SHA-256-vingerafdruk(ken) → GitHub-secret `ANDROID_SHA256_FINGERPRINTS` (komma-gescheiden). De volgende deploy publiceert `/.well-known/assetlinks.json`.
15. Service-account (Play Console → API-toegang) voor `eas submit`: JSON lokaal, `export GOOGLE_SERVICE_ACCOUNT_KEY_PATH=...`.
16. Data safety-formulier (§4), contentbeoordeling, doelgroep (18+ niet nodig; "niet voor kinderen").

### Vóór indienen (beide)
17. **digipotapp.nl live** op Cloudflare Pages (SCHULD I2): `https://digipotapp.nl/privacy` en `/support` moeten bereikbaar zijn.
18. Migratie `20261205000000_transactielog_bewaartermijn.sql` toegepast (SCHULD I8) — anders klopt de bewaartermijn in de privacyverklaring niet.
19. Sentry-project `digipot-app`: Settings → Security & Privacy → **Prevent Storing of IP Addresses** aan.
20. Verwerkersovereenkomsten (DPA) geaccepteerd bij Supabase, Sentry, PostHog en Cloudflare (staat in de privacyverklaring).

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
