# Technisch Ontwerp — Digipot

**Versie:** 9.44
**Datum:** 2026-12-31
**Status:** Actueel
**Auteur:** Projectteam Digipot

---

## Inhoudsopgave

1. Systeemoverzicht
2. Stack en dependencies
3. Projectstructuur
4–17. Routering t/m Toegankelijkheid
18. Testen
19. Build en deployment
20. Uitgestelde functionaliteit — Multicurrency
21. Wijzigingslog
22. Cloudflare Worker — Lifecycle Cron (vervallen)
23. Supabase Edge Functions — Lifecycle
24. Technische schuld

---

## 1. Systeemoverzicht

Digipot is een client-side applicatie die communiceert met een Supabase-backend (PostgreSQL + Realtime). Er is geen eigen server; gebruikers loggen anoniem in (Supabase anonymous auth) en RLS werkt op `auth.uid()`. Er zijn twee clients op dezelfde backend:

- **Web** — SPA (React + Vite) op Cloudflare Pages.
- **App** — native iOS/Android-app (Expo / React Native), sinds TO 9.2. Zelfde Supabase-project, zelfde anonieme login en RLS; reken- en validatielogica uit `@digipot/shared`.

```
Browser (React SPA)  ─┐
iOS/Android (Expo)   ─┤   beide met @digipot/shared
    │
    ├── Supabase REST API  (CRUD via postgrest)
    ├── Supabase Realtime  (WebSocket — Postgres Changes)
    ├── Sentry             (foutlogging, alleen productie; web: @sentry/react, app: @sentry/react-native)
    └── PostHog            (gebruiksevents, EU, alleen productie)

pg_cron (in Supabase DB)
    │  (alleen directe SQL-jobs; Edge Function-jobs opgeheven in TO 9.17)
    ├── lifecycle_sluit_verlopen_potjes()          (elk kwartier)
    ├── lifecycle_verwijder_oude_potjes()          (03:00 UTC)
    ├── internal.verwijder_healthcheck_potjes()    (03:30 UTC)
    ├── internal.verwijder_oude_transactielog()    (03:45 UTC)
    └── internal.verwijder_oude_anonieme_gebruikers() (03:50 UTC)
```

---

## 2. Stack en dependencies

| Onderdeel | Technologie | Versie |
|---|---|---|
| Framework | React | 19 |
| Router | React Router | 7 |
| Bundler | Vite | ^8.4 |
| Backend | Supabase (PostgreSQL + Realtime) | — |
| Foutlogging | Sentry (`@sentry/react`) | — |
| Analytics | PostHog (`posthog-js`) | — |
| Icoonbibliotheek | Lucide React (`lucide-react`) | — |
| Testen (unit) | Vitest + @testing-library/react | ^5.1 |
| Testen (e2e) | Playwright | ^1.52 |
| Test-DOM | @testing-library/jest-dom | — |
| Testomgeving (unit) | jsdom | — |
| TypeScript | Nee | — |
| UI-library | Nee (eigen CSS-variabelen) | — |
| Global state | Nee (lokale state per hook/component) | — |

**App (`app/`, sinds TO 9.2)** — versies volgen de Expo SDK (`bundledNativeModules.json`); React wordt in web én app exact op 19.3.0 gezet, zodat er in de monorepo maar één React-kopie is (React Native vereist een exacte match met zijn renderer).

| Onderdeel | Technologie | Versie |
|---|---|---|
| Framework | Expo SDK | ~58.1 |
| Runtime | React Native (Hermes) | 0.88.1 |
| React | React | 19.3.0 |
| Navigatie | Expo Router (bestandsgebaseerd, `app/src/app/`) | ~58.0 |
| Beveiligde opslag | expo-secure-store (Keychain / Keystore) | ~58.0 |
| UUID | expo-crypto (`randomUUID`) | ~58.0 |
| Foutlogging | `@sentry/react-native` | ~8.28 |
| Analytics | `posthog-react-native` | ^5.0 |
| Iconen | `@expo/vector-icons` (Ionicons) | ^15.0 |
| Splash | `expo-splash-screen` | ~58.0 |
| Backend-client | `@supabase/supabase-js` | ^2.104 |
| Testen (unit) | Vitest (Node, native modules gemockt) | ^5.1 |

### Lucide React — icoonconventies

- Iconen worden geïmporteerd als named imports: `import { ArrowUp, Lock } from 'lucide-react'`
- Standaard grootte: `size={16}` inline, `size={20}` voor headers en navigatie, `size={22}` voor terugknoppen
- Standaard strokeWidth: `strokeWidth={1.5}` voor decoratieve icons, `strokeWidth={2}` voor functionele icons
- Alle iconen krijgen `aria-hidden="true"` — de toegankelijke naam zit altijd op de omliggende knop
- Tree-shaking via Vite/Rollup — ongebruikte icons worden niet gebundeld

### Omgevingsvariabelen (`.env.local`)

`.env.local` staat in de **repo-root**, niet in `web/`. `web/vite.config.js` zet `envDir: '..'`, zodat één bestand gedeeld wordt door web en de native app. `.env.local` wijst naar **productie** en wordt door de e2e-tests bewust niet gelezen: die gebruiken `.env.e2e.local` (testdatabase, zie §18 *Testdatabase*). Beide vallen onder `.gitignore` (`.env.local`, `.env.*.local`).

| Variabele | Gebruik |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project-URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anonieme sleutel (publiek) |
| `VITE_SENTRY_DSN` | Sentry DSN (optioneel, alleen productie) |
| `VITE_POSTHOG_KEY` | PostHog project API key (alleen productie) |
| `VITE_POSTHOG_HOST` | PostHog host (`https://eu.i.posthog.com`) |
| `APP_SENTRY_DSN` | Sentry DSN van de app (apart Sentry-project, React Native; optioneel) |

**App:** `app/app.config.js` laadt dezelfde `.env.local` en zet via `app/config/publiekeConfig.js` uitsluitend een allowlist in `extra` (`supabaseUrl`, `supabaseAnonKey`, `sentryDsn`, `posthogKey`, `posthogHost`). Alles in `extra` is leesbaar in de app; `SUPABASE_SERVICE_ROLE_KEY` en andere geheimen komen er nooit in. Is de "anon key" een `service_role`-JWT of `sb_secret_…`-sleutel, dan weigert de config te laden. Geborgd door `app/test/publiekeConfig.test.js`.

---

## 3. Projectstructuur

Sinds TO 9.0 is de repo een **npm-workspaces monorepo**. Doel: de webversie en de toekomstige native app (Expo/React Native) delen exact dezelfde reken-, validatie- en foutlogica, zodat er nooit twee versies van `berekenSaldi` kunnen ontstaan.

```
digipot/
├── package.json              ← workspace-root: lint + scripts die doorverwijzen naar web/shared
├── package-lock.json         ← één lockfile voor alle workspaces
├── eslint.config.js          ← lint voor web/, shared/, app/ en scripts/
├── .env.local                ← (niet in git) gedeeld door web en app
├── .github/
│   ├── ISSUE_TEMPLATE/periodieke_audit.md
│   ├── workflows/ci.yml      ← test → e2e (in web/) → deploy web/dist
│   ├── workflows/health.yml
│   ├── workflows/app-e2e.yml ← iOS-simulatorbuild + Maestro (TO 9.29)
│   └── dependabot.yml
├── docs/                     ← FO.md, TO.md, SCHULD.md
├── scripts/                  ← controleer-patronen.js, pre-commit/pre-push hooks
├── smoke/                    ← smoke tests (runner.mjs, t1–t10)
├── supabase/migrations/
├── shared/                   ← @digipot/shared — platformonafhankelijke logica
│   ├── package.json          ← exports "./*" → "./src/*.js"
│   ├── vitest.config.js      ← environment: node (geen jsdom)
│   ├── src/
│   │   ├── berekenEindafrekening.js
│   │   ├── berekenHelpers.js
│   │   ├── berekenSaldi.js
│   │   ├── berekenVereffening.js
│   │   ├── constants.js
│   │   ├── deelUrl.js              ← PRODUCTIE_URL + bouwPotjeUrl() (TO 9.2)
│   │   ├── formatBedrag.js
│   │   ├── foutClassificatie.js    ← naarError, bepaalFoutCode, isGebruikersFout (TO 9.2)
│   │   ├── realtimeReducers.js     ← dedup/sortering realtime-events (TO 9.2)
│   │   ├── transactieRegels.js     ← controleerTransactie, meldingVoorTransactieCode, isIdempotentieDuplicaat (TO 9.3)
│   │   ├── mijnPotjes.js           ← verrijkMijnPotjes (saldo / mijn verrekening voor S2/S3, TO 9.4)
│   │   ├── requestTimeout.js
│   │   ├── tijdUtils.js
│   │   ├── valideer.js
│   │   └── vertaalFout.js
│   └── test/                 ← unit tests van bovenstaande modules
└── web/                      ← @digipot/web — React/Vite webapp (Cloudflare Pages)
    ├── package.json
    ├── index.html
    ├── vite.config.js        ← envDir: '..'
    ├── playwright.config.js
    ├── public/               ← _headers, _redirects, iconen
    ├── e2e/                  ← Playwright specs pw1–pw14
    └── src/
        ├── components/       ← DeelKnop, DeelnemerDetailSheet, DeelnemerRij, ErrorBoundary, Modal*
        ├── hooks/            ← useFocusTrap, useMijnPotjes, usePotje, usePotjeActies
        ├── pages/            ← Pagina* (schermen 1, 4, 5, S1–S4, Storten, NietGevonden)
        ├── utils/            ← platformspecifiek: deelLink, formulierBuffer, logFout, logMelding, storage
        └── test/             ← tests van web-specifieke code
└── app/                      ← @digipot/app — Expo/React Native (iOS + Android), TO 9.2
    ├── package.json          ← main: expo-router/entry
    ├── app.config.js         ← naam, bundle ID nl.digipotapp.app, extra (allowlist)
    ├── config/publiekeConfig.js
    ├── config/e2eOmgeving.js ← vangnet e2e-build: alleen Digipot-test, geen telemetrie (TO 9.29)
    ├── e2e/                  ← Maestro: flows/*.yaml, scripts/*.js (GraalJS), opruimen.mjs (TO 9.29)
    ├── vitest.config.mjs     ← Node, native modules gemockt
    ├── test/                 ← unit tests platformlaag
    └── src/
        ├── app/              ← Expo Router-routes: _layout, index (Aanmaken), potje/[id]/index (SchermPotje), potje/[id]/storten, instellingen/{index,open,gesloten,profiel}, +not-found
        ├── schermen/         ← SchermAanmaken, SchermPotje (kiest Deelnemer/Overzicht/Eindafrekening), SchermDeelnemer, SchermOverzicht, SchermStorten, SchermEindafrekening, SchermOngeldigeLink, SchermInstellingen, SchermMijnPotjes (S2/S3), SchermProfiel
        ├── sheets/           ← SheetBetaling, SheetAfmelden, SheetSluiten (bottom sheets)
        ├── acties/           ← potjeActies: deelnemen, registreerTransactie, sluitPotje, meldAf (pure async, Supabase geïnjecteerd)
        ├── componenten/      ← Knop, Kaart, Melding, Foutmelding, Toast, BottomSheet, Laden, Kop, Tandwiel, NavRij
        ├── hooks/            ← usePotje (lezen + realtime), useMijnPotjes (S2/S3), useAankondiging (VoiceOver)
        ├── config/omgeving.js← leest extra via expo-constants
        ├── utils/            ← platformlaag: storage, deviceId, logFout, logMelding, posthogConfig, sentry, deelLink, openTikkie, openWebpagina, openTelefoonInstellingen, potjeIdUitRoute
        ├── supabaseClient.js
        └── thema.js          ← kleuren uit web/src/index.css (WCAG-waarden)
```

### Regels voor `shared/`

| Regel | Waarom | Hoe afgedwongen |
|---|---|---|
| Geen browser-API's (`window`, `document`, `navigator`, `localStorage`, `sessionStorage`) | Bestaan niet in React Native | ESLint-config voor `shared/src/` heeft alleen ES-globals (+ timers) → `no-undef` |
| Geen React, Sentry, PostHog of Supabase-client | Platformkeuze hoort bij web/app; shared blijft puur | Geen dependencies in `shared/package.json` |
| Tests draaien in Node, niet in jsdom | Bewijst dat de code zonder browser werkt | `shared/vitest.config.js`: `environment: 'node'` |

Import vanuit web (en straks app): `import { berekenSaldi } from '@digipot/shared/berekenSaldi'`.

Platformspecifieke modules (`storage`, `deelLink`, `formulierBuffer`, `logFout`, `logMelding`) blijven in `web/src/utils/`. De app heeft eigen implementaties in `app/src/utils/` met dezelfde interface — zie §3a.

### 3a. Platformlaag app (TO 9.2)

| Module | Web | App | Verschil |
|---|---|---|---|
| `storage` | localStorage | expo-secure-store, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` | Zelfde synchrone API (`getItem`/`setItem`/`removeItem`). Extra: `sessieOpslag` (async) voor de Supabase-sessie. |
| `sessieOpslag` | n.v.t. (supabase-js gebruikt localStorage) | Sessie in delen van ≤ 1800 tekens, max. 20 | SecureStore is per waarde ~2 KB betrouwbaar. Opbouw `<key>.meta` = `{g,n}` + `<key>.<g>.<i>`; schrijven naar de andere generatie en dan `meta` in één write omzetten → een crash laat altijd een complete sessie achter. |
| `deviceId` | `useDeviceId()` | `haalDeviceId()` met expo-crypto | Hermes heeft geen gegarandeerde `crypto.randomUUID`. Nog door geen scherm gebruikt (nodig voor S2/S3). |
| `logFout` | `@sentry/react` | `@sentry/react-native` | Classificatie gedeeld via `@digipot/shared/foutClassificatie`. Dev-check via `__DEV__`. |
| `logMelding` | posthog-js | posthog-react-native | Extra property `platform: 'app'`, `$ip: null`. Client lui aangemaakt, alleen buiten `__DEV__` en met sleutel. |
| `posthogConfig` | `bouwPosthogConfig()` | `bouwPosthogOpties()` | Zelfde privacy; app: `persistence: 'memory'` (geen PostHog-ID op toestel), `disableRemoteFeatureFlags`, `disableSurveys`, `disableGeoip`, `errorTracking.autocapture: false`. |
| `sentry` | `Sentry.init` in `main.jsx` | `bouwSentryOpties()` + `startSentry()` in `_layout` | Ook `attachScreenshot`/`attachViewHierarchy` uit (kunnen namen en bedragen tonen). |
| `deelLink` | `navigator.share` / klembord, URL = `window.location.href` | `Share.share`, URL = `bouwPotjeUrl(potjeId)` op `https://digipotapp.nl` | Vierde parameter `potjeId`. iOS: `url` apart; Android: link in `message`. `dismissedAction` = geen fout. |
| `formulierBuffer` | sessionStorage | — | Niet nodig: het Storten-scherm blijft bij een fout staan met het gekozen bedrag, en de idempotency-sleutel maakt opnieuw versturen veilig. |
| `openTikkie` | `window.location` + visibilitychange-timer | `Linking.openURL('tikkie://')`, bij reject `https://tikkie.me` | Geen `canOpenURL` (vereist `LSApplicationQueriesSchemes`, kan niet in Expo Go). |
| `openWebpagina` | `<a href>` (geen fout mogelijk in de app-zin) | `Linking.openURL(url)` binnen try/catch; geeft `'geopend'`, `'mislukt'` of `'ongeldig'` en gooit nooit | Alleen `https://`-adressen (geen `javascript:`, `tel:` of app-schema's). `leesbaarAdres()` maakt er `digipotapp.nl/privacy` van voor de foutmelding. Schermen, componenten en routes roepen `Linking.openURL` nooit rechtstreeks aan (geborgd met een statische test). |
| `openTelefoonInstellingen` | n.v.t. | `Linking.openSettings()` binnen try/catch; `'geopend'` of `'mislukt'`, gooit nooit | Gebruikt door Profiel (tekstgrootte). Bij `mislukt` een `Foutmelding` en PostHog `fout_instellingen_openen_mislukt`. |
| `useAankondiging` | n.v.t. (aria-live) | `AccessibilityInfo.announceForAccessibility` op iOS | `accessibilityLiveRegion` werkt alleen op Android; zonder dit hoort VoiceOver fouten en toasts niet (WCAG 4.1.3). Gebruikt door Foutmelding, Melding (dringend) en Toast. |

**Supabase-client (app):** `storage: sessieOpslag`, `storageKey: 'digipot-auth'`, `detectSessionInUrl: false`; auto-refresh alleen op de voorgrond (`AppState`). `sessieKlaar` (promise van `bootstrapAnonAuth`) wordt afgewacht vóór de eerste INSERT en vóór het abonneren op realtime, zodat RLS de sessie al kent. Geen `react-native-url-polyfill`: Expo levert een URL-global.

**Routes en invoer:** `potje/[id]` valideert het ID als UUID v4 vóór er een query, realtime-filter of deellink mee gebouwd wordt (het ID kan via een externe deeplink binnenkomen; scheme `digipot://`). Ongeldig → `SchermOngeldigeLink`.

**usePotje (app):** zelfde queries en zes realtime-events als web; reducers uit `@digipot/shared/realtimeReducers`. Online-status uit de kanaalstatus (geen window-events). **Kanaalnaam per hook-instantie (TO 9.20):** `uniekeKanaalNaam(`potje-<id>`)` uit `@digipot/shared/realtimeKanaal` voegt een volgnummer toe. Nodig omdat `supabase.channel(naam)` bij een bestaande naam het bestaande kanaal teruggeeft; SchermPotje blijft in de navigatiestack staan als SchermStorten opent, en beide gebruiken `usePotje` voor hetzelfde potje. Met één naam gooide `.on()` na `subscribe()` (Sentry DIGIPOT-APP-1) en had het stortenscherm geen live-updates. Elke effect-run heeft daarnaast een eigen `gestopt`-vlag, zodat een late `sessieKlaar.then()` van een opgeruimde run geen kanaal meer opent dat nooit wordt verwijderd. Web gebruikt dezelfde helper (daar zijn de pagina's nooit tegelijk gemount; preventief, gedrag gelijk). Herladen bij `AppState` → `active` en via pull-to-refresh. **Herladen na (her)verbinden (TO 9.26, web en app):** de kanaalstatus gaat via `maakKanaalStatusHandler({ herlaad, setOnline })` (`@digipot/shared/realtimeKanaal`): bij elke `SUBSCRIBED` (eerste keer én na `CHANNEL_ERROR`/`TIMED_OUT`/`CLOSED`) laadt de hook de data opnieuw. De eerste load start vóór het abonnement; een wijziging in dat tussenstuk of tijdens een onderbreking kwam anders nooit binnen (oorzaak van de wankele e2e PW-12b/d). `maakLaadVolgorde()` past een laadresultaat alleen toe als er nog geen nieuwer resultaat is toegepast (TO 9.27), zodat een trage eerste load de nieuwere data niet overschrijft; `laden` wordt alleen door een toegepaste load op false gezet (anders was het scherm 'klaar' met een lege deelnemer, e2e PW-1b). **Herladen als de databasekoppeling klaar is (TO 9.41, web en app):** `SUBSCRIBED` komt binnen zodra het kanaal is aangesloten (Phoenix-join), maar de server zet de replicatie voor `postgres_changes` daarna pas op (Supabase meldt 1 tot 3 s). Een wijziging in dat tussenstuk gaf geen event en kon ook de herlaadbeurt bij `SUBSCRIBED` al gemist hebben. De server stuurt een `system`-bericht `{ extension: 'postgres_changes', status: 'ok' }` zodra hij luistert; `kanaal.on('system', {}, maakDatabaseKlaarHandler({ herlaad }))` laadt op dát moment nog een keer. Andere `system`-berichten (status `error`, andere extensie) laden niet. Het bericht is volgens Supabase (nog) niet formeel gedocumenteerd; blijft het weg, dan geldt het gedrag van TO 9.26. Een app-test met de échte `RealtimeClient` en een nep-WebSocket borgt dat supabase-js het bericht bij de `system`-binding aflevert. Kosten: nog één set van drie queries per verbinding. Restrisico: een event dat binnenkomt terwijl de herlaadbeurt nog loopt, kan door het (iets oudere) laadresultaat worden overschreven; het venster is één round-trip en de volgende herlaadbeurt (AppState/herverbinden) herstelt het. Kosten: één extra set van drie queries per verbinding. Geeft ook `setDeelnemer`/`setDeelnemers` terug (na deelnemen/afmelden).

**Na deelnemen (TO 9.29):** `SchermPotje` roept `verwerkDeelname()` aan (`app/src/acties/verwerkDeelname.js`): deelnemer zetten, `herlaad()` starten (niet afwachten) en naar Storten. Nodig omdat een gast via RPC `potje_voor_deelname` geen transacties krijgt en SchermPotje onder Storten gemount blijft; zonder herladen toonde het Overzicht € 0,00 tot een pull-to-refresh. Web heeft dit niet (PaginaPotje wordt bij terugkeer opnieuw gemount). Test `app/test/verwerkDeelname.test.js` (VD-1, VD-2); end-to-end Maestro-flow 02.

**Schrijfacties (TO 9.3):** `app/src/acties/potjeActies.js` — equivalent van web `usePotjeActies`, maar zonder React: Supabase-client en ID's worden meegegeven, zodat alles met een nep-client getest is.

| Actie | Gedrag |
|---|---|
| `deelnemen` | Weigert zonder anonieme sessie (vóór de insert, i.p.v. een RLS-fout). Insert met client-UUID (expo-crypto) en `user_id = auth.uid()` (SEC-A2). |
| `registreerTransactie` | `controleerTransactie` (shared) vóór de insert, incl. `POTJE_GESLOTEN`. Insert met `idempotency_key`; een fout op `transacties_idempotency_key_unique` telt als succes (`{ dubbel: true }`). Eén sleutel per bedrag-keuze; nieuwe sleutel na succes of ander bedrag. Web gebruikt nog een nieuwe sleutel per klik (SCHULD I6). |
| `sluitPotje` | Alleen voor een actieve deelnemer; RPC `sluit_potje` via `@digipot/shared/potjeSchrijfacties` (traject 12, TO 9.10). |
| `meldAf` | RPC `meld_af` via `@digipot/shared/potjeSchrijfacties`, `maybeSingle()`; `null` als het record niet (meer) van deze sessie is. Afmelden zonder storting is in de UI uitgeschakeld en in de DB geblokkeerd (`NIET_GESTORT`). |

**Instellingen (TO 9.4):** routes `instellingen/index|open|gesloten|profiel`. Tandwiel (`@expo/vector-icons` Ionicons `settings-outline`) op Aanmaken, Overzicht en Eindafrekening, conform de schermtabel in CLAUDE.md. `useMijnPotjes` (app) zoekt eigen deelnemers met `eq('user_id', auth.uid())` — dezelfde sleutel als RLS en de deelnemerherkenning — en verrijkt via `@digipot/shared/mijnPotjes`. Geen realtime: herladen bij focus (`useFocusEffect`) en pull-to-refresh. Profielnaam onder `PROFIEL_NAAM_KEY` in SecureStore; Deelnemer leest hem bij openen. Geen `TEKSTGROOTTE_KEY` in de app: React Native schaalt tekst met de systeeminstelling (`allowFontScaling`, standaard aan); S4 linkt naar `Linking.openSettings()`.

**Potjes afschermen (TO 9.7, traject 11, SCHULD I9):**

| Onderdeel | Inhoud |
|---|---|
| Stap A (toegepast) | Schema `rls` (USAGE voor anon/authenticated, niet via de Data API): `rls.is_deelnemer_van(potje_id)` en `rls.potje_is_open(potje_id)`, beide `SECURITY DEFINER STABLE`, `search_path` vast. RPC `public.potje_voor_deelname(p_id uuid) → json` (`SECURITY DEFINER`): potje (id, naam, status, valuta, aangemaakt_op, gesloten_op) + deelnemers (id, potje_id, naam, actief, aangemaakt_op), geen bedragen; `null` bij onbekend ID. `controleer_max_deelnemers` nu `SECURITY DEFINER` (anders telt een niet-deelnemer 0 en omzeilt hij het maximum). Migratie `20261205000100`. |
| Stap B (toegepast 2026-12-05) | SELECT-policies op `potjes`, `deelnemers`, `transacties`: `USING (rls.is_deelnemer_van(…))` i.p.v. `true`; voor `deelnemers` ook de eigen rij (`user_id = auth.uid()`), anders faalt `INSERT … RETURNING` (stap C, migratie `20261205000300`). INSERT/DELETE-policies verwijzen naar `potjes` via `rls.potje_is_open` (een subquery op `potjes` zou na stap B voor een niet-deelnemer leeg zijn). Migratie `20261205000200`; noodprocedure `supabase/noodprocedures/potjes_afschermen_b_terugdraaien.sql`. |
| Clients | `usePotje` (web en app): `.single()` op `potjes` geeft PGRST116 → RPC `potje_voor_deelname` → `naarGastWeergave` (`@digipot/shared/gastToegang`): potje + deelnemers, `transacties: []`, geen eigen deelnemer → Deelnemer-scherm. Werkt vóór én na stap B. Realtime levert events pas na deelname (RLS op Realtime). |
| Volgorde | Stap A toepassen → code deployen (web via CI, app via Expo) → stap B toepassen → health check en e2e controleren. |
| Health check | Insert met eigen UUID en `return=minimal`, teruglezen via de RPC, en meldt of afscherming actief is (SELECT als niet-deelnemer leeg). |
| E2e | `maakTestPotje` gebruikt de service-client (anon kan een potje waarvan hij geen deelnemer is niet teruglezen). |

**Schrijfrechten afschermen (TO 9.10, traject 12, SCHULD I11–I13):**

| Onderdeel | Inhoud |
|---|---|
| Stap A | RPC `public.sluit_potje(p_potje_id uuid) → void` en `public.meld_af(p_deelnemer_id uuid) → SETOF deelnemers`, beide `SECURITY DEFINER`, `search_path` vast, EXECUTE alleen voor anon/authenticated. `sluit_potje`: aanroeper moet actieve deelnemer zijn (`user_id = auth.uid()`), anders `NIET_ACTIEF`; zet `status`, `gesloten_op = now()`, `gesloten_door` = eigen deelnemer; idempotent (al gesloten → geen fout). `meld_af`: alleen eigen record (anders leeg resultaat), `FOR UPDATE`; weigert `NIET_ACTIEF` (al afgemeld), `POTJE_GESLOTEN`, `NIET_GESTORT` (geen storting); zet `actief = false`, `afgemeld_op = now()`. `trg_sluit_potje_bij_laatste_afmelding` werkt ongewijzigd. Migratie `20261206000000`. |
| Stap B | Geen UPDATE meer op `potjes` en `deelnemers` (policies `potjes_update_sluiten` en `deelnemers_update` verwijderd); geen DELETE op `transacties` (policy `transacties_delete` verwijderd). INSERT op kolomniveau: `potjes (id, naam, status, valuta)`, `deelnemers (id, potje_id, naam, user_id)`, `transacties (potje_id, deelnemer_id, type, bedrag, idempotency_key)` — de client kan geen `aangemaakt_op`, `actief` of `afgemeld_op` meer zetten. Eén deelnemer per sessie per potje was er al (partiële unieke index `deelnemers_potje_id_user_id_key`, fase 2). Migratie `20261206000100`; noodprocedure `supabase/noodprocedures/schrijfrechten_b_terugdraaien.sql`. |
| Clients | `@digipot/shared/potjeSchrijfacties`: `sluitPotjeInDatabase(supabase, potjeId)` en `meldAfInDatabase(supabase, deelnemerId)` — Supabase-client als parameter, zodat `shared/` vrij blijft van Supabase. Web `usePotjeActies` en app `potjeActies` gebruiken beide; de controles in de UI (alleen actief, eerst storten) blijven voor directe feedback. |
| Foutcodes | `NIET_ACTIEF`, `NIET_GESTORT`, `POTJE_GESLOTEN` en `duplicate key … deelnemers_potje_id_user_id_key` in `vertaalFout` en `foutClassificatie` (gebruikersfout, niet naar Sentry; PostHog-codes `NIET_GESTORT`, `POTJE_GESLOTEN`, `DUPLICATE_DEELNEMER`). |
| Volgorde | Stap A toepassen → code deployen (web via CI, app via Expo) → stap B toepassen → e2e PW-15 en health check. |
| E2e | PW-15 (`pw15-sec-schrijfrechten.spec.js`): zes aanvallen via de API met een geldige sessie (moeten 42501/23505 geven; T12-E6 borgt de bestaande unieke index) en de regels van beide RPC's. PW-11 sluit als testopzet via de service-client; PW-11b sloot het potje daarvoor niet echt (anon zonder sessie, 0 rijen) en is herschreven: na sluiting geen storting meer mogelijk, gecontroleerd in de database. Helper `maakSessieClient()`. |
| Bekend | `is_mijn_deelnemer` staat nog in `public` (G3, geaccepteerd). Rate-limit per anonieme sessie blijft te omzeilen met nieuwe sessies (E6/I13). |

**Securityreview 2026-12-09 (TO 9.14, traject 13):**

| Onderdeel | Inhoud |
|---|---|
| Vergrendeling (M2) | `controleer_potsaldo` (V2) en `controleer_max_deelnemers` nemen vóór het tellen `pg_advisory_xact_lock(1 resp. 2, hashtext(potje_id))`. Zonder lock zagen twee gelijktijdige INSERTs (READ COMMITTED) elkaars rij niet: potsaldo onder nul of meer dan 20 deelnemers. Lock per potje, vrijgegeven bij commit/rollback; geen UPDATE-recht op `potjes` nodig. `controleer_potsaldo` blijft SECURITY INVOKER (de aanroeper is deelnemer en ziet via RLS alle transacties van het potje); `search_path` nu `public, pg_temp`. Bekend: de rate-limit in `transacties_insert` (policy, max. 10/min) telt nog zonder lock; overschrijding is beperkt tot het aantal gelijktijdige verzoeken en raakt geen saldo. |
| Naamregels (L1, E8) | CHECK `deelnemers_naam_opgeschoond` en `potjes_naam_opgeschoond`: `naam = btrim(naam)` en geen `[[:cntrl:]]`, U+200B–U+200F, U+202A–U+202E, U+2066–U+2069, U+FEFF. Unieke index `deelnemers_potje_id_naam_lower_key (potje_id, lower(naam))` naast de bestaande `(potje_id, naam)`. Clients: `bevatOngeldigeTekens()` in `@digipot/shared/valideer` (zelfde tekenklasse, ook C1-besturingstekens), gebruikt door `valideerPotjeNaam` en `valideerDeelnemerNaam`; `vertaalFout` vertaalt `naam_opgeschoond`. Migratie `20261209000000`; noodprocedure `supabase/noodprocedures/securityreview_terugdraaien.sql` (alleen naamregels). |
| Repo en CI (M4, L4) | `.gitignore`: `**/e2e/.auth/` (het oude patroon `e2e/.auth/` gold alleen in de root, niet voor `web/e2e/.auth/sessie.json`). `ci.yml` en `health.yml`: `permissions: contents: read`. |
| E2e | PW-16 (`pw16-sec-securityreview.spec.js`): 5 rondes met twee gelijktijdige betalingen (precies één slaagt) en vijf naamregels via de API. Vereist migratie `20261209000000`. |
| Volgorde | Migratie toepassen → PR mergen (PW-16 faalt zonder migratie). Geen clientwijziging nodig voor de lock; de naamvalidatie in de client geeft alleen eerder een melding. |

**Restpunten securityreview (TO 9.17, traject 14):**

| Onderdeel | Inhoud |
|---|---|
| Edge Functions opgeheven (L2, SCHULD J5) | Migratie `20261209190000_lifecycle_edge_functions_opheffen.sql`: cronjobs `digipot-lifecycle-sluiten/-verwijderen/-keepalive` uit, functie `public.digipot_roep_lifecycle_aan(text)` weg, Vault-secrets `digipot_service_role_jwt` (ingetrokken legacy-JWT) en `digipot_cron_secret` weg. Idempotent. Sluiten en verwijderen deden de SQL-jobs `digipot-sluit-verlopen-potjes` en `digipot-verwijder-oude-potjes` al; keepalive is overbodig door `health.yml` en de uptime-monitor. De Edge Functions zelf worden na de migratie in het dashboard verwijderd (geen MCP-/CLI-route vanuit CI). `health.yml`: stap *Lifecycle Edge Functions bereikbaarheid* verwijderd. Op Digipot-test bestonden deze objecten niet (geverifieerd 2026-12-09); daar is de migratie een no-op. |
| Vangnet e2e als allowlist | `controleerTestomgeving()` accepteert alleen host `TEST_HOST` = `xmeekhevvgagbcxdkvuy.supabase.co` (exacte vergelijking, hoofdletterongevoelig). Voorheen werd alleen een host met de productie-ref geweigerd; een eigen domein voor productie, een ander project of een tikfout ging dan door. De productie-ref blijft een eigen, duidelijkere melding geven. |
| Namen opschonen | `schoonNaamOp()` in `@digipot/shared/valideer`: verwijdert U+200B–U+200F, U+202A–U+202E, U+2066–U+2069, U+FEFF; vervangt C0/C1-besturingstekens door een spatie; trimt. `valideerPotjeNaam`/`valideerDeelnemerNaam` valideren de opgeschoonde naam (lengte, bezet-check). Web (`PaginaNieuwPotje`, `ModalDeelnemen`, `PaginaProfiel`) en app (`SchermAanmaken`, `SchermDeelnemer`, `SchermProfiel`) sturen/bewaren `schoonNaamOp(naam)` i.p.v. `naam.trim()`. Uitkomst voldoet altijd aan CHECK `*_naam_opgeschoond`; `bevatOngeldigeTekens` blijft als vangnet en `vertaalFout` blijft `naam_opgeschoond` vertalen (oude clients). |
| WCAG Aanmaken (web) | Naamveld krijgt `aria-invalid` en `aria-describedby="naam-aanmaken-fout"` zolang er een fout is; de melding heeft `role="alert"` (WCAG 3.3.1, 4.1.3). Gelijk aan Deelnemer (`ModalDeelnemen`). |
| Deellink zonder rollen (M3, SCHULD J3) | Geaccepteerd risico, besluit eigenaar 2026-12-09: de link gaat naar bekenden. Ongewijzigd: elke actieve deelnemer mag `sluit_potje` aanroepen en betalingen registreren tot het potsaldo (V2). Herzien als de app buiten vriendengroepen gebruikt gaat worden. |
| Tests | Shared SN-01..07 (+ VT-06/07 aangepast: onzichtbare tekens geven geen fout meer), web AW-01..05 (render: ARIA-koppeling, opgeschoonde insert, knop uit), TE-M1 uitgebreid met allowlist-cases, app NO-01/02 (bronscan: schermen gebruiken `schoonNaamOp`). |

**Store-gereed (TO 9.6):**

| Onderdeel | Waar | Toelichting |
|---|---|---|
| Iconen | `app/assets/icon.png` (1024², geen alfa), `adaptive-icon.png` (Android-voorgrond, 64% met zachte rand), `splash-icon.png` | Afgeleid van het aangeleverde ontwerp; afgeronde hoeken verwijderd (Apple rondt zelf af). Achtergrond `#03299b` = randkleur icoon. |
| Splash | plugin `expo-splash-screen` (~58.0.15) | Afbeelding 240 px op `#03299b`. |
| Privacy manifest | `app/config/privacyManifest.js` → `ios.privacyManifests` | Geen tracking; required-reason-API's (UserDefaults CA92.1, FileTimestamp C617.1, SystemBootTime 35F9.1, DiskSpace E174.1); verzamelde typen Name, UserID, OtherFinancialInfo (gekoppeld, functionaliteit), CrashData, PerformanceData (niet gekoppeld), ProductInteraction (niet gekoppeld, analyse). Gelijk aan de privacylabels in `docs/STORE.md`. |
| Export compliance | `ios.infoPlist.ITSAppUsesNonExemptEncryption: false` | Alleen standaard-HTTPS. |
| Geen Face ID | plugin `expo-secure-store` met `faceIDPermission: false` | Voorkomt `NSFaceIDUsageDescription` zonder gebruik. |
| Universal links / App Links | `ios.associatedDomains: applinks:digipotapp.nl`; `android.intentFilters` (https, `digipotapp.nl`, `/potje/`, `autoVerify`) | Expo Router opent `/potje/<id>` direct. Serverkant: `scripts/genereer-well-known.js` schrijft in de deploy-job `web/dist/.well-known/apple-app-site-association` en `assetlinks.json` uit de secrets `APPLE_TEAM_ID` en `ANDROID_SHA256_FINGERPRINTS` (ontbreken = overslaan); inhoud via `@digipot/shared/wellKnown` (gevalideerd, getest). `_headers` zet `Content-Type: application/json`. |
| Sentry | plugin `@sentry/react-native/expo` (org `beekelaar`, project `digipot-app`, `https://de.sentry.io/`) + `app/metro.config.js` met `getSentryExpoConfig` | Sourcemaps bij EAS-build via EAS-secret `SENTRY_AUTH_TOKEN`. |
| EAS | `app/eas.json` | `appVersionSource: remote`; profielen `preview` (intern, Android-APK) en `production` (`autoIncrement`); iOS-submit zonder API-sleutelvelden in `eas.json`: de App Store Connect API-sleutel wordt bij de eerste `eas submit` interactief gekozen en door EAS bij het project opgeslagen (lege `$ASC_API_KEY_*`-verwijzingen lieten submit falen). Android-submit met Play-service-account via `$GOOGLE_SERVICE_ACCOUNT_KEY_PATH`. Geen geheimen in de repo. EAS-omgeving production bevat `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `APP_SENTRY_DSN` en `SENTRY_AUTH_TOKEN` (secret); PostHog-variabelen ontbreken nog, de app zet analytics dan uit. Distributiecertificaat en provisioning profile beheert EAS (aangemaakt 2026-12-11). iOS-submit met `appleTeamId: J6P3R2FVUJ` (team Capica B.V.; Team ID is geen geheim, het staat ook publiek in `apple-app-site-association`). `ascAppId: 6846003044` (Apple ID van het app-record Digipot in App Store Connect, aangemaakt 2026-12-11, SKU `digipot-ios`; geen geheim, het staat ook in de publieke App Store-URL). `owner: beekelaar`, slug `digipot`; EAS-project-ID `5c71b738-8db5-4def-816c-bea8f630dacf` staat vast in `app.config.js` → `extra.eas.projectId` (EAS kan een dynamische config niet zelf bijwerken; het ID is geen geheim). |
| Merkkleur | `app/src/thema.js` → `accent` `#1d4ed8`, `accentLicht`, `accentRand` | Contrast: wit op accent 6,7:1; accent op accentLicht 5,5:1; rand 3,7:1. |
| Privacy/support | `web/public/privacy.html`, `support.html` (versie 2.0); `PRIVACY_URL`/`SUPPORT_URL` in `@digipot/shared/deelUrl` | Statisch, geen scripts (CSP ongewijzigd, inline `<style>` valt onder `style-src 'unsafe-inline'`). Cloudflare Pages serveert ze als `/privacy` en `/support` vóór de SPA-fallback. Toegankelijkheid: `lang="nl"`, één h1, `nav` met `aria-current`, tabellen met `caption` en `th scope="col"` in een `role="region"` met `tabindex="0"` (horizontaal scrollbaar op smalle schermen), maten in rem, zichtbare focusrand, links onderstreept; contrast tekst 17:1, grijs 7,2:1, links 6,4:1. Geborgd door `web/src/test/statischePaginas.privacySupport.test.js` (SP-01 t/m SP-07: URL's, geen scripts, geen conceptmarkeringen, AVG art. 13-onderdelen, bewaartermijnen gelijk aan de migraties, WCAG-structuur, onderlinge links). Feiten in de tekst geverifieerd op 2026-12-11: Supabase-prod `eu-west-1`, Sentry-org in regio `de`, `auth.sessions` bevat `ip` en `user_agent` (verdwijnt met de anonieme gebruiker). Voorwaarden in dashboards: zie STORE.md stap 20–22. |
| Bewaartermijn controlelog | `supabase/migrations/20261205000000_transactielog_bewaartermijn.sql` | pg_cron 03:45 UTC verwijdert `transacties_log` > 30 dagen. **Nog niet toegepast** (SCHULD I8). |

Volledige checklist, storeteksten, review-notities en privacy-/Data safety-antwoorden: `docs/STORE.md`.

**Navigatie (TO 9.3):** `potje/[id]/index` rendert `SchermPotje`, dat net als web `PaginaPotje` kiest: gesloten → Eindafrekening, geen deelnemer → Deelnemer, anders Overzicht. Na deelnemen `router.push('/potje/<id>/storten')`; na een storting `router.back()`. Storten heeft een eigen `usePotje`; het Overzicht eronder blijft live via zijn eigen kanaal. Wordt het potje gesloten terwijl Storten open is, dan `router.replace` naar het potje (Eindafrekening). `potjeIdUitRoute()` valideert het ID op beide routes.

**Metro / monorepo:** Expo SDK ≥ 52 configureert Metro automatisch voor npm-workspaces; `@digipot/shared` wordt via de `exports`-map (`./*` → `./src/*.js`) opgelost. Geverifieerd met `expo export --platform ios` (bundel bouwt, 2857 modules).

---

## 4–17. Routering t/m Toegankelijkheid

Zie versie 2.6 (ongewijzigd).

---

## 17a. PostHog — Volledige eventlijst

Alle events die via `logMelding()` naar PostHog worden gestuurd. Events zijn alleen actief in productie (`import.meta.env.PROD`).

**Initconfiguratie** staat in `web/src/utils/posthogConfig.js` (`bouwPosthogConfig()`), geborgd door `posthogConfig.test.js`. Naast de privacy-instellingen (geen profielen, autocapture, pageviews, sessie-opnames; IP gemaskeerd) staan sinds TO 9.1 `advanced_disable_flags: true` en `disable_external_dependency_loading: true` aan: de SDK haalt geen remote config op van `eu-assets.i.posthog.com` en laadt geen extra scripts. Gevolg: instellingen in het PostHog-project (surveys, heatmaps, web vitals, feature flags) hebben geen effect in de app — gewenst. De CSP (`connect-src … https://eu.i.posthog.com`) blijft ongewijzigd.

### Succesevents

| Event | Component/hook | Beschrijving |
|---|---|---|
| `succes_potje_aangemaakt` | `PaginaNieuwPotje` | Potje succesvol aangemaakt |
| `succes_deelgenomen` | `usePotjeActies` | Deelnemer heeft zich aangemeld |
| `succes_storting_geslaagd` | `PaginaStorten` | Storting via stortenscherm geslaagd |
| `succes_storting_modal_geslaagd` | `usePotjeActies` | Storting via modal geslaagd |
| `succes_betaling_geslaagd` | `usePotjeActies` | Betaling via modal geslaagd |
| `succes_transactie_ongedaan` | — (vervallen, TO 8.4) | Undo van transactie geslaagd |
| `succes_potje_gesloten` | `usePotjeActies` | Potje handmatig gesloten |
| `succes_afgemeld` | `usePotjeActies` | Deelnemer afgemeld |
| `succes_profiel_opgeslagen` | `PaginaProfiel` | Profielnaam opgeslagen |
| `succes_tekstgrootte_gewijzigd` | `PaginaProfiel` | Tekstgrootte aangepast |
| `succes_profielnaam_verwijderd` | `PaginaProfiel` | Profielnaam verwijderd uit localStorage |
| `succes_verbinding_hersteld` | `PaginaPotje` | Internetverbinding hersteld na onderbreking |
| `succes_link_gekopieerd` | `DeelKnop` | Deellink gekopieerd naar klembord |
| `succes_link_gedeeld` | `SchermOverzicht` (app) | Deellink gedeeld via native deelmenu (TO 9.2) |

In de app (TO 9.3) komen `succes_deelgenomen` (`SchermPotje`), `succes_storting_geslaagd` (`SchermStorten`), `succes_betaling_geslaagd`, `succes_afgemeld`, `succes_potje_gesloten` (`SchermOverzicht`) en `succes_verbinding_hersteld` (`SchermPotje`) van de genoemde app-schermen.

### Gebruiksfouten (bekende blokkades)

| Event | Component/hook | Beschrijving | Properties |
|---|---|---|---|
| `fout_validatie_deelnemen` | `ModalDeelnemen` | Validatiefout bij naamkeuze deelnemer | `actie`: foutmelding |
| `fout_validatie_geen_bedrag` | `PaginaStorten` | Geen bedrag gekozen bij storting | — |
| `fout_validatie_bedrag_te_hoog` | `PaginaStorten` | Bedrag boven maximum (>€999,99) | — |
| `fout_gebruiker_saldo_te_laag` | `ModalTransactie` | Betaling geweigerd: onvoldoende saldo | `actie`: type ('betaling') |
| `fout_gebruiker_niet_actief` | `ModalTransactie`, `PaginaStorten` | Actie geweigerd: deelnemer is afgemeld | `actie`: type |
| `fout_gebruiker_deelnemer_ontbreekt` | `ModalTransactie` | Actie geweigerd: geen deelnemersprofiel gevonden | `actie`: type |
| `fout_gebruiker_potje_gesloten` | `PaginaStorten` | Storting geweigerd: potje is gesloten | — |
| `fout_gebruiker_geen_deelnemer` | `PaginaStorten` | Storting geweigerd: gebruiker is geen deelnemer | — |
| `fout_gebruiker_undo_niet_eigen` | — (vervallen, TO 8.4) | Undo geweigerd: niet eigen transactie | — |
| `fout_gebruiker_undo_saldo_te_laag` | — (vervallen, TO 8.4) | Undo geweigerd: al betalingen gedaan uit dit bedrag | — |
| `fout_gebruiker_afmelden_niet_gestort` | `usePotjeActies` | Afmelden geweigerd: nog niet gestort | — |
| `fout_link_kopieer_mislukt` | `DeelKnop` | Clipboard API gefaald | — |
| `fout_link_delen_mislukt` | `SchermOverzicht` (app) | Native deelmenu gefaald of ongeldig potje-ID (TO 9.2) | — |
| `fout_tikkie_openen_mislukt` | `SchermEindafrekening` (app) | Tikkie-app én tikkie.me konden niet geopend worden (TO 9.3) | — |
| `fout_gebruiker_saldo_te_laag`, `_niet_actief`, `_potje_gesloten`, `_deelnemer_ontbreekt` | `SchermStorten`, `SheetBetaling` (app) | Regelfout uit `controleerTransactie` (TO 9.3) | — |
| `fout_validatie_deelnemen`, `fout_validatie_geen_bedrag`, `fout_validatie_bedrag_te_hoog` | `SchermDeelnemer`, `SchermStorten` (app) | Zelfde als web (TO 9.3) | — |

### Technische fouten

| Event | Component/hook | Beschrijving |
|---|---|---|
| `fout_technisch` | `logFout` util | Onverwachte DB/netwerkfout — naast Sentry |
| `fout_technisch_crash` | `ErrorBoundary` | React-crash op applicatieniveau — naast Sentry |

### Event-properties (altijd aanwezig)

Alle events bevatten minimaal `{ component: '<naam>' }`. Events uit de app bevatten daarnaast `platform: 'app'`; `succes_potje_aangemaakt` komt in de app van `SchermAanmaken`. Aanvullende properties zijn per event gespecificeerd in de tabel hierboven. Er worden geen persoonsgegevens meegestuurd.

---

## 18. Testen

### Framework

**Unit/regressie:** Vitest + @testing-library/react + @testing-library/jest-dom, jsdom-omgeving.
**E2e:** Playwright tegen een eigen Vite-server op poort 5174 (`--strictPort`), gekoppeld aan de testdatabase Digipot-test. `web/vite.config.js` sluit `e2e/**` uit van Vitest.
**Drie testsuites:** `shared/` (Node, 29 bestanden / 485 tests), `web/` (jsdom, 22 bestanden / 299 tests) en `app/` (Node, native modules gemockt, 19 bestanden / 147 tests). `npm run test:run` in de root draait alle drie; `npm run test:coverage` idem met coverage-gate (CI). Totaal 931 tests (stand TO 9.33; stand TO 9.44: shared 494, web 301, app 158 = 953; TO 9.44: +5 app `wsEnJsYaml`; TO 9.43: +2 app `nodeForgeCertificaten`; TO 9.42: +2 app `plistOverride`; TO 9.41: +10 shared en +2 app `realtimeKanaal`, +2 web `usePotje.herladenNaVerbinden` voor `maakDatabaseKlaarHandler`; TO 9.33: web 479 → 324, alle kopie-tests vervangen door render- en hooktests op de echte code; TO 9.32: +14 shared `geldlogica.mutanten.test.js`; TO 9.31: web `useMijnPotjes.test.jsx` (18 tests) rendert de échte hook en vervangt 84 kopie-tests plus 16 tests op het verwijderde `useDeviceId`; TO 9.30: +12 shared `dekkingsgaten.test.js` voor de coverage-gate; TO 9.28: web `usePotjeActies.test.jsx` (19 tests) rendert de échte hook en vervangt 97 kopie-tests (zie §18 Kopie-tests opgeruimd); TO 9.27: +3 shared en +2 web voor `maakLaadVolgorde.magToepassen` (laadscherm niet vasthouden); TO 9.26: +5 shared `realtimeKanaal` voor `maakKanaalStatusHandler`/`maakLaadVolgorde`, +4 web `usePotje.herladenNaVerbinden` — de eerste web-test die de échte hook rendert met `renderHook` en een nep-client in plaats van een kopie van de logica). **App-hook:** `usePotje` (app) gebruikt dezelfde gedeelde helpers; de koppeling zelf is niet met een unit test gedekt (geen React Native-renderer in de app-suite), wel via de shared-tests en straks Maestro.

**App — wat wel en niet met unit tests:** gedekt is de platformlaag (opslag incl. crash tijdens schrijven, device-ID, foutrouting, PII-vrije events, privacy-opties PostHog/Sentry, deellink iOS/Android/annuleren/ongeldig ID) en de config-allowlist (service_role nooit in de bundle). Sinds TO 9.3 ook de schrijfacties (`potjeActies`: sessie-eis, regelchecks vóór insert, idempotentie, sluiten alleen open en actief, afmelden), `openTikkie` en `potjeIdUitRoute`. Sinds TO 9.34 ook `openWebpagina` (`app/test/openWebpagina.test.js`: openen, weigering als rejection en als synchrone throw, ongeldige schema's, `leesbaarAdres`, en een statische controle dat `src/schermen`, `src/componenten` en `src/app` geen rechtstreekse `Linking.openURL` of `Linking.openSettings` bevatten) en `openTelefoonInstellingen` (`app/test/openTelefoonInstellingen.test.js`). Sinds TO 9.20 is het kanaalgedrag van `usePotje` gedekt met een regressietest (`app/test/realtimeKanaal.test.js`: twee instanties voor hetzelfde potje, oude fout gereproduceerd). Niet met unit tests gedekt: schermen en sheets (`Scherm*`, `Sheet*`), de rest van `usePotje` en `useMijnPotjes` (app) — de verrijking zelf is gedekt in `shared/`. Reden: renderen vraagt een React Native-runtime (jest-expo) en de hook hangt aan Supabase Realtime; de logica erin (validatie, saldi, reducers, foutclassificatie) is al gedekt in `shared/`. Sinds TO 9.29 dekt Maestro op een iOS-simulator de hoofdroute en de realtime-updates end-to-end (zie *App-e2e (Maestro)* hieronder); de overige schermen blijven handmatig (SCHULD I1).

### Teststrategie

Business logic en pure functies via unit tests — geen Supabase-mock, geen component-mount.
E2e-tests draaien tegen een echte Supabase-database — het aparte project Digipot-test, nooit productie — met `[E2E]`-prefix en cleanup via `afterEach`.

### Testdatabase (TO 9.15, securityreview M1)

| Onderdeel | Inhoud |
|---|---|
| Project | Supabase *Digipot-test* (ref `xmeekhevvgagbcxdkvuy`, eu-west-1, free tier). Productie: *Digipot* (`aqeuehfjgnpytfibncwy`). |
| Schema | Gelijk aan productie: tabellen, kolommen, constraints, indexen, policies, triggers, functies (`public`, `rls`, `internal`), tabel- en kolomrechten en Realtime-publicatie. Bewust anders: geen `digipot-healthcheck-cleanup` en `internal.verwijder_healthcheck_potjes` (de Edge Function-jobs zijn sinds TO 9.17 ook in productie weg); de SQL-cronjobs (sluiten, verwijderen, opschonen) draaien wel. Laatst vergeleken 2026-12-09 via een schema-vingerafdruk (md5 per object) op beide projecten. |
| Migraties | Elke nieuwe migratie gaat **eerst naar Digipot-test**, daarna (na akkoord) naar productie. De PR-e2e test zo al tegen het nieuwe schema. Vergeten = e2e test tegen een verouderd schema. |
| Configuratie lokaal | `.env.e2e.local` in de repo-root: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` van Digipot-test. |
| Configuratie CI | GitHub-secrets `E2E_SUPABASE_URL`, `E2E_SUPABASE_ANON_KEY`, `E2E_SUPABASE_SERVICE_ROLE_KEY`, in de e2e-job gemapt op dezelfde variabelenamen. De productie-secrets `VITE_SUPABASE_*` gebruikt alleen nog de deploy-job en `health.yml`. |
| Laden | `web/e2e/testomgeving.js` → `laadTestomgeving()` wordt bovenaan `playwright.config.js` aangeroepen: laadt `.env.e2e.local` zonder bestaande variabelen te overschrijven (CI wint). Playwright laadt de config in hoofdproces en workers en start de webserver met dezelfde `process.env`; Vite laat bestaande variabelen voorgaan op `.env.local`, dus ook de browser praat met Digipot-test (geverifieerd: getransformeerde `supabaseClient.js` bevat de test-URL). |
| Vangnet | `controleerTestomgeving()` gooit een fout als een van de drie variabelen ontbreekt, de URL ongeldig is, de host de productie-ref bevat of (sinds TO 9.17) de host niet exact `TEST_HOST` is (allowlist). Aangeroepen in `playwright.config.js`, `global-setup.js` (vóór `createUser`) en `global-teardown.js` (vóór opruimen met service-sleutel). Unit test `web/src/test/testomgeving.m1.regressie.test.js` (TE-M1). |
| Eigen poort | De e2e-server draait op 5174. Een gewone `npm run dev` (5173) gebruikt `.env.local` = productie; door de aparte poort en `--strictPort` hergebruikt Playwright die nooit. |
| Eén run tegelijk | e2e-job in `ci.yml` met `concurrency: group: e2e-testdatabase, cancel-in-progress: false`. Alle runs delen de testdatabase en de teardown ruimt álle `[E2E]`/`PW-`-potjes op; parallelle runs zouden elkaars data weghalen. Een lopende run wordt nooit afgebroken; een nieuwere wachtende run vervangt een oudere wachtende (GitHub-gedrag), die dan als *cancelled* verschijnt en opnieuw gestart moet worden. |
| Auth-instellingen | Anonieme aanmelding moet in Digipot-test aan staan, gelijk aan productie (PW-2, PW-12 gebruiken echte anonieme sessies). Rate limits gelijk aan productie (free tier). |
| Buiten scope | `smoke/` (handmatige scripts) en `health.yml` (bewaakt bewust productie) blijven ongewijzigd. |

### App-e2e (Maestro, TO 9.29, traject 15)

Native e2e-tests voor de Expo-app. Aanleiding: Sentry DIGIPOT-APP-1 (TO 9.20) werd door geen enkele test gevangen, omdat unit tests Supabase mocken en de Playwright-e2e alleen de webversie draait (waar Storten het potjescherm vervangt in plaats van erboven te openen).

| Onderdeel | Inhoud |
|---|---|
| Gereedschap | Maestro CLI 2.13.0 (open source, gratis), vast via `MAESTRO_VERSION` in de workflow. Gekozen boven EAS Workflows (Starter-plan $19/mnd + ca. $2 per iOS-build + $0,05 per testjob + macOS-minuten) en Maestro Cloud ($250 per device per maand). Besluit Radboud 2026-12-11. |
| CI | `.github/workflows/app-e2e.yml`, runner `macos-26`. Standaard GitHub-runners zijn gratis in publieke repo's; wordt de repo privé, dan ca. $0,062/min, ca. $2 per run. Draait bij PR's en pushes naar `main` die `app/`, `shared/`, `package-lock.json` of de workflow raken, plus handmatig. **Nog geen verplichte check**: eerst ca. twee weken stabiel. |
| Build | `expo prebuild --platform ios --clean` → `xcodebuild` Release voor `iphonesimulator`, ad-hoc ondertekend (`CODE_SIGN_IDENTITY=-`, geen Apple-certificaat of team nodig). Niet ondertekenen kan niet: dan heeft de app geen entitlements en weigert de Keychain elke lees- en schrijfactie (`ERR_KEY_CHAIN`, -34018). De anonieme sessie (expo-secure-store) verdwijnt dan en Meedoen faalt met "Sessie verlopen". Release bakt de JS-bundel in; er is geen Metro-server nodig. `SENTRY_DISABLE_AUTO_UPLOAD=true`: geen sourcemap-upload. Simulator: de nieuwste beschikbare iPhone op de runner, gestart vóór de build (koude eerste boot kost minuten). `MAESTRO_DRIVER_STARTUP_TIMEOUT=300000`: de eerste run liep stuk op de standaard-timeout van de XCUITest-driver. Build plus prebuild duurt ca. 25 minuten. |
| Vangnet (M1) | `DIGIPOT_E2E=1` → `app.config.js` laadt `.env.e2e.local` in plaats van `.env.local` (zo kan een ontbrekende variabele nooit met een productiewaarde gevuld worden) en roept `controleerE2eBuild()` aan (`app/config/e2eOmgeving.js`): alleen host `TEST_HOST`, eigen melding bij de productie-ref. `zonderTelemetrie()` haalt `sentryDsn`, `posthogKey` en `posthogHost` uit `extra`. Dezelfde controle draait als eerste CI-stap, in het Maestro-script (`TOEGESTANE_HOST`) en via `laadTestomgeving()` in `opruimen.mjs`. Test E2E-A7 houdt de drie kopieën van de host gelijk. |
| Flows | `app/e2e/flows/01-aanmaken-meedoen-storten.yaml`: app start met schone staat (anonieme sessie), potje aanmaken, meedoen, € 10 storten, saldo en eigen rij op het Overzicht. `02-meedoen-via-link-en-live-updates.yaml`: tweede deelnemer "Bea" maakt een potje en stort € 20; de app opent `digipot://potje/<id>`, doet mee, ziet live € 25 na Bea's storting van € 5, opent Storten en ziet na sluiting door Bea de Eindafrekening. Die laatste stap is de regressie op DIGIPOT-APP-1: alleen met een werkend kanaal op Storten (potjescherm eronder) springt de app door. `03-betalen-en-afmelden.yaml` (TO 9.37): met Bea in het potje € 10 storten, een betaling van € 50 geweigerd met "Maximaal beschikbaar: € 30,00" (controle vóór de database), € 12 betalen (saldo € 18, eigen rij "uitgegeven € 12,00"), afmelden: rij "afgemeld", melding geen transacties meer, potje blijft open (Bea is nog actief). `04-sluiten-en-eindafrekening.yaml` (TO 9.37): eigen potje, € 10 storten, € 4 betalen, zelf sluiten via "Ja, sluit de pot", Eindafrekening met "Alles vereffend". |
| Tweede toestel | `app/e2e/scripts/tweedeDeelnemer.js` (GraalJS in Maestro, `http.request`) maakt een eigen anonieme sessie via `/auth/v1/signup` en schrijft via REST met de **anon key** — geen service-sleutel in Maestro, dus dezelfde RLS als een echte gebruiker. Acties `potje`, `storten`, `sluiten` (RPC `sluit_potje`).  Na `openLink` wacht een flow tot 20 s (optioneel) op de iOS-vraag "Open in “Digipot”?" en tikt pas dan op Open (TO 9.37: de vraag verscheen soms na > 8 s, waarna de directe tik miste). |
| Selectors | Op toegankelijke naam (tekst of `accessibilityLabel`), geen `testID`. Zo test elke stap ook dat VoiceOver het element kan vinden (WCAG 4.1.2). Bedragen met regex (`€.10,00`), omdat `Intl` een vaste spatie kan geven. **Veldlabels (gevonden met Maestro):** het zichtbare label boven een invoerveld was een eigen toegankelijk element met dezelfde naam als het veld. Een tik op "Jouw naam" landde op het label, de invoer ging verloren, en VoiceOver las de naam twee keer voor. Labels met `nativeID` krijgen nu `{...ZICHTBAAR_LABEL}` (`app/src/utils/toegankelijkheid.js`: `accessibilityElementsHidden` + `importantForAccessibility: 'no-hide-descendants'`) in Aanmaken, Deelnemer, Storten, Profiel en Betaling; het veld houdt zijn `accessibilityLabel` en `accessibilityLabelledBy`. Test `app/test/toegankelijkheid.test.js` (TG-1, TG-2) borgt dit voor elk label met `nativeID`. |
| Opruimen | Prefix `[APP-E2E]`. `app/e2e/opruimen.mjs` verwijdert alleen die potjes met de service-sleutel (cascade naar deelnemers en transacties), altijd na de run (`if: always()`). De web-teardown (`[E2E]%`, `[HEALTH]%`, `PW-%`) raakt ze niet; daarom een eigen concurrency-groep `app-e2e-testdatabase` en geen wachtrij achter de web-e2e. Anonieme testgebruikers ruimt de bestaande SQL-cronjob op Digipot-test op (I10). |
| Secrets | Bestaande `E2E_SUPABASE_URL`, `E2E_SUPABASE_ANON_KEY` (build en Maestro) en `E2E_SUPABASE_SERVICE_ROLE_KEY` (alleen de opruimstap). Fork-PR's krijgen geen secrets; de vangnetstap faalt dan meteen. |
| Lokaal | `.env.e2e.local` vullen; `cd app && DIGIPOT_E2E=1 npx expo run:ios --configuration Release`; daarna `npm run e2e:app -- --env SUPABASE_URL=… --env SUPABASE_ANON_KEY=…` en `npm run e2e:app:opruimen`. Vereist Xcode en Maestro op de Mac. |
| Bij falen | Artefact `maestro-uitvoer` (JUnit-rapport, schermafbeeldingen, logs), 14 dagen. |
| Niet gedekt | Betaling, Afmelden, Sluiten vanuit de app zelf, inhoud van de Eindafrekening, Instellingen/Profiel/Open/Gesloten potjes, universal links (`https://digipotapp.nl/...`, wacht op I2), Android. Zie SCHULD I1. |
Testprioriteit op basis van risico, niet op regelcoverage.

### Coverage-gate (TO 9.30)

De CI-stap *Tests draaien met coverage-gate* draait `npm run test:coverage` (shared, web, app) in plaats van `test:run`. Vitest (`@vitest/coverage-v8`) faalt de job als een pakket onder zijn drempel komt.

| Pakket | Meegeteld | Gemeten 2026-12-12 (regels / functies / statements / branches) | Drempel |
|---|---|---|---|
| `shared/` | `src/**` | 100 / 100 / 99,7 / 99,1 | 100 / 100 / 99 / 99 |
| `web/` | `src/**/*.{js,jsx}` (was: alleen utils, pages, components) | 83,7 / 73,9 / 82,5 / 78,3 (TO 9.33; was 40,1 / 26,7 / 40,5 / 29,5 in TO 9.31) | 83 / 73 / 82 / 78 |
| `app/` | `src/**/*.{js,jsx}` en `config/**` (was: alleen utils en config, wat een vertekend 95% gaf) | 21,5 / 17,5 / 21,3 / 16,9 | 21 / 17 / 21 / 16 |

- **shared = volledig.** Hier zit de geld- en regellogica voor web en app. Twee onbereikbare vangnetten in `valideer.js` (verboden tekens, die `schoonNaamOp` al weghaalt; de database-CHECK is de echte grens) zijn uitgesloten met `/* v8 ignore next 3 */` en een reden. Twee verdedigende takken blijven ongedekt, daarom staat branches op 99%: `berekenEindafrekening` r92 (niemand actief en niemand afgemeld vóór sluiten, alleen mogelijk met deelnemers die ná het sluiten meededen, wat de database weigert) en `berekenVereffening` r34 (overboeking < € 0,01 na afronding, rekenkundig onbereikbaar).
- **web en app = niet dalen.** Drempel = gemeten stand, naar beneden afgerond. Wie de dekking verhoogt, verhoogt in dezelfde PR de drempel (handmatig ratchet; `autoUpdate` niet gebruikt, omdat dat bij elke lokale run de config herschrijft). Een daling laat CI falen.
- **Wat de drempel niet meet:** Playwright-e2e (web-pagina's), Maestro (app-schermen) en de database-tests (PW-15 t/m PW-19). Een laag web- of app-percentage betekent dus niet dat die code ongetest is. Daarom geen absolute drempel voor web en app: die zou aanzetten tot tests die regels raken zonder gedrag te borgen.

### Unit/regressie — 928 tests (shared 485, web 324, app 119)

| Categorie | Wat gedekt |
|---|---|
| Berekenlogica | Alle 5 referentiescenario's, nullcases, stringbedragen, tijdgrenzen, laatste afmelder sluit het potje (BS-5, som verrekeningen = 0); vereffening volgorde/drempels/centen-restant, pottotalen (TO 9.32) |
| Validatie | `valideerPotjeNaam`, `valideerDeelnemerNaam`, `valideerTransactieBedrag`, `beperkDecimalen`, `bevatOngeldigeTekens`, `schoonNaamOp` — alle paden en grenzen incl. decimalen-beperking en verboden tekens (TO 9.14) |
| Foutvertaling | Alle matchers incl. RLS/42501, PGRST116, JWT, netwerk |
| Foutlogging | Sentry-routing, plain objects, gebruikersfout-uitsluitingen incl. RLS |
| Tijdlabel | `tijdLabel()` en `volledigTijdLabel()` — vandaag/eerder, uit `tijdUtils.js` |
| Hooks (echte hook, `renderHook`) | `usePotje` herladen na (her)verbinden (TO 9.26); `usePotjeActies` volledig: meedoen (payload, sessie, fout), storten/betalen (regels, grenswaarde, gesloten potje, fout, valuta), sluiten en afmelden (RPC, null-rij, fout, laadstatus) — 100% regels (TO 9.28); `useMijnPotjes` (web): zoeken op `user_id`, nooit op naam/device-ID, verrijking open/gesloten, mijn verrekening bij naamgenoot, vier foutpaden, herladen, realtime UPDATE/DELETE/INSERT, opruimen (TO 9.31) |
| Componenten en pagina's (echte render, TO 9.33) | DeelnemerRij, DeelnemerDetailSheet, ErrorBoundary, ModalAfmelden, ModalTransactie, ModalDeelnemen; pagina's Aanmaken, Overzicht, Storten, Eindafrekening (scenario A tot op de cent, vereffening, Tikkie-fallback), Profiel; `usePotje` (laden, gast-route, realtime); `supabaseClient` (env, anonieme login) |
| Storage | `getItem`, `setItem`, `removeItem` — happy path, foutpaden, QuotaExceededError (web); Keychain-opties, sessie in delen, generatiewissel, crash tijdens schrijven, corrupte meta (app) |
| Platformlaag app | `logFout` (Sentry RN-routing), `logMelding` (geen PII, alleen productie), PostHog-/Sentry-privacyopties, `deelLink` (iOS/Android/annuleren/ongeldig ID), `haalDeviceId`, config-allowlist |
| Gedeeld (TO 9.2) | `foutClassificatie`, `realtimeReducers`, `deelUrl` (incl. weigering van niet-UUID-invoer) |
| Regressie fixes | Kritiek-1 (Kritiek-2/3 via de hooktest `usePotjeActies`), Hoog-4/5/6, Issue 7/8/9/10, medium- en lage bevindingen 2026-04-16 |

### E2e — 264 tests (230 t/m TO 9.13, 7 nieuw in PW-16, 8 in PW-17, 6 in PW-18, 7 in PW-19, 6 in PW-20)

| Bestand | Scenario's | Wat gedekt |
|---|---|---|
| `pw1-happy-path.spec.js` | PW-1a/b/c/d/e/f | Storten snelknop, vrij bedrag, disabled, successtate, max-fout, decimaal-afkapping statusmelding |
| `pw2-geen-device-id.spec.js` | PW-2a/b/c | Geen device_id, geen RLS-crash, bootstrapDeviceId |
| `pw3-betaling-modal.spec.js` | PW-3a/b/c | Modal betaling, saldo-check, annuleren |
| `pw4-deelnemen.spec.js` | PW-4a..e | Deelnemen-flow, validatie, profielnaam, localStorage |
| `pw5-keyboard-focus.spec.js` | PW-5a..h | Escape, Tab-trap, focus op invoerveld, Enter, detail-sheet, uitnodigknop focusbaar, action-list Tab-focus |
| `pw6-responsive.spec.js` | PW-6a..e × 4 viewports (PW-6e afzonderlijk) | Tabel op 320/375/768/1440px, knoppen, snelknoppen, action-list op 320px |
| `pw7-profiel-instellingen.spec.js` | PW-7a..h | Naam opslaan/verwijderen, navigatie, radiogroep |
| `pw8-potjeslijsten-en-routing.spec.js` | PW-8a..g | Lege staat, potje in lijst, 404, aanmaken |
| `pw9-terugkerende-deelnemer.spec.js` | PW-9a..e | Terugkerende deelnemer herkend op device_id, afgemelde terugkomer |
| `pw10-naambotsing.spec.js` | PW-10a..e | Bezette naam, profielnaam pre-ingevuld, fout-reset, trim, casing |
| `pw11-realtime-sluiting.spec.js` | PW-11a..d | Realtime sluiting op overzicht en stortenscherm, handmatig sluiten; controleert de eindafrekening op bedragen (totalen, saldo per deelnemer, vereffening € 12,00 Tweede → Sluiter) |
| `pw12-twee-devices.spec.js` | PW-12a..d | Twee devices zelfde potje, realtime sync, naamconflict, afmelding zichtbaar |
| `pw13-betaling-en-afmelden.spec.js` | PW-13a..e | Betaling verlaagt saldo (op bedrag), afmelden blokkeert storten, betaling bij saldo=0, storting na afmelding van een ander (op bedrag) |
| `pw16-sec-securityreview.spec.js` | T13-R1, T13-N1..N6 | Gelijktijdige betalingen (vergrendeling V2), naamregels in de database (TO 9.14) |
| `pw17-sec-leesrechten.spec.js` | T17-L1..L4, G1..G2, H1, R1 | Leesrechten (SCHULD I9, TO 9.23): niet-deelnemer leest geen potje, deelnemers of transacties (op ID én ongefilterd), controle op eigen potje; `potje_voor_deelname` geeft exact de toegestane velden en `null` bij onbekend UUID; `rls.*`, `internal.*` en `lifecycle_*` niet aanroepbaar via de Data API; Realtime levert geen `postgres_changes` van een vreemd potje (controle: eigen potje wel) |
| `pw18-opruimjobs.spec.js` | T18-S1..S2, V1..V2, L1..L2 | Opruimjobs (TO 9.24): `lifecycle_sluit_verlopen_potjes` sluit open potjes > 24 uur (`gesloten_door` null) en laat jongere en al gesloten potjes ongemoeid; `lifecycle_verwijder_oude_potjes` verwijdert potjes > 7 dagen met deelnemers en transacties (cascade) en laat jongere staan; `trg_log_verwijderde_transactie` logt elke verwijderde transactie met alle velden, ook bij cascade. Potjes worden verouderd via de service-client (`aangemaakt_op`). De functies werken op de hele testdatabase, net als de cronjob; asserts alleen op eigen testpotjes. **Niet gedekt:** `internal.verwijder_oude_transactielog` en `internal.verwijder_oude_anonieme_gebruikers` — niet aanroepbaar via de Data API, ook niet met service_role (bewust); testen vraagt een directe databaseverbinding (voorstel: secret `E2E_DATABASE_URL` + SQL-testjob). Tot dan: handmatig gecontroleerd in Digipot-test. |
| `pw19-triggers-deelnemers.spec.js` | T19-M1..M4, A1..A3 | Triggers op deelnemers (TO 9.25): `controleer_max_deelnemers` laat de 20e deelnemer toe en weigert de 21e met `MAX_DEELNEMERS` (via de Data API met de gedeelde sessie); afgemelde deelnemers tellen mee (gelijk aan `valideerDeelnemerNaam` in de client); twee gelijktijdige inserts bij 19 → precies één slaagt (advisory lock, M2). `sluit_potje_bij_laatste_afmelding`: afmelden via `meld_af` terwijl een ander actief is laat het potje open; als laatste actieve sluit het met `gesloten_door` = de afmelder en `gesloten_op` = diens `afgemeld_op`; een update `actief` true → true sluit niets. |
| `pw20-a11y-axe.spec.js` | PW-20a..f | Toegankelijkheid (TO 9.38): `@axe-core/playwright` scant elk scherm op WCAG 2.0/2.1/2.2 A en AA (tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`): nieuw potje (leeg en ingevuld, want een uitgeschakelde knop telt niet mee voor contrast), meedoen als gast, overzicht met de detail-sheet van een deelnemer (met betaling, zodat rode bedragen zichtbaar zijn) en de modals betaling, afmelden en sluiten, storten, eindafrekening, instellingen, profiel, open en gesloten potjes, 404. Elke overtreding faalt de test met regel-ID, impact en selector. Niet door axe gedekt: focusvolgorde (PW-5), 200% zoom (PW-6), begrijpelijkheid en echt screenreadergedrag. |

### Browsers

| Browser | Project | Apparaat |
|---|---|---|
| Chromium | `chromium` | Desktop Chrome/Edge/Brave |
| WebKit | `webkit` | Desktop Safari (macOS) |
| Mobile Safari | `mobile-safari` | iPhone 14 (iOS Safari) |
| Android Chrome | `android-chrome` | Pixel 7 (Android Chrome) |
| Firefox | `firefox` | Desktop Firefox |

Alle 5 browsers gedekt. Totaal 230 tests (46 per browser).

**Platform-skip:** PW-5c (Tab-focus op knoppen) is geskipped op WebKit, Mobile Safari en Android Chrome. Safari en Android focussen standaard geen `<button>`-elementen via Tab — dit is een OS-platformbeperking, geen codebug.

### CI-gedrag (`process.env.CI === 'true'`)

**Geen anonieme aanmelding in e2e (H3, TO 9.9):** alle specs importeren `test`/`expect` uit `e2e/fixtures.js`. Die fixture onderschept in elke testcontext `POST /auth/v1/signup` (503), zodat de app per test geen nieuwe anonieme gebruiker aanmaakt; `bootstrapAnonAuth` is niet-fataal. Tests die een sessie nodig hebben, zetten de gedeelde testsessie met `setAuthInBrowser()`. Contexten via `browser.newContext()` (PW-12) vallen erbuiten.

In de GitHub Actions e2e-job draait Playwright in CI-modus:
- **Alleen Chromium** — `playwright.config.js` selecteert op basis van `isCI` automatisch één project
- **`reuseExistingServer: false`** — dev-server start altijd opnieuw in CI
- **`retries: 1`** — flakiness-buffer
- **`forbidOnly: true`** — `test.only()` blokkeert de CI-run
- **Browser-cache:** `~/.cache/ms-playwright` gecached op Playwright-versie + OS
- **Artifact bij falen:** HTML-rapport (`playwright-report/`) bewaard 14 dagen

### Helpers (`e2e/helpers.js`)

| Functie | Doel |
|---|---|
| `maakSupabaseClient(deviceId?)` | Client met optionele `x-device-id` header |
| `maakTestPotje(supabase, naam)` | Potje met `[E2E]`-prefix (max 30 tekens) |
| `maakDeelnemer(supabase, potjeId, naam, deviceId)` | Deelnemer aanmaken |
| `maakSessieClient()` | Anon-client met de gedeelde sessie, voor aanvallen via de API (PW-15, PW-17) |
| `laadGedeeldeSessie()` | Sessie en `userId` van de gedeelde testgebruiker uit `e2e/.auth/sessie.json` (geëxporteerd sinds TO 9.23, voor Realtime-auth in PW-17) |
| `maakTransactie(potjeId, deelnemerId, type, bedrag, deviceId)` | Transactie mét RLS-header |
| `verwijderTestPotje(supabase, potjeId)` | Cleanup via CASCADE |
| `wachtOpToastMetTekst(page, tekst, timeout?)` | Toast met specifieke tekst |
| `nieuweTestDeviceId()` | UUID v4 voor test-device |

### Testcommando's

```bash
npm run test:run      # Vitest CI — shared/ + web/ (878 unit tests)
npm run e2e           # Alle 5 browsers (lokaal)
npm run e2e:chromium  # Chromium only — snelste feedback
npm run e2e:webkit    # WebKit/Safari
npm run e2e:mobile    # iPhone 14
npm run e2e:report    # HTML rapport
```

### Niet gedekt door unit tests (gemotiveerd)

| Component | Reden | Alternatief |
|---|---|---|
| `ModalSluiten`, `DeelKnop` | Dunne UI rond `usePotjeActies.handleSluiten` en `deelLink` (beide met unit tests) | E2e PW-11c (sluiten), PW-1 (delen) |
| `PaginaPotje` | Router-schil: kiest Deelnemer/Overzicht/Eindafrekening en koppelt hooks; geen eigen logica | E2e PW-1, PW-4, PW-11 |
| `PaginaInstellingen`, `PaginaOpenPotjes`, `PaginaGeslotenPotjes`, `PaginaNietGevonden` | Lijstweergave/links; data-logica zit in `useMijnPotjes` (unit test) | E2e PW-7, PW-8 |
| `logMelding` | Dunne PostHog-aanroep; wordt in alle tests gemockt | Handmatig in PostHog na deploy |
| Vangnet gesloten-check in `PaginaStorten.handleStorten` | Onbereikbaar via de UI: een gesloten potje stuurt de pagina al terug naar Overzicht (ST-10) | E2e PW-11d |

**Kopie-tests opgeruimd (TO 9.28):** verwijderd zijn `handleUndo.regressie`, `handleUndo.afgemeld.regressie`, `handleUndo.gesloten.regressie` (39 tests op een functie die sinds TO 8.4 niet meer bestaat), `usePotjeActies.regressie`, `handleSluiten.nulrijen.regressie` (testte nog de oude UPDATE; sinds traject 12 sluit de RPC `sluit_potje` het potje), `secA2.deelnemerInsertEigenaar.regressie`, de AF/SL-blokken uit het voormalige `usePotjeActies.kritiekeFixes.regressie` (nu `useMijnPotjes.deviceId.regressie`, alleen MP-01/02) en het SEC-3-blok (undo-saldocheck) uit `modalAfmelden.saldocheck.standaardValuta.regressie`. Elk geval is vervangen door een test op de echte hook (UA-D*, UA-T*, UA-S*, UA-A*) of was dode code. Regelregels zelf (`controleerTransactie`, `berekenSaldi`) blijven gedekt in `shared/`.

**Kopie-tests `useMijnPotjes` opgeruimd (TO 9.31):** mutation testing (Stryker, 2026-12-12) liet zien dat 84 tests op `useMijnPotjes` geen enkele fout in de hook vingen: ze testten een kopie van de oude device_id/profielnaam-logica en hielden zo een bug verborgen (S2/S3 leeg zonder profielnaam). Vervangen door `useMijnPotjes.test.jsx` op de echte hook. De overige kopie-tests zijn in TO 9.33 vervangen.

**Kopie-tests volledig vervangen (TO 9.33):** er staan geen 'logica-extractie'-tests meer in `web/src/test/`. Regel: test altijd de échte module (import, `render`, `renderHook`); is logica alleen via een kopie te testen, verplaats die logica dan naar een geëxporteerde functie (in `shared/` of naast de component) en test díé.

**Mutation testing (2026-12-12, Stryker 10 + vitest-runner):** score = deel van de kunstmatig ingebrachte fouten dat de tests vangen. Stand op main c40627f: shared 90%, web 13% (binnen door tests geraakte code 48%), app 12% (binnen geraakte code 82%). Na TO 9.31–9.33: shared `bereken*.js` 93%, web 58% (binnen geraakte code 71%; ongedekt: zie Niet gedekt door unit tests). Niet in CI (duur ~1–3 min per pakket, maar geen drempel afgesproken). Draaien: `npx stryker run` met `testRunner: vitest`; voor web moet de sandbox binnen `web/` staan (`tempDirName: .stryker-tmp`), anders vindt Vitest `@testing-library/jest-dom` niet.

**Dubbele tests (TO 9.36):** een testbestand dat geen enkele mutant uniek doodt en alleen gedeelde logica via een omweg test, voegt niets toe. `logFout.42501.regressie` en `vertaalFout.pgrst116.regressie` (web) zijn daarom verwijderd: de classificatie (A18: 42501 naar Sentry, RLS/PGRST116/REQUEST_TIMEOUT niet) staat in `shared/test/foutClassificatie.test.js`, de vertaling in de shared `vertaalFout`-tests. Mutation score `logFout.js` (53,7%) en `vertaalFout.js` (89,6%) is vóór en na de verwijdering gelijk.

**Bewust geaccepteerde (equivalente) mutanten in de rekenmodules (TO 9.32):** `berekenEindafrekening.bepaalActieveIds` deelvoorwaarden `aangemeldMs <= sluitMs` / `afgemeldMs <= sluitMs` en `!d.afgemeld_op` (in die tak is niemand actief, dus een deelnemer die vóór het sluiten meedeed is ook vóór het sluiten afgemeld; de andere combinaties bestaan niet in de data), `length === 0` (lege set volgt ook zonder de vroege return); `berekenAchtergelatenBedrag` guards `potTotaal === 0 || potSaldo <= 0` en `gestort <= 0` (zonder guard is het aandeel ≤ 0 en valt het onder de drempel); `berekenVereffening` r34 `bedrag >= 0.01` (onbereikbaar na de filter op ± € 0,005). Score `bereken*.js` 93%; de rest is gedood.
| `ModalTransactie` | Idem; bedragslogica gedekt via `valideer.js` | PW-3 |

---

## 19. Build en deployment

**CI-pipeline:** Drie jobs in volgorde:

1. **`test`** — `npm ci` → `lint` → `lint:patronen` → `npm audit` → `test:run` (Vitest: shared, web én app)
2. **`e2e`** — draait na `test`; Chromium only; tegen testdatabase Digipot-test (secrets `E2E_SUPABASE_*`); maximaal één run tegelijk over alle branches (`concurrency: e2e-testdatabase`); Playwright browser gecached; HTML-rapport als artifact bij falen
3. **`deploy`** — draait na `test` én `e2e`; alleen op `main` bij push

Deploy naar Cloudflare Pages vereist dat zowel unit tests als e2e slagen.

**App in CI (TO 9.2):** geen aparte job nodig: `npm ci` installeert ook `app/`, `npm run lint` lint `app/` (eigen ESLint-blok zonder browser-globals), `lint:patronen` scant ook `app/src/`, en `test:run` draait de app-suite. Er is nog geen app-build of -deploy in CI (Expo Go; EAS Build volgt bij de store-build).

**Monorepo-paden (TO 9.0):** `npm ci` draait in de root (installeert alle workspaces). Playwright-stappen draaien met `working-directory: web`; het faal-rapport staat in `web/playwright-report/`. De deploy publiceert `web/dist` via `wrangler pages deploy`. De pre-push hook leest `web/test-results/e2e-resultaat.json`.

**Dagelijkse kwetsbaarhedencheck (TO 9.5):** `.github/workflows/beveiliging.yml` draait elke dag om 05:17 UTC (en handmatig). Job `audit`: `npm audit` op de lockfile (alle workspaces, ook dev-dependencies), aantallen per niveau in de job-samenvatting, en de job faalt bij high of critical → e-mail van GitHub. Moderate/low laten de job niet falen (SCHULD I4). Is er een herstelde versie, maar vraagt een tussenliggend pakket nog de oude, dan zet `overrides` in de root-`package.json` hem vast, met een test op het gebruik (nu `plist` onder `simple-plist`, SCHULD H5). Valt de herstelde versie binnen het gevraagde bereik, dan volstaat bijwerken van de lockfile (`node-forge`, SCHULD H6; `ws` en `js-yaml`, SCHULD H7). Job `levend-houden` (rechten `actions: write`, alleen deze job) schakelt `beveiliging.yml` en `health.yml` dagelijks in via `PUT /actions/workflows/<bestand>/enable`; dat zet GitHubs inactiviteitsteller van 60 dagen terug (oorzaak van H4). Geen actions van derden.

**Health check:** `.github/workflows/health.yml` draait dagelijks om 08:00 UTC en verifieert:
- App bereikbaar op Cloudflare Pages
- Supabase REST bereikbaar + anon key geldig
- INSERT + SELECT werken (mini smoke test — geen DELETE, by design)

De smoke test maakt een potje aan met naam `__healthcheck__` en leest het terug via SELECT. Opruimen van testpotjes gebeurt via een pg_cron job (`digipot-healthcheck-cleanup`, dagelijks 03:30 UTC) die `internal.verwijder_healthcheck_potjes()` aanroept. Deze SECURITY DEFINER functie verwijdert `__healthcheck__`-rijen ouder dan 2 uur zonder dat DELETE-rechten voor `anon`/`authenticated` nodig zijn.

**Branch protection (TO 9.39):** ruleset `main-protection` (id 15177246) op `refs/heads/main`, status *Active*, bypass list leeg (ook geen beheerdersrol: `current_user_can_bypass = never`). Regels: `deletion` (main niet verwijderen), `non_fast_forward` (geen force push), `pull_request` (0 verplichte approvals, want één beheerder kan zijn eigen PR niet goedkeuren; merge, squash en rebase toegestaan) en `required_status_checks` `Unit tests` + `E2e tests (Chromium)` (GitHub Actions, niet strict: de branch hoeft niet bij te zijn met `main`, omdat de e2e-runs al geserialiseerd zijn en strict elke gestapelde PR een extra e2e-run zou kosten). `App e2e (iOS-simulator)` is bewust niet verplicht: door het `paths`-filter start die check niet bij PR's zonder app-wijziging en zou hij die PR's blokkeren (issue #138). De vroegere regel `update` (alleen bypass-actoren mogen bijwerken) is weg; met een lege bypass list zou niemand meer kunnen mergen. Noodprocedure: ruleset tijdelijk op *Disabled*, wijziging doorvoeren, direct terug op *Active*, reden in de PR. Rulesets zijn alleen via de GitHub-UI of met een beheerders-token te wijzigen; Claude-sessies kunnen ze lezen maar niet schrijven.

**Backlog (TO 9.39):** GitHub Issues met labels `app`, `test`, `infra`, `toegankelijkheid`, `geparkeerd` (bewust uitgesteld) en `wacht op besluit`, op het Project-bord "Digipot beheer" (Projects v2, eigendom van het gebruikersaccount). De repo is publiek, dus issues bevatten geen persoonsgegevens, productiecijfers of geheimen.

**Releases en besluiten (TO 9.40):** elke app-build (TestFlight, later Google Play) volgt `docs/RELEASE.md`: bouwen alleen vanaf een schone checkout van een gemergede `main`-commit met groene CI (ook de nog niet verplichte Maestro-check), migraties eerst op Digipot-test en dan productie, upload, TestFlight-testlijst (STORE.md §5), Sentry-sourcemapcontrole. Per build een kop in `CHANGELOG.md` (repo-root) met versie (`app/app.config.js`), buildnummer (EAS `autoIncrement`, `appVersionSource: remote`), commit, kanaal en gebruikerswijzigingen; wijzigingen na de laatste build onder *[Niet gebouwd]*. Aanbevolen git-tag `app-<versie>+<build>` op de buildcommit (nog niet ingevoerd). Builds 1 t/m 3 zijn achteraf vastgelegd; de commit van build 1 is waarschijnlijk `2f68166` (app-code gelijk aan `a226e64`). De website heeft geen builds (deploy per merge) en staat niet in de changelog. Architectuur-, security- en werkwijzebesluiten staan als ADR in `docs/adr/` (index `docs/adr/README.md`, sjabloon `sjabloon.md`): 0001 t/m 0010, achteraf vastgelegd uit FO/TO/SCHULD. Een ADR wordt niet herschreven maar vervangen (status *Vervangen door NNNN*). Publieke repo: geen persoonsgegevens, sleutels of gebruikscijfers in changelog, ADR's of tags.

**Pre-push hook (lokaal):** Blokkeert een push naar `main` als e2e-tests niet succesvol en recent (< 24 uur) zijn gedraaid.

```bash
cp scripts/pre-push-hook.sh .git/hooks/pre-push
chmod +x .git/hooks/pre-push
```

---

## 20–23. Multicurrency t/m Edge Functions

Zie versie 2.6 (ongewijzigd).

---

## 24. Technische schuld

De volledige schuldenlijst (harde schuld A1–A20, strategische schuld B1–B7, items C1–C3 uit audit 2026-04-21, D21 uit audit 2026-04-26 eerste tranche, E1–E10 uit security-audit 2026-04-26 tweede tranche, F1 uit Supabase Data API-melding 2026-05-13) wordt bijgehouden in `docs/SCHULD.md` (sinds v1.12 ook I1–I5 voor de native app).

### internal schema

Het `internal` schema bevat hulpfuncties die niet via de Data API (PostgREST) aanroepbaar mogen zijn. PostgREST exposeert standaard alleen het `public` schema. Functies in `internal` zijn uitsluitend bereikbaar voor `postgres` (via pg_cron of directe DB-toegang).

| Functie | Beschrijving |
|---|---|
| `internal.verwijder_healthcheck_potjes()` | Verwijdert `__healthcheck__`-potjes ouder dan 2 uur. SECURITY DEFINER. Aangeroepen door pg_cron (`digipot-healthcheck-cleanup`, 03:30 UTC dagelijks). |

Dat bestand is de enige bron van waarheid voor openstaande en afgeloste technische schuld.

**Openstaand (per 2026-06-14):**

| Item | Ernst | Omschrijving |
|---|---|---|
| E6 | Medium | Geen rate-limit op `potjes_insert` |
| E8 | Medium | Unicode bidi-control characters niet gefilterd in namen |
| E9 | Laag | Geen rate-limit op `deelnemers_update` |
| E10 | Laag | `Referrer-Policy: strict-origin-when-cross-origin` lekt origin |
| G2 | Laag | `transacties_log` RLS zonder policies — geaccepteerd, zie SCHULD.md G2 |
| G3 | Laag | `is_mijn_deelnemer` aanroepbaar via REST — geaccepteerd, zie SCHULD.md G3 |

**Afgelost in TO-versie 8.10:**

| Item | Ernst | Oplossing |
|---|---|---|
| H1 | Hoog | Kwetsbare dependencies bijgewerkt; `npm audit` 0 kwetsbaarheden. Zie wijzigingslog 8.10. |

**Afgelost in TO-versie 8.9:**

| Item | Ernst | Oplossing |
|---|---|---|
| G1 | Hoog | REVOKE EXECUTE FROM PUBLIC + named roles op 6 SECURITY DEFINER functies. Migraties `20260614000000` + `20260614000100`. |

**Afgelost in TO-versie 8.7:**

| Item | Ernst | Oplossing |
|---|---|---|
| E4 | Hoog | `DROP TABLE push_subscriptions CASCADE`. Migratie `20260530000100`. |
| E5 | Hoog | `REVOKE ALL` + exacte GRANTs per tabel/rol. Migratie `20260530000000`. |
| F1 | Hoog | Expliciete Data API GRANTs toegevoegd aan migratiepad. Migratie `20260530000000`. Productie-actie vereist vóór 30 oktober 2026. |

**Geaccepteerd:**

| Item | Ernst | Reden |
|---|---|---|
| B1 | Medium | TypeScript-migratie te duur voor privéproject |
| B3 | Laag | PII via `error.message` in Sentry — alleen code-strings vandaag |
| E7 | Medium | Open SELECT op alle tabellen — bewuste keuze voor sharemodel |

---

## 21. Wijzigingslog

| Versie | Datum | Wijziging | Reden |
|---|---|---|---|
| 7.4 | 2026-04-25 | **Statusmelding bij afkapping 3e decimaal:** `PaginaStorten.jsx` — `decimaalStatus`-state toegevoegd. `handleVrijeInvoerWijziging` vergelijkt decimaallengte van rauwe invoer vs. afgekapte waarde via regex `[,.]`; bij afkapping (ruw > 2, afgekapt = 2) wordt `decimaalStatus` gezet op `'Bedragen hebben maximaal 2 decimalen.'`. Melding rendeert als `<div role="status">` met klasse `.info-tekst`. State wordt gereset in `handleSnelkeuze` en `handleVrijeInvoerToggle`. `index.css`: `.info-tekst` toegevoegd (zelfde grootte als `.fout-tekst`, kleur `var(--grijs-500)`, WCAG 1.4.3 contrast 4.6:1). `valideerBedragRealtime.test.js`: 4 nieuwe tests in describe-blok '2 decimalen (grenswaarde afkapping)' die borgen dat de validatiefunctie na afkapping altijd `null` teruggeeft. | UX: stille afkapping schond Nielsen heuristiek #1 |
| 7.3 | 2026-04-24 | **Cache-fix `index.html`:** `public/_headers` uitgebreid met specifieke regel `/index.html` met `Cache-Control: no-cache, no-store, must-revalidate`. Zonder deze regel cacht Cloudflare Pages de HTML-shell, waardoor browsers na een deploy de oude bundle-hash laden — ook bij een gewone refresh. Vite genereert content-hashed JS/CSS-assets die nooit verouderen; alleen `index.html` zelf moet altijd vers zijn. | Bug: stale deploy zichtbaar op desktop na Traject-2 deploy |
| 7.2 | 2026-04-24 | **Traject-3: stortenscherm invoervalidatie + kleur:** `beperkDecimalen()` filtert nu ook niet-cijfer/komma/punt tekens (regex `[^0-9,.]`). `valideerBedragRealtime()`: `isNaN` geeft nu foutmelding "Voer alleen cijfers in." i.p.v. `null`; enkel `,` of `.` geeft nog steeds `null`. CSS: `.snelkeuze-knop` rust = `var(--groen-licht)` + border `#bbf7d0`, actief = `var(--groen)` + witte tekst. `beperkDecimalen.test.js`: BD-16 gecorrigeerd (minteken gefilterd), BD-19/20/21/22 nieuw. `valideerBedragRealtime.test.js`: sectie "letters en ongeldige tekens" nieuw (4 tests). `pw6-responsive.spec.js` PW-6e: y-stacking assert herschreven met expliciete `afmeldenBox.y < sluitBox.y` + 60px marge voor hint-paragraaf. | Bug + UX |
| 7.1 | 2026-04-24 | **Tests gesynchroniseerd met traject-2:** Unit UX-01/02 verwijderd (conditionele helptekst-logica bestaat niet meer); UX-03/04/05 toegevoegd (vaste helptekst). E2e: PW-5g (`.knop-uitnodigen` focusbaar via `focus()`), PW-5h (action-list `aria-label` bereikbaar via Tab, Chromium only), PW-6e (action-list verticaal gestapeld op 320px, niet buiten viewport). `pw5-keyboard-focus.spec.js` en `pw6-responsive.spec.js` bijgewerkt. | Testdekking actueel na overzichtscherm redesign |
| 7.0 | 2026-04-24 | **Traject-2: overzichtscherm redesign:** `PaginaOverzicht.jsx` herschreven. Nieuwe `variant="uitnodigen"` op `DeelKnop` voor dashed-border knop boven het actiegrid. Beheer-sectie: van `grid-2` naar `actie-lijst` (BEM) — twee rijen met `ChevronRight`-icon rechts; `aria-label` op beide rijen. Helptekst altijd zichtbaar (`actie-lijst__helptekst`). CSS: `.knop-uitnodigen` (dashed border, hover), `.actie-lijst` en alle BEM-subklassen toegevoegd aan `index.css`. `ChevronRight` geïmporteerd uit `lucide-react`. `DeelKnop.jsx`: `variant="uitnodigen"` afgehandeld als derde classnaam-tak. | UX-review traject 2 |
| 6.9 | 2026-04-24 | **Lucide-icoonmigratie:** `lucide-react` toegevoegd aan `dependencies` in `package.json`. Alle decoratieve emoji's en de custom instellingen-SVG vervangen door Lucide SVG-icons in alle componenten en pagina's (`DeelKnop`, `DeelnemerDetailSheet`, `ModalAfmelden`, `ModalSluiten`, `PaginaOverzicht`, `PaginaNieuwPotje`, `PaginaEindafrekening`, `PaginaInstellingen`, `PaginaOpenPotjes`, `PaginaGeslotenPotjes`, `PaginaProfiel`, `PaginaStorten`, `PaginaNietGevonden`). Conventies: `aria-hidden="true"` op alle icons; size 16/20/22px; strokeWidth 1.5 decoratief / 2 functioneel. §2 dependency-tabel bijgewerkt. | Consistente, styleerbare icoonset; cross-platform gelijke weergave; emoji's niet styleerbaar via CSS |
| 6.8 | 2026-04-24 | **UX stortenscherm:** `PaginaStorten.jsx` — naam deelnemer uit subtitel; gestort-banner verwijderd; preview-kaart verwijderd; knop altijd enabled + inline foutmelding bij klikken zonder bedrag; `geslaagd`-state toegevoegd voor inline successtate ("✓ €X,XX gestort", 1,2s timeout, daarna `navigate`); `setBezig(false)` alleen nog in catch (niet finally, want bij succes navigeert de component weg). `PaginaPotje.jsx` — `useLocation`-import en state-toast-handler verwijderd; `location`-variabele verwijderd. Terminologie: 'inleggen' → 'storten' uniform in UI, FO, TO. E2e PW-1 selector bijgewerkt (knoptekst zonder preview). | UX-review 2026-04-24 |
| 6.7 | 2026-04-23 | **Audit 2026-04-23 — drie bevindingen opgelost:** (#1) `usePotje.js` partial failure commentaar verduidelijkt — `Promise.all` gooit de meest specifieke fout per query zodat `vertaalFout()` een begrijpelijke melding geeft. (#2) `scripts/controleer-patronen.js` uitgebreid met zesde patroon: directe `sessionStorage.`-aanroepen buiten `formulierBuffer.js` zijn nu geblokkeerd in CI. (#3) TO en FO wijzigingslogs bijgewerkt. | Periodieke code-audit 2026-04-23 |
| 6.6 | 2026-04-23 | **`beperkDecimalen()` toegevoegd aan `valideer.js`:** pure exportfunctie kapt invoerstrings af tot maximaal 2 decimalen (komma én punt als scheidingsteken). Geïmporteerd en aangeroepen in `onChange`-handlers van `ModalTransactie` en `PaginaStorten`. `valideerTransactieBedrag()` uitgebreid met decimalen-check als verdediging in de diepte (na de nul-check, vóór de max-check). Testbestand `beperkDecimalen.test.js` toegevoegd (26 tests: 18 voor `beperkDecimalen`, 8 voor de decimalen-check in `valideerTransactieBedrag`). Testcount: 841. | Gebruikers konden meer dan 2 decimalen invullen in bedragvelden |
| 6.5 | 2026-04-22 | **Bottom-sheet restyling `ModalAfmelden`:** titel 'Afmelden?' zonder emoji; subtekst `.modal-afmelden-subtekst`; genummerde lijst `.modal-afmelden-lijst` met `.modal-afmelden-lijst__nummer` cirkels; oranje banner `.modal-afmelden-banner` met icoon (los van de lijst, alleen bij `achtergelatenBedrag > 0`); knoppen gestapeld via `.modal-knoppen--gestapeld`; knoptekst 'Ja, meld me af' (`.knop-gevaar`); drag handle, outside-click, swipe-down. `deelnemerNaam`-prop vervallen uit JSX (niet meer zichtbaar in titel). | UX-restyling conform mockup |
| 6.4 | 2026-04-22 | **Bottom-sheet restyling `ModalSluiten`:** waarschuwingsicoon (roze cirkel, `.modal-sluiten-icoon`), gecentreerde titel (`.modal-titel--center`), subtekst (`.modal-sluiten-subtekst`), rode infobanner (`.modal-sluiten-banner`) met deelnemercount. Prop `aantalActiefDeelnemers` toegevoegd; `PaginaPotje` geeft `deelnemers.filter(d => d.actief !== false).length` door. Slide-up animatie, drag handle, outside-click en swipe-down zelfde patroon als `ModalTransactie`. `potjeNaam`-prop blijft aanwezig (backward-compatible). Knoptekst: 'Ja, sluit de pot'. | UX-restyling conform mockup |
| 6.3 | 2026-04-22 | **Bottom-sheet restyling `ModalTransactie`:** `modal-panel--sheet` animatieklasse (slide-up cubic-bezier 0.32 0.72 0 1, 300ms); `.modal-handle` drag handle met touch swipe-to-dismiss; `.modal-knoppen--gestapeld` gestapelde knoplayout; `.knop-bevestig-inactief` en `.knop-sheet-annuleer` nieuwe knopklassen; `handleOverlayClick` sluit bij klik buiten panel; overlay backdrop aangepast naar `rgba(0,0,0,0.4)`. E2e selectors bijgewerkt in `pw3-betaling-modal.spec.js` en `pw13-undo-en-afmelden.spec.js` (label `Betaald bedrag`, knoptekst `Bevestigen`). | UX-restyling conform moderne bottom-sheet patroon |
| 6.2 | 2026-04-21 | **C2 + C3 afgelost:** `title` op disabled afmeld-knop; sectie Ontwikkelworkflow toegevoegd aan `README.md`. SCHULD.md v1.3: alle items afgelost of geaccepteerd. | Laatste twee schulditems afgelost |
| 1.0–2.9 | 2026-03-01–15 | Zie eerdere versies | — |
| 3.0 | 2026-04-15 | **Android Chrome + Firefox toegevoegd** | Volledige browser-dekking |
| 3.1 | 2026-04-16 | **PW-9 t/m PW-13 toegevoegd;** unit tests 571 → 668 | Gap-analyse na praktijktest |
| 3.2 | 2026-04-16 | **§19 monitoring uitgebreid:** UptimeRobot, Sentry alerts, health check | Monitoring-stack opgezet |
| 3.3 | 2026-04-16 | **§18 CI-gedrag + §19 3-jobs pipeline:** Playwright e2e in CI gedocumenteerd | E2e in GitHub Actions |
| 3.4 | 2026-04-16 | **localStorage-abstractielaag:** `src/utils/storage.js` geïntroduceerd | Technische schuld gesaneerd |
| 3.5 | 2026-04-16 | **Audit-fix:** 2 gemiste overtredingen gemigreerd | Naverificatie |
| 3.6 | 2026-04-17 | **Technische schuld afgelost + CSS-migratie fase 1** | Schuld items 1/5/6 |
| 3.7–4.5 | 2026-04-17 | **CSS-migratie fasen 2–10** | CSS-migratie voltooid |
| 4.6 | 2026-04-18 | **Zombie-preventie trigger** | Potje kon zombie-toestand belanden |
| 4.7 | 2026-04-20 | **4 schulditems + SEC-CRIT** | Audit 2026-04-20 |
| 4.8 | 2026-04-20 | **3 schulditems afgelost** | Audit 2026-04-20 tweede batch |
| 4.9 | 2026-04-21 | **Testinfrastructuur fix** | JSX-transform Vitest isolatie |
| 5.0 | 2026-04-21 | **README + testbestandshernoeming** | A14 + B7 afgelost |
| 5.1 | 2026-04-21 | **Multicurrency definitief niet geactiveerd** | Definitieve beslissing |
| 5.2 | 2026-04-21 | **B3 PII-risico gedocumenteerd** | Bewust geaccepteerd |
| 5.3 | 2026-04-21 | **Gemiddeld saldo per persoon** | UX-verzoek |
| 5.4 | 2026-04-21 | **CI acceptatie-branch** | Stabiele acceptatieomgeving |
| 5.5 | 2026-04-21 | **berekenAchtergelatenBedrag()** | Achtergelaten bedrag waarschuwing |
| 5.6 | 2026-04-21 | **Uitnodigen naar Beheer-sectie** | Header te druk |
| 5.7 | 2026-04-21 | **SCHULD.md aangelegd** | Enige bron van waarheid |
| 5.8 | 2026-04-21 | **B2 afgelost — audit trail** | Verwijderde transacties vastgelegd |
| 5.9 | 2026-04-21 | **B5 afgelost — formulierherstel** | Buffer bij downtime |
| 6.0 | 2026-04-21 | **B4 + C1 afgelost** | Schuld afgelost |
| 6.1 | 2026-04-21 | **UX overzichtscherm** | Screenshot-review |
| 8.4 | 2026-04-26 | **Undo verwijderd:** `handleUndo` verwijderd uit `usePotjeActies`. Toast bij betaling toont geen undo-knop meer. `toonToast` vereenvoudigd (geen actie-parameter). `TOAST_DUUR_UNDO` verwijderd. `PW-13` e2e herschreven. | UX: undo was verwarrend en zelden gebruikt |
| 8.3 | 2026-04-26 | **UX ModalTransactie:** knop groen (`knop-primair`) i.p.v. rood — rood suggereert gevaar. Bedrag op de knop: 'Storten €X,XX' / 'Bevestig €X,XX'. Bedrag-preview verwijderd. | UX-review |
| 8.2 | 2026-04-26 | **CSP Sentry EU-regio fix:** `https://*.ingest.de.sentry.io` toegevoegd aan `connect-src` — Sentry EU-projecten sturen naar `.ingest.de.sentry.io` i.p.v. `.ingest.sentry.io`; browser blokkeerde alle Sentry-requests. **CI PostHog build-vars:** `VITE_POSTHOG_KEY` en `VITE_POSTHOG_HOST` toegevoegd aan de build-stap in `ci.yml` — Vite-env vars zijn alleen beschikbaar als ze tijdens de build worden meegegeven. | Sentry geblokkeerd door CSP; PostHog token leeg in productie |
| 8.1 | 2026-04-26 | **Testopruiming:** (1) `modalDeelnemen.dubbelSubmit.regressie.test.js` en `modalTransactie.dubbelSubmit.regressie.test.js` verwijderd — lege placeholder-bestanden zonder tests. (2) `useMijnPotjes.eq.regressie.test.js` en `useMijnPotjes.ilike.regressie.test.js` samengevoegd tot `useMijnPotjes.naamMatching.test.js` — beide testten overlappende naam-matching logica (SEC-H2 + N4). (3) `multicurrency.constants.formatBedrag.regressie.test.js` hernoemd naar `formatBedrag.valuta.test.js` — naam dekte de lading niet meer na verwijdering van VALUTA_OPTIES. | Testanalyse: overbodige en misleidende testbestanden opgeruimd |
| 8.0 | 2026-04-26 | **Audit laag + D21 afgelost:** D21 kolom nullable; `ModalDeelnemen` Lucide-icons; verbindingsbanner `WifiOff`; `✓`/`!` aria-hidden; `role="list"` potjeslijsten; root-migratiebestanden verwijderd. | Audit lage bevindingen 2026-04-26 |
| 7.9 | 2026-04-26 | **Audit hoge + medium bevindingen opgelost:** CSP PostHog; CI actions v4; `.detail-sluit-knop` WCAG fixes; §17a eventlijst aangevuld; §3 utils-blok aangevuld; D21 gedocumenteerd. | Audit 2026-04-26 |
| 7.8 | 2026-04-26 | **Bugfix kolombreedte 'Uitgegeven':** `col` breedte verhoogd van 72 naar 80px in `PaginaOverzicht.jsx`. **Pot sluiten beperkt tot actieve deelnemers:** `disabled={!heeftTransacties || !ikBenActief}` — afgemelde deelnemers kunnen het potje niet meer sluiten. | Kolomkop 'N' werd afgekapt; sluitlogica beperkt tot actieve deelnemers |
| 7.7 | 2026-04-26 | **Bugfix: ChevronLeft → ChevronRight op Afmelden-rij:** `PaginaOverzicht.jsx` — `ChevronLeft` vervangen door `ChevronRight` op de Afmelden-actierij; `ChevronLeft` verwijderd uit import. | Visuele typefout: pijl wees links (←) i.p.v. rechts (→) |
| 7.6 | 2026-04-26 | **PostHog eventdekking uitgebreid:** `logMelding()` toegevoegd op 13 plaatsen in 7 bestanden. `ModalDeelnemen`: import + `fout_validatie_deelnemen` na validatiefout. `ModalTransactie`: import + `fout_gebruiker_saldo_te_laag` / `fout_gebruiker_niet_actief` / `fout_gebruiker_deelnemer_ontbreekt` per catch-tak. `PaginaStorten`: `fout_validatie_geen_bedrag`, `fout_validatie_bedrag_te_hoog`, `fout_gebruiker_potje_gesloten`, `fout_gebruiker_geen_deelnemer`, `fout_gebruiker_niet_actief` per guard-return. `usePotjeActies`: `fout_gebruiker_undo_niet_eigen`, `fout_gebruiker_undo_saldo_te_laag`, `fout_gebruiker_afmelden_niet_gestort` vóór `toonToast`. `PaginaPotje`: import + `succes_verbinding_hersteld` naast `toonToast`. `DeelKnop`: import + `succes_link_gekopieerd` / `fout_link_kopieer_mislukt`. `ErrorBoundary`: import als module-import (class component, geen hook) + `fout_technisch_crash` na `Sentry.captureException`. §17a (eventlijst) toegevoegd als living reference. | Volledige PostHog dekking op alle gebruikerspaden |
| 9.44 | 2026-12-31 | **High-meldingen `ws` en `js-yaml` in `npm audit` opgelost (SCHULD H7):** nieuwe advisories lieten de dagelijkse kwetsbaarhedencheck falen; dezelfde controle zit in de verplichte check *Unit tests*. `package-lock.json`: `ws` 7.5.14 → 7.5.16 (Metro, React Native-devtools) en 8.23.1 → 8.23.4 (`@expo/cli`), `js-yaml` 4.3.2 → 4.3.3 (ESLint, `@expo/cli`), alle binnen het gevraagde bereik, dus zonder `overrides`. Alleen ontwikkel- en buildtooling: supabase-js gebruikt de ingebouwde WebSocket, niet `ws`. Tests: +5 app `wsEnJsYaml` (versies in de lockfile; bericht heen en weer over beide `ws`-versies; YAML schrijven en lezen). De zes moderate meldingen blijven geaccepteerd (SCHULD I4). FO 6.38. | Dagelijkse kwetsbaarhedencheck rood op `main` (run 52971216060) |
| 9.43 | 2026-12-30 | **High-melding `node-forge` in `npm audit` opgelost (SCHULD H6):** nieuwe advisories voor `node-forge` <= 1.4.6 lieten de dagelijkse kwetsbaarhedencheck falen; dezelfde controle zit in de verplichte check *Unit tests*. `package-lock.json`: `node-forge` 1.4.4 → 1.6.0, binnen het bereik `^1.4.0` van `@expo/cli` en `@expo/code-signing-certificates`, dus zonder `overrides`. Het pakket zit alleen in de Expo-buildtooling (certificaten voor code-signing), niet in de web- of appbundel. Tests: +2 app `nodeForgeCertificaten` (versie; certificaat maken, teruglezen en ermee ondertekenen). De zes moderate meldingen blijven geaccepteerd (SCHULD I4). FO 6.37. | Dagelijkse kwetsbaarhedencheck rood op `main` (run 52754491523) |
| 9.42 | 2026-12-23 | **Twee high-meldingen in `npm audit` opgelost (SCHULD H5):** de dagelijkse kwetsbaarhedencheck faalde sinds 2026-12-22 en daarmee ook de CI-stap *Vulnerability scan*, zodat geen enkele PR nog groen kon worden. (1) `parse5` 7.3.0 via `jsdom` (GHSA-wp8c-jm64-5g84): devDependency `jsdom` in `web/` van ^26.1.0 naar ^31.3.0, `parse5` 8.1.1. (2) `plist` 3.1.1 via `simple-plist` → `xcode` → `@expo/config-plugins` (GHSA-rwwr-mcmf-whxp): root-`overrides` zet `plist` onder `simple-plist` op ^5.2.2, omdat `simple-plist` 1.3.1 (nieuwste) nog ^3.0.5 vraagt. De kwetsbare functie `parseBinary` zit niet in 3.1.1; de melding was hier dus niet te misbruiken, maar blokkeerde CI wel. Beide pakketten zijn testtooling of iOS-buildtooling en zitten niet in de web- of appbundel. Gecontroleerd: `expo prebuild --platform ios` geeft met en zonder override hetzelfde Xcode-project (op willekeurige ID's na). Tests: +2 app `plistOverride`. `web/src/test/setup.js` geeft de verborgen en flex-spans van de deelnemersrij dezelfde display als in de browser: jsdom geeft een `<span>` sinds versie 27 display `inline`, waardoor de toegankelijke naam in 4 tests zonder spaties werd berekend. In Chromium is de naam correct ("Details van Jan Afgemeld"); de app-code en de tests zelf zijn niet gewijzigd. `jsdom` 31 vraagt Node ^22.22.2, ^24.15 of >=26. FO 6.36. | Dagelijkse kwetsbaarhedencheck rood op `main` |
| 9.41 | 2026-12-12 | **Gemiste live-update vlak na het abonneren (web en app):** e2e PW-13b (afmelding elders → Overzicht toont *Al afgemeld*) faalde op `main` na PR 142 twee keer achter elkaar, terwijl dezelfde code een uur eerder slaagde. Oorzaak: `SUBSCRIBED` komt vóór de server de databasekoppeling (replicatie) heeft opgezet; een wijziging in dat tussenstuk geeft geen event, en de herlaadbeurt bij `SUBSCRIBED` (TO 9.26) kon hem ook al gemist hebben. Fix: `usePotje` (web en app) laadt ook opnieuw op het `system`-bericht `postgres_changes`/`ok` via nieuwe helper `maakDatabaseKlaarHandler` (`@digipot/shared/realtimeKanaal`). Tests: +10 shared, +2 web `usePotje.herladenNaVerbinden` (falen zonder de fix), +2 app met de échte supabase-js `RealtimeClient` (nep-WebSocket). Verouderde zin over `maakLaadVolgorde` in §3 (*usePotje (app)*) gelijkgetrokken met TO 9.27. Geen schema- of API-wijziging. FO 6.35. | E2e PW-13b rood op `main` (run 48989349826) |
| 9.40 | 2026-12-12 | **Release-checklist, CHANGELOG en besluitenlog:** nieuw `docs/RELEASE.md` (16 stappen per app-build), `CHANGELOG.md` met builds 1.0.0 (1) t/m (3) achteraf ingevuld uit git-historie en PR's (commit build 1 waarschijnlijk `2f68166`, app-code gelijk aan `a226e64`), en `docs/adr/` met index, sjabloon en ADR 0001–0010 (één repo, native app met Expo, app hoofdversie/website gastversie, deellink zonder rollen, e2e alleen tegen Digipot-test, npm-moderates geaccepteerd, `main` alleen via PR zonder bypass, Maestro op GitHub Actions, coverage-gate). README-documentatielijst bijgewerkt. §19 *Releases en besluiten*. Geen codewijziging. FO 6.34. | Overdraagbaarheid: per build vastleggen wat erin zit; besluiten met reden terugvindbaar |
| 9.39 | 2026-12-12 | **Branch protection aangescherpt en backlog in GitHub:** ruleset `main-protection` zonder bypass (voorheen mocht de beheerdersrol alles omzeilen, ook direct pushen en rood mergen), nieuwe regel `pull_request` (0 approvals), regel `update` verwijderd. Verplichte checks ongewijzigd. Backlog naar GitHub Issues #130–#138 en Project-bord "Digipot beheer"; nieuwe labels. `CLAUDE.md` (merge-instructie met "bypass rules" weg) en `README.md` (verouderde `acceptatie`-flow; die branch bestaat niet meer) bijgewerkt. §19. Geen codewijziging. FO 6.33. | Beheer gestructureerder; overdraagbaar aan projectmaat |
| 9.38 | 2026-12-12 | **Automatische WCAG-controle met axe (teststrategie stap 4) + contrastfix:** nieuwe e2e `web/e2e/pw20-a11y-axe.spec.js` (6 tests, devDependency `@axe-core/playwright` 4.14.1, `npm audit` schoon). De eerste scan vond een overtreding van WCAG 1.4.3: wit op `--groen` #16a34a = 3,3:1 (nodig 4,5:1) op elke actieve `knop-primair` (Potje aanmaken, Meedoen, Storten, Nieuw potje starten, Terug naar home), en groene bedragen op wit ook 3,3:1. Fix: `--groen` naar #15803d (5,0:1 in beide richtingen), één variabele in `web/src/index.css`. Eerder viel dit niet op doordat de knop op het startscherm leeg uitgeschakeld is (uitgezonderd van contrast). De CI-run met data vond daarna nog: 1.4.3 `.sectie-label` ("Beheer") en de betaald-cel bij € 0 in de deelnemerstabel (grijs-400 = 2,5:1 → grijs-600/grijs-500), en `.knop-bevestig-inactief` op Storten (klikbaar voor validatie, dus contrast vereist; grijs-500 → grijs-600); 2.5.3 Label in Name: deelnemersrij (`aria-label` "Details van X" week af van de zichtbare tekst → naam uit de inhoud met verborgen "Details van " ervoor, nieuwe utility `.visueel-verborgen`), uitnodigknop (`DeelKnop`, aparte aria-label weg: zichtbare tekst is de naam) en Tikkie-knop (aria-label begint nu met de zichtbare tekst); 1.4.3 `.modal-sluiten-banner`: `--rood` #dc2626 op `--rood-licht` = 4,0:1 → nieuwe variabele `--rood-700` #b91c1c (5,3:1), ook voor label en bedrag van de rode totaalkaart in de detail-sheet (zelfde combinatie, PW-20c scant die sheet nu ook). PW-20a wacht op het einde van de opacity-transitie van `.knop` vóór de scan. App (`app/src/thema.js` groen #16a34a) niet gewijzigd: daar alleen knoptekst 17pt semibold; zie WCAG-review. FO 6.32. | Teststrategie 2026-12-12, stap 4 |
| 9.37 | 2026-12-12 | **Maestro-flows voor de geldroutes (teststrategie stap 3):** `app/e2e/flows/03-betalen-en-afmelden.yaml` (betaling te hoog geweigerd, geldige betaling, afmelden met tweede deelnemer erbij) en `04-sluiten-en-eindafrekening.yaml` (zelf sluiten, Eindafrekening). Daarmee hebben betalen, afmelden en sluiten in de app een e2e-test; eerder alleen aanmaken, meedoen en storten. Flow 02 en 03 wachten na `openLink` tot 20 s op de iOS-vraag "Open in Digipot?" (die verscheen soms te laat voor de directe tik). Geen app-code gewijzigd. FO 6.31. | Teststrategie 2026-12-12, stap 3 |
| 9.36 | 2026-12-12 | **Lege en dubbele testbestanden opgeruimd (testvalidatie punt 5):** verwijderd: de lege stubs `modalDeelnemen.dubbelSubmit.regressie.test.js` en `modalTransactie.dubbelSubmit.regressie.test.js` (stonden al als verwijderd in 8.1 maar waren terug, met uitsluiting in `web/vite.config.js`; die uitsluiting is weg), `logFout.42501.regressie.test.js` (5) en `vertaalFout.pgrst116.regressie.test.js` (20). Mutation testing toont dat ze geen fout vangen die andere tests niet al vangen (score `logFout.js` en `vertaalFout.js` ongewijzigd); de regels staan in shared `foutClassificatie`/`vertaalFout`-tests. `filterLogica.regressie` was al weg in 9.31. Web-unit 324 → 299, coverage ongewijzigd (83,7% regels). Geen codewijziging. FO 6.30. | Testvalidatie 2026-12-12, punt 5 |
| 9.35 | 2026-12-12 | **E2e controleert de eindafrekening op bedragen (testvalidatie punt 4):** PW-11a/c keken alleen of een kop of een losse regex verscheen; PW-11d had een `if` die de test altijd liet slagen. Nu: PW-11a controleert kop, sluitregel, saldo € 30,00, '+€ 0,00' en 'Alles vereffend'; PW-11c bouwt een echt verrekenscenario (Sluiter stort 30 en betaalt 30, Tweede stort 20) en controleert totalen € 50,00 / € 30,00, +€ 12,00 / -€ 12,00 en de overboeking Tweede → Sluiter € 12,00; PW-11d verwacht de terugsturing naar Overzicht met eindafrekening en geen extra storting in de database. `pw13-undo-en-afmelden` hernoemd naar `pw13-betaling-en-afmelden` (undo bestaat sinds 8.4 niet meer); PW-13b wacht niet meer met `waitForTimeout` maar controleert 'Al afgemeld' en een uitgeschakelde Storten-knop; PW-13a/d/e controleren saldo en bedragen. Geen codewijziging. FO 6.29. (9.34 gereserveerd voor PR 124.) | Testvalidatie 2026-12-12, punt 4 |
| 9.34 | 2026-12-12 | **Onafgevangen `Linking.openURL` in Instellingen (app):** `SchermInstellingen` riep `Linking.openURL(PRIVACY_URL/SUPPORT_URL)` aan zonder `catch`. Op het toestel van de Apple-beta-review (build 1.0.0 (2)) weigerde iOS de browser te openen (de app ging niet naar de achtergrond; DNS speelt bij die weigering geen rol). Gevolg: onhandled rejection in Sentry en geen feedback. Nu via nieuwe util `app/src/utils/openWebpagina.js`; bij `mislukt` een `Foutmelding` (nieuwe prop `selecteerbaar`) met het adres en PostHog-event `fout_webpagina_openen_mislukt` (`actie: privacy|support`, geen PII). Bewust niet naar Sentry: het is een toestelbeperking, geen bug, en Sentry-ruis was de aanleiding; zelfde keuze als `openTikkie`. Geen fallback naar `digipot.pages.dev`: een weigering door iOS geldt voor elk https-adres, dus een tweede adres helpt niet, en een tijdelijk domein in de bundle wordt na koppelen van digipotapp.nl dode code. Zelfde toestel, zelfde sessie: `Linking.openSettings()` op Profiel ("Unable to open app settings") nu via `openTelefoonInstellingen()` met melding onder de knop. Alle overige Linking/Share-aanroepen nagelopen: `openTikkie` en `deelLink` vingen al af. Nieuwe testbestanden `app/test/openWebpagina.test.js` (11) en `app/test/openTelefoonInstellingen.test.js` (3). Geen schema-, API- of CSP-wijziging. FO 6.28, SCHULD I16. | Sentry-melding 2026-12-12 (build 1.0.0 (2)) |
| 9.33 | 2026-12-12 | **Alle kopie-tests in web vervangen door tests op de echte code (testvalidatie punt 1):** de resterende 'logica-extractie'-bestanden testten een kopie van de logica en vingen geen enkele fout in de echte code (mutation score 0%). Nieuw: `componenten.test.jsx` (DeelnemerRij, DeelnemerDetailSheet, ErrorBoundary, ModalAfmelden), `modals.test.jsx` (ModalTransactie, ModalDeelnemen), `paginaEindafrekening.test.jsx` (referentiescenario A, vereffening, sluitregel, openTikkie), `paginaStorten.test.jsx`, `paginaOverzichtProfiel.test.jsx` (incl. laatste actieve deelnemer), `usePotje.test.jsx` (laden, gast-route, herkenning, realtime), `supabaseClient.test.js` (env-controle, `bootstrapAnonAuth`), AW-06 in `paginaNieuwPotje.naamWcag`. Verwijderd: 20 kopie-bestanden (o.a. `paginaStorten.*` 72 tests, `usePotje.regressie/delete/deelnemerHerkenning`, `isMijnDeelnemer.fase3` — JS-kopie van een oude SQL-versie met device-id-pad). **Code:** `bootstrapAnonAuth` in `supabaseClient.js` geëxporteerd met injecteerbare auth-client (gedrag ongewijzigd); `supabaseClient.js` telt mee in coverage. Web-unit 479 → 324 tests, web-coverage 40,1 → 83,7% regels, drempel 83/73/82/78. Mutation score web 13% → 58% (binnen door tests geraakte code 48% → 71%; overlevers zijn vooral CSS-klassen en opmaak zonder gedrag). Geen functionele wijziging. FO 6.27. | Testvalidatie 2026-12-12, punt 1 |
| 9.32 | 2026-12-12 | **Geldlogica: gaten uit mutation testing gedicht (shared):** nieuw `shared/test/geldlogica.mutanten.test.js` (14 tests, GM-01..13) op fouten die Stryker kon inbouwen zonder dat een test faalde: sortering crediteuren én debiteuren in `berekenVereffening` (bepaalt wie aan wie betaalt en hoeveel overboekingen), drempel ± € 0,005, tekort zonder crash, restant van precies € 0,01; `potTotaal/potUitgaven/potSaldo` in `berekenEindafrekening`; null-deelnemers; BS-5 met een deelnemer die ná het sluiten meedeed; `rond(-0)`, onbekende deelnemer, `wasActiefOp`. Mutation score rekenmodules (`bereken*.js`) 86% → 93%. Overgebleven mutanten zijn equivalent of onbereikbaar (zie §18 Mutation testing). Shared 471 → 485 tests. Geen codewijziging. FO 6.26. | Testvalidatie 2026-12-12, punt 3 |
| 9.31 | 2026-12-12 | **Open/Gesloten potjes (web) op de eigen sessie (SCHULD I7 afgelost):** `web/src/hooks/useMijnPotjes.js` zoekt eigen deelnemers met `eq('user_id', auth.uid())`, zoals de app, en verrijkt via `@digipot/shared/mijnPotjes` (`isMijnDeelnemer = d.user_id === userId`). Tot nu zocht web op `device_id` (sinds D21 altijd leeg) en `ilike('naam', profielnaam)`: zonder profielnaam bleef S2/S3 leeg en "mijn verrekening" kon bij een naamgenoot horen. Realtime-kanaal heet nu `mijn-potjes-<status>` (was gekoppeld aan device-ID en ontbrak zonder device-ID). Late antwoorden na unmount worden genegeerd. `useDeviceId` (web) was daarna dode code en is verwijderd. Gevonden met mutation testing (Stryker): `useMijnPotjes` 0% gedood, de 84 tests erop testten een kopie. Nieuw `web/src/test/useMijnPotjes.test.jsx` (18 tests, `renderHook` met nep-Supabase; mutation score hook 87%); verwijderd: `filterLogica.regressie` (FL-1..7; LF-2 verplaatst naar `logFout.test.js`), `useMijnPotjes.deviceId/herlaad/naamMatching/regressie`, `useDeviceId.regressie` en het useDeviceId-blok uit `constants.useFocusTrap.regressie` (was `constants.useDeviceId.useFocusTrap.regressie`). E2e PW-8c zet geen profielnaam meer. Web-unit 558 → 479, web-coverage 33,4 → 40,1% regels; drempel web 40/26/40/29. Geen schema- of API-wijziging. FO 6.25. | Testvalidatie 2026-12-12 (mutation testing) |
| 9.30 | 2026-12-12 | **Coverage-gate in CI (teststrategie stap 2):** CI draait `test:coverage` met drempels per pakket (§18 Coverage-gate): shared 100% regels en functies, web en app 'niet dalen'. Web en app tellen nu alle broncode mee (app was vertekend 95%, eerlijk 21,5%). Nieuw `shared/test/dekkingsgaten.test.js` (12 tests: `heeftGestort`, `verrijkMijnPotjes` zonder eigen deelnemer, `vertaalFout` 42501/onbekend/toString, `wellKnown` zonder invoer, eindafrekening met deelnemer na sluiten). Twee onbereikbare vangnetten in `valideer.js` uitgesloten met `v8 ignore` + reden. Geen functionele wijziging. FO 6.24. | Teststrategie 2026-12-12, stap 2 |
| 9.29 | 2026-12-12 | **Native e2e-tests met Maestro (traject 15):** nieuwe workflow `.github/workflows/app-e2e.yml` (macOS-26, iOS-simulator, Release-build ad-hoc ondertekend, Maestro 2.13.0); flows `app/e2e/flows/01-aanmaken-meedoen-storten.yaml` en `02-meedoen-via-link-en-live-updates.yaml` (regressie DIGIPOT-APP-1); script `tweedeDeelnemer.js` (tweede toestel via REST met anon key); `opruimen.mjs` (prefix `[APP-E2E]`). Vangnet `app/config/e2eOmgeving.js`: e2e-build (`DIGIPOT_E2E=1`) laadt `.env.e2e.local`, alleen host Digipot-test, geen Sentry/PostHog. ESLint-blokken voor Maestro-scripts (GraalJS) en `app/e2e/*.mjs`; `.gitignore` voor `app/ios`, `app/android`, `app/build`, `maestro-uitvoer`; npm-scripts `e2e:app` en `e2e:app:opruimen`. Veldlabels uit de toegankelijkheidsboom (`ZICHTBAAR_LABEL`, 5 schermen/sheets): dubbel voorlezen en tik op label i.p.v. veld. Bugfix gevonden met Maestro: na meedoen via een link toonde het Overzicht in de app € 0,00 (gastweergave zonder transacties, niet herladen) → `verwerkDeelname()` herlaadt; SCHULD I15. CI: simulator ad-hoc ondertekend (Keychain), vroeg gestart, `MAESTRO_DRIVER_STARTUP_TIMEOUT`, schermboom en app-log in de joblog bij falen. Tests: `app/test/e2eOmgeving.test.js` (10), `app/test/toegankelijkheid.test.js` (2). FO 6.23, SCHULD 1.30 (I1 deels afgelost). | DIGIPOT-APP-1 werd door geen enkele test gevangen |
| 9.28 | 2026-12-12 | **Echte hooktest `usePotjeActies` + fout gesloten potje (web):** nieuwe `web/src/test/usePotjeActies.test.jsx` (19 tests, `renderHook` met nep-Supabase) dekt de hook 100% (regels) en vervangt 97 kopie-tests die een kopie van de logica of de verwijderde `handleUndo` testten. De test vond een bug: `handleTransactie` gaf `potjeStatus` niet mee aan `controleerTransactie`, waardoor een storting/betaling in een gesloten potje pas door RLS (42501) werd geweigerd met de misleidende melding "Je sessie is niet herkend"; nu `POTJE_GESLOTEN` vóór de database (zoals de app al deed). Web-unit 636 → 558, coverage `usePotjeActies.js` 0% → 100% regels, web totaal 31,9% regels. Geen schema- of API-wijziging. FO 6.22. | Teststrategie stap 1 (kopie-tests vervangen) |
| 9.27 | 2026-12-12 | **Laadscherm bleef hangen na TO 9.26 (web en app):** `maakLaadVolgorde` liet alleen de láátst gestarte load de state zetten en `laden` beëindigen. Elke nieuwe `SUBSCRIBED` (of terugkeer naar de app) startte een load en hield het laadscherm vast; bij herhaalde herverbindingen verscheen het potjescherm pas na > 30 s (Maestro flow 02, PR 112). Nu: `magToepassen(nr)` past een resultaat toe zolang er geen nieuwer resultaat is toegepast. De eerste load die klaar is toont de data en beëindigt het laden; een ouder resultaat overschrijft nooit een nieuwer. Borging PW-1b blijft: `laden` wordt alleen false door een toegepaste load (dus mét data of foutmelding). Web wist nu ook `fout` na een geslaagde load. Tests: shared `maakLaadVolgorde` 2 → 5, web `usePotje.herladenNaVerbinden` 4 → 6 (3 nieuwe falen zonder de fix). Geen schema- of API-wijziging. FO 6.21. | Regressie uit TO 9.26, gevonden door Maestro flow 02 |
| 9.26 | 2026-12-11 | **Gemiste live-updates na openen of herverbinden (web en app):** `usePotje` laadt de data opnieuw bij elke `SUBSCRIBED` van het realtime-kanaal via nieuwe helper `maakKanaalStatusHandler` en bewaakt de volgorde van loads met `maakLaadVolgorde` (beide in `@digipot/shared/realtimeKanaal`). Oorzaak: de eerste load startte vóór het abonnement, dus een wijziging in dat tussenstuk (of tijdens een verbroken verbinding) bleef onzichtbaar tot de volgende herlaadbeurt. Gevonden via de wankele e2e PW-12b/d (slaagden alleen bij retry). Tests: +5 shared, +4 web (`renderHook` met de echte hook; falen zonder de fix). De eerste CI-run toonde dat een verouderde load `laden` te vroeg op false zette (PW-1b wankel); ook dat is bewaakt. Geen schema- of API-wijziging. FO 6.20. | E2e PW-12 wankel in CI-runs van PR 116 en 117 |
| 9.25 | 2026-12-11 | **E2e PW-19 triggers op deelnemers:** nieuwe spec `web/e2e/pw19-triggers-deelnemers.spec.js` (7 tests) tegen Digipot-test voor `check_max_deelnemers_voor_insert` en `trg_sluit_potje_bij_laatste_afmelding`, inclusief de race bij gelijktijdig meedoen. Expliciet vastgelegd: afgemelde deelnemers tellen mee voor het maximum. Geen wijziging in app, webapp of database. FO 6.19. | Coverage-analyse 2026-12-11: beide triggers hadden geen test |
| 9.24 | 2026-12-11 | **E2e PW-18 opruimjobs en log-trigger:** nieuwe spec `web/e2e/pw18-opruimjobs.spec.js` (6 tests) tegen Digipot-test. Borgt de grenzen (24 uur sluiten, 7 dagen verwijderen) met een potje aan beide kanten, cascade naar deelnemers en transacties, en de log-trigger bij directe en cascade-verwijdering. De twee `internal.*`-jobs blijven ongetest via e2e (zie §18). Geen wijziging in app, webapp of database. FO 6.18. | Coverage-analyse 2026-12-11: deze jobs verwijderen data en hadden geen test |
| 9.23 | 2026-12-11 | **E2e PW-17 leesrechten:** nieuwe spec `web/e2e/pw17-sec-leesrechten.spec.js` (8 tests) tegen Digipot-test. Borgt de SELECT-policies van traject 11 (`potjes_select`, `deelnemers_select`, `transacties_select` via `rls.is_deelnemer_van`), de veldenset van `potje_voor_deelname`, dat hulp- en opruimfuncties niet via de Data API bereikbaar zijn en dat Realtime `postgres_changes` RLS respecteert. Elke negatieve test heeft een positieve controle in hetzelfde scenario. `laadGedeeldeSessie()` in `helpers.js` geëxporteerd. Geen wijziging in app, webapp of database. FO 6.17. | Coverage-analyse 2026-12-11: SCHULD I9 was zonder test afgelost |
| 9.22 | 2026-12-11 | **Eindafrekening: laatste afmelder telt als actief (BS-5):** `shared/src/berekenEindafrekening.js` bepaalt de actieve deelnemers via nieuwe interne functie `bepaalActieveIds()`. Normaal ongewijzigd (`wasActiefOp(d, gesloten_op)`). Is niemand actief, dan tellen de deelnemer(s) met de hoogste `afgemeld_op` ≤ sluitmoment als actief. Oorzaak: `trg_sluit_potje_bij_laatste_afmelding` zet `gesloten_op = afgemeld_op`, en "afmelden op sluitmoment telt niet mee" maakte iedereen afgemeld: factor ongebruikt, bijdrage = volledige inleg, som verrekeningen = −potSaldo (fantoomschuld zonder crediteur, dus `berekenVereffening` leeg en "Alles vereffend" naast "Moet bijbetalen"). Geen databasewijziging, geen migratie; app, web, `mijnPotjes` (S3) gebruiken dezelfde functie. Nieuw testbestand `shared/test/berekenEindafrekening.laatsteAfmelder.regressie.test.js` (5 tests, eerst rood, na fix groen). Doorgestreepte naam = `actief === false` (afgemeld), blijft zo. 1198 tests. | Bug TestFlight 1.0.0 (2), potje "Test 3" |
| 9.21 | 2026-12-11 | **Privacyverklaring 2.0 en Hulp en contact 2.0:** `web/public/privacy.html` en `support.html` herschreven (AVG art. 13 volledig: adres/KvK Capica B.V., IP-adres en user agent in `auth.sessions`, PostHog-cookie op web, belangenafweging, bewaartermijnen logs/Sentry/PostHog, doorgifte, alle rechten). Structuur toegankelijker (nav, caption, th scope, scrollregio, focusrand). Nieuwe test `statischePaginas.privacySupport.test.js` (37 tests). Geen wijziging in app, webapp, CSP of database. STORE.md 1.6 (stap 22 PostHog IP), FO 6.15. Bevinding: zone digipotapp.nl staat niet in het Cloudflare-account en het Pages-project `digipot` heeft alleen `digipot.pages.dev` (SCHULD I2 blijft open). | AVG-volledigheid vóór indienen in de stores |
| 9.20 | 2026-12-11 | **Realtime-fout bij storten in de app (Sentry DIGIPOT-APP-1):** `usePotje` (app en web) opent zijn kanaal met `uniekeKanaalNaam()` uit nieuwe module `shared/src/realtimeKanaal.js`. Oorzaak: SchermPotje en SchermStorten zijn in de app tegelijk gemount en openden een kanaal met dezelfde naam; `supabase.channel()` gaf het al gesubscribede kanaal terug en `.on()` gooide. Gevolg was geen crash, wel een stortenscherm zonder live-updates. App-hook: `gestopt`-vlag per effect-run tegen een kanaallek na snelle remount. Tests: `shared/test/realtimeKanaal.test.js` (3), `app/test/realtimeKanaal.test.js` (3). FO 6.14, SCHULD 1.27 (I14). | Eerste TestFlight-build, Sentry-melding 2026-12-11 |
| 9.19 | 2026-12-11 | **iOS-submit hersteld:** `ascApiKeyPath`, `ascApiKeyIssuerId` en `ascApiKeyId` uit `app/eas.json` → `submit.production.ios` verwijderd. EAS weigert een lege `$VAR`-verwijzing ("is not allowed to be empty"), waardoor `eas submit` faalde zonder lokale omgevingsvariabelen. Nu kiest de gebruiker de sleutel interactief en bewaart EAS hem. Test borgt dat de velden ontbreken en dat er geen sleutelmateriaal in staat. Eerste iOS-build geslaagd (EAS-build 2b15426b). STORE.md 1.5, FO 6.13, SCHULD 1.26. | `eas submit` faalde bij eerste TestFlight-upload |
| 9.18 | 2026-12-11 | **App Store Connect-app gekoppeld:** `app/eas.json` → `submit.production.ios.ascAppId` = `6846003044`. Zonder deze waarde probeert `eas submit` zelf een app-record aan te maken, wat met de rol App Manager en een bestaand record faalt of een dubbel record oplevert. Test in `app/test/storeConfig.test.js` borgt de waarde en het formaat (alleen cijfers). Geen codewijziging in app of web. STORE.md 1.4, FO 6.12, SCHULD 1.25. | Voorbereiding eerste iOS-build en TestFlight |
| 9.17 | 2026-12-09 | **Restpunten securityreview (traject 14):** L2 — migratie `20261209190000` heft de Edge Function-cronjobs, `digipot_roep_lifecycle_aan` en twee Vault-secrets op; `health.yml` controleert geen Edge Function meer. Vangnet e2e als allowlist op `TEST_HOST`. `schoonNaamOp()` in shared; zes schermen (web + app) gebruiken het. WCAG 3.3.1/4.1.3 op Aanmaken (web). M3 vastgelegd als geaccepteerd risico. Tests SN-01..07, AW-01..05, NO-01/02, TE-M1 uitgebreid. SCHULD 1.24. | UX-/WCAG-review en securityreview 2026-12-09 |
| 9.16 | 2026-12-09 | **Docs — M1 afgerond:** 91 e2e-testgebruikers (`@digipot-e2e.test`) uit productie verwijderd (akkoord eigenaar); GitHub-secret `SUPABASE_SERVICE_ROLE_KEY` (productie) verwijderd. Geen codewijziging. SCHULD 1.23 (J2 afgelost). | Securityreview 2026-12-09 (M1) |
| 9.15 | 2026-12-09 | **E2e naar aparte testdatabase (traject 13b, securityreview M1):** e2e-job gebruikt GitHub-secrets `E2E_SUPABASE_*` (project Digipot-test) i.p.v. de productie-secrets; `concurrency: e2e-testdatabase` (één run tegelijk). Nieuw `web/e2e/testomgeving.js` (laden `.env.e2e.local` + vangnet tegen productie-ref), aangeroepen in `playwright.config.js`, `global-setup.js`, `global-teardown.js`; e2e-bestanden laden `.env.local` niet meer. E2e-webserver op poort 5174 met `--strictPort`. Digipot-test bijgewerkt met migratie `20261209000000`; schema vergeleken met productie (§18 *Testdatabase*). Unit test TE-M1 (9 cases). SCHULD J2. | Securityreview 2026-12-09 (M1); twee parallelle e2e-runs vertraagden de live app |
| 9.14 | 2026-12-09 | **Securityreview 2026-12-09 — fixes M2, M4, L1, L4 (traject 13):** advisory lock per potje in `controleer_potsaldo` en `controleer_max_deelnemers` (race: saldo onder nul / >20 deelnemers); CHECK-constraints op potje- en deelnemernamen (getrimd, geen controle-/zero-width-/bidi-tekens) en unieke index op `lower(naam)` per potje; `bevatOngeldigeTekens()` in `shared/valideer` en vertaling in `vertaalFout`; `.gitignore` dekt `web/e2e/.auth/`; CI-workflows met `permissions: contents: read`. Migratie `20261209000000`, noodprocedure, unit tests VT-01..10 en VF-NO-01..04, e2e PW-16. SCHULD 1.21. | Securityreview 2026-12-09 (rapport in projectbestanden) |
| 9.13 | 2026-12-09 | **EAS-project gekoppeld:** `eas init` maakte @beekelaar/digipot aan; `app/app.config.js` zet `extra.eas.projectId` nu vast i.p.v. via de omgevingsvariabele `EAS_PROJECT_ID` (die verviel). Zonder ID faalde `eas build`. Test in `storeConfig.test.js`. | Voorbereiding iOS/Android-build |
| 9.12 | 2026-12-09 | **Apple Team ID:** `app/eas.json` → `submit.production.ios.appleTeamId` = `J6P3R2FVUJ` (Capica B.V.). Test in `app/test/storeConfig.test.js` borgt Team ID-formaat en dat de ASC API-sleutel alleen via omgevingsvariabelen komt. | Voorbereiding iOS-submit |
| 9.11 | 2026-12-06 | **Docs:** SCHULD I10 vastgelegd (pg_cron `digipot-anonieme-gebruikers-opschonen`, `internal.verwijder_oude_anonieme_gebruikers()`); `web/public/privacy.html` versie 1.1 noemt de bewaartermijn. Geen codewijziging. | AVG-transparantie |
| 9.10 | 2026-12-06 | **Traject 12 — schrijfrechten afschermen (I11–I13):** RPC's `sluit_potje` en `meld_af` (stap A); UPDATE op `potjes`/`deelnemers` en DELETE op `transacties` ingetrokken, INSERT op kolomniveau (stap B, na deploy). `@digipot/shared/potjeSchrijfacties` (nieuw); web en app sluiten en melden af via de RPC's. E2e PW-15. Ontbrekend migratiebestand `20261205203839_anonieme_gebruikers_opruimen.sql` teruggezet; migratie-README bijgewerkt. | Security (review 2026-12-05) |
| 9.9 | 2026-12-05 | **H3 — stabiele e2e:** fixture `e2e/fixtures.js` blokkeert anonieme aanmelding in testcontexten (eerste poging met storageState teruggedraaid). | Betrouwbare CI |
| 9.8 | 2026-12-05 | **Traject 11 afgerond:** stap B toegepast na deploy; correctie stap C (eigen deelnemer-rij zichtbaar, gevonden door e2e SA2-E3). Health check bevestigt afscherming. SCHULD I9, I7 en E7 afgelost. | Privacy/security |
| 9.7 | 2026-12-05 | **Traject 11 — potjes afschermen (I9):** schema `rls` met hulpfuncties, RPC `potje_voor_deelname`, `controleer_max_deelnemers` als SECURITY DEFINER (stap A, toegepast); policies alleen-deelnemers (stap B, na deploy). `@digipot/shared/gastToegang` (nieuw); `usePotje` web en app met gast-route; health check en e2e-helper aangepast. | Privacy/security |
| 9.6 | 2026-12-05 | **Traject 10 — store-gereed:** iconen en splash, privacy manifest, export compliance, geen Face ID, universal links / App Links (app-config + `.well-known` uit secrets via `@digipot/shared/wellKnown` en `scripts/genereer-well-known.js` in de deploy-job), Sentry-plugin + Metro-config, `eas.json`, merkkleur blauw, privacy- en supportpagina, migratie bewaartermijn `transacties_log` (nog niet toegepast). `docs/STORE.md` nieuw. | Publicatie App Store / Google Play |
| 9.5 | 2026-12-05 | **Dagelijkse kwetsbaarhedencheck:** nieuwe workflow `beveiliging.yml` (npm audit, faalt bij high/critical) met job die de geplande workflows actief houdt. | Wens eigenaar; voorkomt herhaling H4 |
| 9.4 | 2026-12-05 | **Traject 9 — Instellingen in de app:** S1–S4 (routes `instellingen/*`), tandwiel op schermen 1, 4 en 5, `useMijnPotjes` (app) op `user_id`, `@digipot/shared/mijnPotjes` (nieuw, 5 tests), profielnaam vult Deelnemer vooraf in, tekstgrootte via systeeminstelling. Nieuwe dependency `@expo/vector-icons`. Bevinding web: naam-zoeken in `useMijnPotjes` toont potjes van naamgenoten (SCHULD I7). | Native app (iOS/Android) |
| 9.3 | 2026-12-05 | **Traject 8 — meedoen en transacties in de app:** routes `potje/[id]/index` (SchermPotje → Deelnemer/Overzicht/Eindafrekening) en `potje/[id]/storten`; sheets Betaling, Afmelden, Pot sluiten; Eindafrekening met `openTikkie`. Schrijfacties in `app/src/acties/potjeActies.js` (getest met nep-Supabase). Idempotente stortingen en betalingen (één sleutel per bedrag-keuze, duplicaat op `transacties_idempotency_key_unique` = succes). VoiceOver-aankondigingen via `useAankondiging` (iOS kent geen live regions). Verwijzingen naar de webversie uit de app verwijderd. **Shared:** `transactieRegels` (nieuw), `SNELBEDRAGEN` in constants. **Web:** `usePotjeActies.handleTransactie` gebruikt `controleerTransactie` (zelfde fouten), `PaginaStorten` gebruikt `SNELBEDRAGEN`; geen gedragswijziging. 1042 tests. | Native app (iOS/Android) |
| 9.2 | 2026-12-05 | **Native app — eerste versie (traject 7):** nieuwe workspace `app/` (`@digipot/app`, Expo SDK 58, Expo Router, React Native 0.88). Platformlaag met web-interface (§3a): Keychain/Keystore-opslag incl. sessie in delen met generatiewissel, Sentry React Native, PostHog RN met web-privacy + `persistence: memory`, native deelmenu met vaste link op digipotapp.nl. Schermen Aanmaken en Overzicht (lezen + realtime, pull-to-refresh, herladen bij voorgrond). Bundle ID / package `nl.digipotapp.app`. `app.config.js` met allowlist voor publieke config (service_role kan nooit in de bundle). **Shared:** `foutClassificatie`, `realtimeReducers` (verplaatst uit web, gedrag ongewijzigd) en `deelUrl` (nieuw). **Web:** `logFout` en `usePotje` gebruiken de gedeelde modules; `react`/`react-dom` exact 19.3.0 (één React-kopie in de monorepo). ESLint-blok en patronen-scan voor `app/`; `test:run` draait drie suites (998 tests). | Native app (iOS/Android) |
| 9.1 | 2026-12-05 | **H2 afgelost — PostHog remote config botste met CSP (traject 6):** sinds posthog-js 1.457 (TO 8.10) vroeg de SDK bij elke paginalading `https://eu-assets.i.posthog.com/array/<token>/config` op; de CSP blokkeerde dat → console-fout op elke pagina. Opgelost zonder de CSP te verruimen: PostHog-config verhuisd naar `web/src/utils/posthogConfig.js` met `advanced_disable_flags: true` (geen remote config/flags) en `disable_external_dependency_loading: true` (geen extra scripts). `main.jsx` gebruikt `bouwPosthogConfig()`. Nieuwe test `posthogConfig.test.js` (PH-01 t/m PH-04). Netwerkgedrag van de SDK is niet unit-testbaar (posthog.init initialiseert niet in jsdom); verificatie na deploy in echte browser. Daarnaast: GitHub-workflow *Dagelijkse health check* stond uitgeschakeld en is weer geactiveerd. §17a bijgewerkt. | Console-fout op productie na TO 8.10 |
| 9.0 | 2026-12-05 | **Monorepo met gedeelde logica (traject 4):** repo omgezet naar npm workspaces. Webapp verhuisd naar `web/` (`@digipot/web`), tien platformonafhankelijke modules naar `shared/src/` (`@digipot/shared`): `berekenEindafrekening`, `berekenHelpers`, `berekenSaldi`, `berekenVereffening`, `constants`, `formatBedrag`, `requestTimeout`, `tijdUtils`, `valideer`, `vertaalFout`. 90 imports omgezet naar `@digipot/shared/<module>`. 15 testbestanden (304 tests) naar `shared/test/`, draaien in Node i.p.v. jsdom. ESLint verbiedt browser-globals in `shared/src/`. `web/vite.config.js`: `envDir: '..'`. e2e-setup/teardown laden `../../.env.local`. CI: Playwright in `web/`, deploy `web/dist`. `controleer-patronen.js` scant `web/src/` en `shared/src/`. Pre-push hook: `web/test-results/`. CI-runners `ubuntu-24.04` (uit 8.10) blijven gelden. Lockfile-versies ongewijzigd t.o.v. TO 8.10 (alle 328 pakketten identiek; alleen de twee workspace-links toegevoegd). Opgeruimd: getrackte `coverage/`, lege bestanden `eslint` en `digipot@0.0.0`, `.claude-schrijftest`, `.sessiecheck`, `_commit-fo.sh`; `coverage/` in `.gitignore`. §2, §3, §18, §19 bijgewerkt. Geen functionele wijziging. | Voorbereiding native app (Expo): één bron voor reken- en validatielogica |
| 8.10 | 2026-12-05 | **H1 afgelost — kwetsbare dependencies (traject 5):** `npm audit --audit-level=high` faalde sinds de G1-merge (4 critical, 13 high), waardoor CI op de stap *Vulnerability scan* stopte en tests, e2e en deploy werden overgeslagen. Opgelost: `npm audit fix` (binnen semver-ranges) plus gerichte upgrade van devDependencies `vite` 8.0.8 → 8.4.1, `vitest` 3.2.4 → 5.1.2, `@vitest/coverage-v8` 3.2.4 → 5.1.2. Runtime-pakketten in de bundel: `react-router(-dom)` 7.14.1 → 7.18.7, `dompurify` 3.4.1 → 3.5.1 (via posthog-js), `posthog-js` 1.372.1 → 1.457.11, `ws` 8.19.0 → 8.23.1; `protobufjs` niet meer in de dependency-boom. Resultaat: `npm audit` 0 kwetsbaarheden. **CI-runners vastgezet op `ubuntu-24.04`** (was `ubuntu-latest`): GitHub zette `ubuntu-latest` om naar 26.04, waarop Playwright 1.59.1 geen Chromium ondersteunt — e2e faalde daardoor vóór de eerste test. Geen codewijziging; alle bestaande PostHog-initopties zijn in de nieuwe versie nog geldig (geverifieerd in de type-definities). 878/878 unit tests, lint en build groen. SCHULD.md v1.10. | CI-gate *Vulnerability scan* rood; runtime-kwetsbaarheden in productiebundel |
| 8.9 | 2026-06-14 | **G1 afgelost — SECURITY DEFINER functies niet langer aanroepbaar via REST API:** Supabase Advisor meldde dat 6 SECURITY DEFINER functies aanroepbaar waren via `/rest/v1/rpc/` door `anon`/`authenticated`. PostgreSQL kent standaard `EXECUTE` toe aan `PUBLIC` bij `CREATE FUNCTION`. Twee migraties: `20260614000000` (REVOKE named roles) + `20260614000100` (REVOKE PUBLIC). Getroffen: `digipot_roep_lifecycle_aan`, `lifecycle_sluit_verlopen_potjes`, `lifecycle_verwijder_oude_potjes`, `rls_auto_enable`, `sluit_potje_bij_laatste_afmelding`, `log_verwijderde_transactie`. `is_mijn_deelnemer` bewust uitgesloten — vereist door RLS-policies. G2/G3 gedocumenteerd als geaccepteerd in SCHULD.md v1.9. §24 bijgewerkt. | Security-audit 2026-06-14 |
| 8.8 | 2026-05-14 | **Health check smoke test — DELETE vervangen door SELECT:** `health.yml` smoke test deed een DELETE op `potjes` na een INSERT. Na de Data API GRANT-migratie (20260530000000) heeft `anon`/`authenticated` geen DELETE-grant op `potjes` — terecht, by design. De workflow faalde daardoor met 42501. Oplossing: DELETE verwijderd uit de smoke test; SELECT terug in de plaats als lees-verificatie. Testpotjes krijgen naam `__healthcheck__`. Nieuwe migratie `20260514000000_healthcheck_cleanup.sql`: `internal` schema aangemaakt; SECURITY DEFINER functie `internal.verwijder_healthcheck_potjes()` ruimt testpotjes ouder dan 2 uur op; pg_cron job `digipot-healthcheck-cleanup` draait dagelijks om 03:30 UTC. §19, §24 en systeemoverzicht bijgewerkt. | Health check faalde na Data API GRANT-migratie (42501 op DELETE) |
| 8.7 | 2026-05-13 | **E4 + E5 + F1 afgelost:** (1) `20260530000000_data_api_grants.sql`: `REVOKE ALL` op `potjes`, `deelnemers`, `transacties`, `transacties_log`, `push_subscriptions` voor `anon` en `authenticated`; daarna exacte GRANTs per tabel op basis van RLS-policy-set (principle of least privilege: `potjes` SELECT/INSERT/UPDATE, `deelnemers` SELECT/INSERT/UPDATE, `transacties` SELECT/INSERT/DELETE, `transacties_log` geen directe toegang). Lost E5 op en maakt migratiepad toekomstbestendig voor de Supabase Data API GRANT-verplichting per 30 oktober 2026 (F1). (2) `20260530000100_drop_push_subscriptions.sql`: `DROP TABLE IF EXISTS public.push_subscriptions CASCADE` — verwijdert tabel én de vier RLS-policies automatisch. Lost E4 op. Geen codewijziging — geen referenties aanwezig. SCHULD.md v1.8. **Productie-actie vereist:** beide migraties uitvoeren via `apply_migration` op project `aqeuehfjgnpytfibncwy` vóór 30 oktober 2026. | Supabase Data API GRANT-verplichting (F1) + E4/E5 afgelost |
| 8.6 | 2026-04-27 | **SEC-A3 afgelost:** twee consoliderende migraties toegevoegd: `20260427000000_is_mijn_deelnemer_function.sql` (helper-functie ontbrak volledig in repo) en `20260427000100_rls_fase4_consolidatie.sql` (volledige Fase 4 RLS-policy-set, exact live state per 2026-04-27). Vier obsolete migraties gemarkeerd met OBSOLETE-header, originele SQL uitgecommentarieerd. `supabase/migrations/README.md` volledig herschreven met actief/obsolete-kolom, rebuild-instructie en veiligheidsnotitie. Geen DB-wijziging — live staat was al correct. SCHULD.md v1.7. | SEC-A3: disaster recovery en dev-branches hersteld |
| 8.5 | 2026-04-26 | **SEC-A1 + SEC-A2 (Critical) afgelost:** (1) `.gitignore` aangevuld met `.env`, `.env.local`, `.env.*.local`, `.env.development`, `.env.production` om accidentele commit van `SUPABASE_SERVICE_ROLE_KEY` te voorkomen. Beheerder roteert het secret handmatig in Supabase Dashboard (geen MCP). (2) RLS-policy `deelnemers_insert` aangepast: extra clausules `auth.uid() IS NOT NULL` en `user_id = auth.uid()` toegevoegd. Hierdoor kan een geauthenticeerde anon-gebruiker geen weesdeelnemer (`user_id=NULL`) of impersonation-deelnemer (`user_id=<vreemd>`) meer aanmaken. Migratie `20260426000100_sec_a2_deelnemers_insert_eigenaar_check.sql` live + in repo. Tests: `src/test/secA2.deelnemerInsertEigenaar.regressie.test.js` (6 unit-cases) en `e2e/pw14-sec-a2-impersonation.spec.js` (4 e2e-cases × 5 browsers = 20 testlooppaden). `usePotjeActies.handleDeelnemen` was al correct (zet `user_id` uit `auth.getUser()`); geen frontend-wijziging nodig. SCHULD.md v1.6 met nieuwe E-sectie. Aanvullende open items E3–E10 gerapporteerd. | Security-audit 2026-04-26 — Critical IDOR + secret-leakage |
| 7.5 | 2026-04-25 | **PostHog analytics geïntegreerd:** `posthog-js` toegevoegd aan `dependencies`. `src/utils/logMelding.js` aangemaakt als centrale util voor gebruiksevents. `main.jsx` uitgebreid met `posthog.init()` (EU-host, IP-masking, autocapture uit, alleen productie). `logFout.js` uitgebreid met `bepaalFoutCode()`: bekende gebruiksfouten sturen `fout_gebruiker_<code>` event; technische fouten sturen `fout_technisch` event naast Sentry. `PaginaNieuwPotje`, `PaginaStorten`, `PaginaProfiel` en `usePotjeActies` loggen succesevents. §2 dependency-tabel en omgevingsvariabelen bijgewerkt. | Meldingfrequentie meetbaar; foutpatronen inzichtelijk via PostHog |
