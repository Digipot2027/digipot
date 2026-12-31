# Technische schuld — Digipot

**Versie:** 1.35
**Datum:** 2026-12-31
**Status:** Actueel
**Beheerder:** Projectteam Digipot

Dit document is de enige bron van waarheid voor openstaande en afgeloste technische schuld.
Elke wijziging aan schuld-items wordt hier bijgehouden én in de TO-wijzigingslog vermeld.

---

## Legenda

| Status | Betekenis |
|---|---|
| 🔴 Open | Nog niet aangepakt |
| 🟡 Geaccepteerd | Bewust niet opgelost; risico gedocumenteerd |
| ✅ Afgelost | Opgelost; datum en TO-versie vermeld |

| Ernst | Betekenis |
|---|---|
| **Kritiek** | Directe veiligheids- of correctheidsrisico |
| **Hoog** | Significante impact op kwaliteit of betrouwbaarheid |
| **Medium** | Merkbare verslechtering van onderhoudbaarheid of UX |
| **Laag** | Stijl, naamgeving, documentatie, kleine inconsistenties |

---

## A — Harde schuld (code en architectuur)

### A1 — `ModalDeelnemen`: annuleer-knop ontbreekt bij eerste deelname

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (TO v4.7, 2026-04-20) |
| **Omschrijving** | De annuleer-knop was voorwaardelijk (`{onAnnuleer && …}`). Klasse-logica vereenvoudigd en expliciet gedocumenteerd. Ontbreken van de knop bij eerste deelname is bewust UX-gedrag — de modal is dan verplicht. Dit is nu gedocumenteerd in de JSDoc van de component. |
| **Restrisico** | Geen. Gedrag is correct en gedocumenteerd. |

---

### A2 — Geen `error.insertCheck` op `deelnemers` INSERT

| | |
|---|---|
| **Ernst** | Hoog |
| **Status** | ✅ Afgelost (TO v2.6 / audit 2026-04-04, SEC-H1) |
| **Omschrijving** | `handleDeelnemen` controleerde niet of de INSERT een fout teruggaf. Een mislukte INSERT (bv. naambotsing of RLS-fout) werd stil genegeerd. |
| **Oplossing** | `if (error) throw error` toegevoegd na de INSERT in `usePotjeActies.handleDeelnemen`. Fout wordt nu als exception doorgegeven aan de aanroeper (ModalDeelnemen catch-blok). |

---

### A3 — Tikkie-link opende in zelfde tab (noopener ontbrak)

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO v2.6 / audit 2026-04-04, SEC-S4) |
| **Omschrijving** | De Tikkie-deelknop miste `rel="noopener noreferrer"` bij `target="_blank"`. Risico: opener-toegang vanuit externe pagina. |
| **Oplossing** | `rel="noopener noreferrer"` toegevoegd aan `DeelKnop.jsx`. |

---

### A4 — `.single()` in `handleAfmelden` gooide bij geen resultaat

| | |
|---|---|
| **Ernst** | Kritiek |
| **Status** | ✅ Afgelost (TO v1.x / audit 2026-04-12, kritiek-2) |
| **Omschrijving** | `.single()` gooit bij 0 of 2+ rijen een exception. Als de deelnemer al verwijderd was, crashte afmelden met een onbegrijpelijke fout. |
| **Oplossing** | Vervangen door `.maybeSingle()` + null-guard in `usePotjeActies.handleAfmelden`. |

---

### A5 — Null-guard ontbrak in `handleSluiten`

| | |
|---|---|
| **Ernst** | Kritiek |
| **Status** | ✅ Afgelost (TO v1.x / audit 2026-04-12, kritiek-3) |
| **Omschrijving** | `handleSluiten` ging ervan uit dat `deelnemer` altijd aanwezig was. Bij een edge-case (gebruiker zonder deelnemer-record) gooide de functie een silent JS-crash. |
| **Oplossing** | `if (!deelnemer?.id) throw new Error('DEELNEMER_ONTBREEKT')` toegevoegd. |

---

### A6 — Deelnemer-ID werd door Supabase gegenereerd (IDOR-risico)

| | |
|---|---|
| **Ernst** | Hoog |
| **Status** | ✅ Afgelost (TO v1.x / audit 2026-04-12) |
| **Omschrijving** | Het deelnemer-UUID werd server-side gegenereerd. De client kon het ID niet kennen vóór de INSERT, wat race-conditions en moeilijk te debuggen RLS-fouten gaf. |
| **Oplossing** | `crypto.randomUUID()` client-side aanroepen en meesturen bij INSERT. |

---

### A7 — `berekenSaldi.js` bevatte alle bereken-logica in één module

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO v3.6, 2026-04-17) |
| **Omschrijving** | Één groot bestand maakte unit-tests onoverzichtelijk en vertraagde future-proofing (bv. venster-regel). |
| **Oplossing** | Gesplitst in vier modules: `berekenSaldi`, `berekenEindafrekening`, `berekenVereffening`, `berekenHelpers`. Interne module (`berekenHelpers`) niet importeerbaar buiten `src/utils/`. |

---

### A8 — Geen query-timeouts op Supabase-calls

| | |
|---|---|
| **Ernst** | Hoog |
| **Status** | ✅ Afgelost (TO v4.8, 2026-04-20) |
| **Omschrijving** | Bij netwerkproblemen hing de UI onbepaald in laadstaat. Geen feedback voor de gebruiker, geen Sentry-melding. |
| **Oplossing** | `src/utils/requestTimeout.js` toegevoegd met `metTimeout(queryPromise, ms)`. Alle Supabase-calls gewrapped. Timeout na 10s → Nederlandse melding via `vertaalFout.js`. |

---

### A9 — `berekenSaldi` saldocheck in `handleUndo` zonder afronding

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO v3.x / audit 2026-04-16, SEC-3) |
| **Omschrijving** | Supabase NUMERIC-kolom kan floating-point residuen teruggeven. De vergelijking gaf false-negatieven bij bedragen als 9.999999999998 vs 10.00. |
| **Oplossing** | Beide zijden gewrapped in `rond()` vóór vergelijking. |

---

### A10 — `potjes`-realtime abonnement ving DELETE stil op als `undefined`

| | |
|---|---|
| **Ernst** | Hoog |
| **Status** | ✅ Afgelost (TO v1.x / audit 2026-04-12, Issue 8) |
| **Omschrijving** | `event: '*'` stuurde `payload.new === undefined` bij DELETE-events. `setPotje(undefined)` brak de UI stilletjes. |
| **Oplossing** | Gesplitst in twee abonnementen: UPDATE (zet `potje`) en DELETE (zet foutmelding + `null`). |

---

### A11 — Realtime INSERT op transacties kon duplicaten tonen

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO v1.x / 2026-04-13) |
| **Omschrijving** | Bij navigate + Realtime-event tegelijk werd dezelfde transactie tweemaal toegevoegd aan de state. |
| **Oplossing** | Deduplicatie op `id` in de Realtime INSERT-handler in `usePotje`. |

---

### A12 — Inline `heeftGestort`-check op meerdere plekken

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (TO v3.x / audit 2026-04-16, TECH-3) |
| **Omschrijving** | De check stond zowel in `PaginaOverzicht` als in `usePotjeActies`. Bij een drempelwijziging moesten beide worden aangepast. |
| **Oplossing** | Extractie naar `heeftGestort()` in `berekenSaldi.js`. |

---

### A13 — Geen Content Security Policy

| | |
|---|---|
| **Ernst** | Hoog |
| **Status** | ✅ Afgelost (TO v4.7, 2026-04-20) |
| **Omschrijving** | Zonder CSP kon XSS-code naar willekeurige externe origins communiceren en externe scripts laden. |
| **Oplossing** | `public/_headers` aangemaakt met strenge CSP. Aanvullend: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`. |

---

### A14 — Stale README (Vite-boilerplate)

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (TO v5.0, 2026-04-21) |
| **Omschrijving** | README bevatte standaard Vite-boilerplate zonder enige Digipot-specifieke informatie. |
| **Oplossing** | Volledig herschreven met projectbeschrijving, stack, lokaal draaien, testcommando's en documentatieverwijzingen. |

---

### A15 — Inline CSS door hele codebase

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO v3.6–6.0, 2026-04-17/21) |
| **Omschrijving** | Inline stijlen maakten theming en hergebruik onmogelijk. |
| **Oplossing** | CSS-migratie in 10 fasen + C1-vervolgstap. Uitzondering: runtime-dynamische waarden (bv. `--toast-duur`, `opacity`) blijven als inline style — correct en gedocumenteerd. |

---

### A16 — localStorage-aanroepen verspreid door codebase

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO v3.4, 2026-04-16) |
| **Omschrijving** | Directe localStorage-aanroepen in meerdere componenten en hooks. |
| **Oplossing** | `src/utils/storage.js` als abstractielaag geïntroduceerd. Patrooncheck in `controleer-patronen.js`. |

---

### A17 — Geen double-submit guard op formulieren

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO v4.7, 2026-04-20) |
| **Omschrijving** | Snel tweemaal klikken kon duplicate key violations veroorzaken op DB-niveau. |
| **Oplossing** | `bezigRef = useRef(false)` toegevoegd in `ModalDeelnemen` én `ModalTransactie`. |

---

### A18 — 42501 (RLS-fout) uitgesloten van Sentry

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO v4.8, 2026-04-20) |
| **Omschrijving** | 42501-fouten werden als gebruikersfout geclassificeerd en niet naar Sentry gestuurd. Na bootstrapDeviceId-fix zijn nieuwe 42501s bugs. |
| **Oplossing** | `'42501'`-string verwijderd uit `isGebruikersFout`. `vertaalFout.js` behoudt 42501-matcher voor gebruikerstekst. |

---

### A19 — Plaintext credentials in migratiebestand

| | |
|---|---|
| **Ernst** | Kritiek |
| **Status** | ✅ Afgelost (TO v4.7, 2026-04-20, SEC-CRIT; aangevuld 2026-12-09) |
| **Omschrijving** | Een migratiebestand bevatte plaintext credentials (`supabase-migratie-stap23-cron-secret.sql`, commit `edb2a62`: legacy `service_role`-JWT en CRON_SECRET). Gecensureerd; CRON_SECRET vervangen. De JWT blijft in de publieke git-geschiedenis staan. |
| **Verificatie (2026-12-09)** | Legacy JWT secret staat in het Supabase-dashboard op *Revoked*; legacy anon/service_role-sleutels zijn uitgeschakeld; de CRON_SECRET in de Vault wijkt af van de gelekte waarde. Beide gelekte waarden zijn waardeloos. Geschiedenis herschrijven is niet nodig. |

---

### A20 — Migratiebestanden niet gestructureerd

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (TO v4.7, 2026-04-20, N2) |
| **Omschrijving** | Migratiebestanden stonden los in de root. |
| **Oplossing** | Gestructureerd in `supabase/migrations/`. Nieuwe DDL via `apply_migration`. |

---

## B — Strategische schuld (architectuur en toekomstbestendigheid)

### B1 — Geen TypeScript

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | 🟡 Geaccepteerd |
| **Omschrijving** | Het project gebruikt geen TypeScript. Vergroot de kans op type-gerelateerde bugs bij props en Supabase-responses. |
| **Overweging** | Migratiekosten wegen niet op tegen baten voor een privéproject met kleine teamomvang. |
| **Voorwaarde voor heroverwegen** | Bij uitbreiding van het team of introductie van de venster-regel. |
| **Acceptatiedatum** | 2026-04-21 |

---

### B2 — Geen audit trail voor deleties

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO v5.8, 2026-04-21) |
| **Omschrijving** | Tabel `transacties_log` aangemaakt met trigger `trg_log_verwijderde_transactie` (SECURITY DEFINER). Elke DELETE op `transacties` vastgelegd. Tabel append-only voor anon-rol. |
| **Migratie** | `supabase/migrations/20260421000000_transacties_audit_log.sql` |

---

### B3 — PII in Sentry via `error.message`

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | 🟡 Geaccepteerd |
| **Omschrijving** | `logFout.js` stuurt `error.message` naar Sentry zonder sanitisatie. In de huidige codebase bevatten messages alleen code-gegenereerde strings. |
| **Mitigatie** | JSDoc-commentaar in `logFout.js` beschrijft het bewust geaccepteerde risico (TO v5.2). |
| **Voorwaarde voor heroverwegen** | Bij introductie van velden met gevoeliger PII. |
| **Acceptatiedatum** | 2026-04-21 |

---

### B4 — Geen frontend rate limiting op device-niveau

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (TO v6.0, 2026-04-21) |
| **Omschrijving** | Migratie `20260421000100_transacties_rate_limit.sql` breidt `transacties_insert` RLS uit met COUNT-subquery: max 10 transacties per device_id per minuut. |
| **Noot (2026-04-26)** | Na Fase 4 is de rate-limit-clausule herschreven naar `auth.uid()`. De migratiebestand-naam is misleidend; consolidatie staat als E3 op de agenda. |

---

### B5 — Geen herstelstrategie bij Supabase-downtime

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO v5.9, 2026-04-21) |
| **Omschrijving** | `src/utils/formulierBuffer.js` toegevoegd. `PaginaStorten` en `ModalTransactie` bewaren ingevoerd bedrag bij timeout/netwerkfout. Herstelbanner bij terugkeer. |

---

### B6 — Multicurrency code-rommel

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (TO v5.1, 2026-04-21) |
| **Omschrijving** | `VALUTA_OPTIES` en MULTICURRENCY-blokken verwijderd na definitief besluit. `STANDAARD_VALUTA` blijft actief. |

---

### B7 — Testbestanden gekoppeld aan audit-labels

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (TO v5.0, 2026-04-21) |
| **Omschrijving** | Zeven testbestanden hernoemd van audit-labels naar feature/module-namen. Zie TO v5.0. |

---

## C — Items uit audit 2026-04-21

### C1 — Resterende inline stijlen na CSS-migratie

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (TO v6.0, 2026-04-21) |
| **Omschrijving** | Nieuwe CSS-klassen toegevoegd aan `index.css`. `PaginaOverzicht` en `ModalDeelnemen` volledig inline-stijl-vrij. Uitzondering: runtime-dynamische `opacity` op sluiten-knop blijft als inline style — gedocumenteerde uitzondering. |

---

### C2 — UX: disabled afmeld-knop zonder directe toelichting

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (TO v6.2, 2026-04-21) |
| **Omschrijving** | `title` toegevoegd aan de disabled afmeld-knop in `PaginaOverzicht`. Toont tooltip bij hover en wordt door screenreaders voorgelezen. |

---

### C3 — Branching-strategie niet gedocumenteerd

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (TO v6.2, 2026-04-21) |
| **Omschrijving** | Sectie Ontwikkelworkflow toegevoegd aan `README.md` met uitleg over `acceptatie` als integratiebranch, `main` als productiebranch, en stappenplan voor feature branches. |

---

## D — Items uit audit 2026-04-26 (eerste tranche)

### D21 — `device_id` tijdelijk gevuld met willekeurig UUID na Fase 4

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (2026-04-26) |
| **Omschrijving** | `usePotjeActies.handleDeelnemen` vulde `device_id` bij INSERT met `crypto.randomUUID()` als tijdelijke workaround omdat de kolom `NOT NULL` was. Dit UUID was nooit gekoppeld aan het echte apparaat. |
| **Oplossing** | Migratie `20260426000000_device_id_nullable.sql`: `ALTER TABLE deelnemers ALTER COLUMN device_id DROP NOT NULL`. INSERT in `usePotjeActies.js` bevat geen `device_id` meer. `is_mijn_deelnemer()` gebruikt uitsluitend `auth.uid()` — device_id was al functioneel ongebruikt. |

---

## E — Items uit security-audit 2026-04-26 (tweede tranche)

### E1 — `service_role` secret in `.env.local` zonder `.gitignore`-bescherming

| | |
|---|---|
| **Ernst** | **Kritiek** |
| **Status** | ✅ Afgelost (2026-04-26, SEC-A1) |
| **Omschrijving** | `.env.local` bevatte `SUPABASE_SERVICE_ROLE_KEY=sb_secret_...`. De `service_role`-sleutel omzeilt alle RLS-policies. `.gitignore` (92 bytes) bevatte geen `.env*`-pattern, dus één onbedachte `git add .` zou het secret naar publieke geschiedenis op `https://github.com/Digipot2027/digipot` pushen. |
| **Misbruikscenario** | Aanvaller kloont repo, leest secret uit history, en heeft volledige read/write op alle tabellen, kan `auth.users` uitlezen en de hele database droppen. |
| **Oplossing** | `.gitignore` aangevuld met `.env`, `.env.local`, `.env.*.local`, `.env.development`, `.env.production`. Beheerder roteert het secret in Supabase Dashboard (handmatig — geen MCP-actie mogelijk). |
| **Beheerderstaak (handmatig)** | 1) `git ls-files .env.local` en `git log --all -- .env.local` — leeg = veilig. 2) Secret roteren in Supabase Dashboard → Project Settings → API → Reset service_role key. 3) Nieuwe waarde in `.env.local` plaatsen. |
| **Migratie** | n.v.t. — alleen `.gitignore`. |

---

### E2 — IDOR: `deelnemers_insert` zonder eigenaar-check (impersonation + weesdeelnemer)

| | |
|---|---|
| **Ernst** | **Kritiek** |
| **Status** | ✅ Afgelost (2026-04-26, SEC-A2) |
| **Omschrijving** | De live `deelnemers_insert` policy controleerde alleen dat het potje open is. Een geauthenticeerde anon-gebruiker kon een deelnemer invoegen met `user_id = NULL` (kapt eigenaarschap af) of `user_id = <UUID van een andere gebruiker>` (impersonation). In combinatie met `transacties_insert` (die alleen `is_mijn_deelnemer` op de deelnemer-rij vereist) kon een aanvaller namens een gespoofde identiteit transacties plaatsen op willekeurige open potjes. |
| **Misbruikscenario** | Vrienden A, B, C delen een potje voor een diner. URL lekt via een gedeelde groepschat. Aanvaller D wordt anoniem ingelogd (`auth.uid()` = X), POST `deelnemers` met `naam: "Diana"`, `potje_id`, `user_id: X`. Slaagt. Plaatst betalingen die het potsaldo opmaken. |
| **Oplossing** | Policy aangevuld met `auth.uid() IS NOT NULL AND deelnemers.user_id = auth.uid()`. Frontend (`usePotjeActies.handleDeelnemen`) zet `user_id` al uit `supabase.auth.getUser()` — geen frontend-wijziging nodig. |
| **Migratie** | `supabase/migrations/20260426000100_sec_a2_deelnemers_insert_eigenaar_check.sql` (live toegepast). |
| **Tests** | `src/test/secA2.deelnemerInsertEigenaar.regressie.test.js` (6 cases) + `e2e/pw14-sec-a2-impersonation.spec.js` (4 cases, 5 browsers = 20 e2e-cases). |

---

### E3 — Migratiebestanden uit sync met live DB-policies

| | |
|---|---|
| **Ernst** | Hoog |
| **Status** | ✅ Afgelost (2026-04-27, SEC-A3) |
| **Omschrijving** | De drie laatste RLS-migraties in `/supabase/migrations` gebruikten nog de `x-device-id`-header. De live DB-policies gebruiken sinds Fase 4 `is_mijn_deelnemer()` met `auth.uid()`. Bij DB-rebuild zouden de oude policies worden toegepast — alle UPDATE/INSERT-operaties zouden falen met 42501. |
| **Oplossing** | Twee consoliderende migraties toegevoegd: `20260427000000_is_mijn_deelnemer_function.sql` (helper-functie, ontbrak volledig in repo) en `20260427000100_rls_fase4_consolidatie.sql` (volledige policy-set, exact live state). Vier obsolete migraties gemarkeerd met OBSOLETE-header, originele SQL uitgecommentarieerd. `supabase/migrations/README.md` herschreven met actief/obsolete-overzicht en rebuild-instructie. Geen DB-wijziging — live staat was al correct. |

---

### E4 — `push_subscriptions` tabel zonder feature-implementatie

| | |
|---|---|
| **Ernst** | Hoog |
| **Status** | ✅ Afgelost (2026-05-13, TO v8.7) |
| **Omschrijving** | DB-tabel `push_subscriptions` bestond met vier RLS-policies maar de codebase bevatte geen enkele referentie. Aanvalsoppervlak zonder business-doel; feature stond niet op de roadmap. |
| **Oplossing** | `DROP TABLE IF EXISTS public.push_subscriptions CASCADE` in migratie `20260530000100_drop_push_subscriptions.sql`. CASCADE verwijdert de vier RLS-policies automatisch. Geen codewijziging nodig — geen referenties aanwezig. |
| **Migratie** | `supabase/migrations/20260530000100_drop_push_subscriptions.sql` |

---

### E5 — Onnodig brede privileges op alle tabellen

| | |
|---|---|
| **Ernst** | Hoog |
| **Status** | ✅ Afgelost (2026-05-13, TO v8.7) |
| **Omschrijving** | `anon` en `authenticated` hadden `TRUNCATE`, `REFERENCES`, `TRIGGER` en andere onnodige privileges op alle tabellen. RLS blokkeert vandaag misbruik, maar defense-in-depth ontbrak. |
| **Oplossing** | Migratie `20260530000000_data_api_grants.sql`: `REVOKE ALL` op alle tabellen voor `anon` en `authenticated`, gevolgd door exacte `GRANT`s per tabel op basis van de RLS-policy-set. Principle of least privilege: `potjes` SELECT/INSERT/UPDATE, `deelnemers` SELECT/INSERT/UPDATE, `transacties` SELECT/INSERT/DELETE, `transacties_log` geen directe toegang. |
| **Migratie** | `supabase/migrations/20260530000000_data_api_grants.sql` |

---

### E6 — Geen rate-limit op `potjes_insert`

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | 🔴 Open (SEC-A6) |
| **Omschrijving** | Iedereen kan ongelimiteerd potjes aanmaken. Spam/DoS-risico — 100k potjes in een minuut belast lifecycle-cron en raakt free-tier rij-limieten. |
| **Oplossing** | Rate-limit toevoegen aan `potjes_insert` policy: max 10 potjes per `auth.uid()` per uur. |

---

### E7 — Open SELECT op `potjes/deelnemers/transacties` (privacy-by-design)

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | 🟡 Geaccepteerd (privacy-by-design) |
| **Omschrijving** | `SELECT TO anon USING (true)` op alle drie tabellen. Iedereen met UUID ziet alle data. Bewuste keuze voor het sharemodel (link → potje openen). |
| **Mitigatie** | Documenteer in FO §[Privacy] en TO §[Securitymaatregelen]. Vandaag al gemitigeerd door random UUIDv4 (122 bits entropie) en CSP-headers die referer-leak beperken. |
| **Voorwaarde voor heroverwegen** | Bij introductie van gevoelige velden (bedragen >€5000, IBAN, SEPA) of bij wettelijk vereiste vertrouwelijkheid. |

---

### E8 — `document.title` accepteert Unicode bidi-control characters

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (traject 13, 2026-12-09: CHECK `*_naam_opgeschoond` + `bevatOngeldigeTekens()`) |
| **Omschrijving** | Potje- en deelnemernamen kunnen `\u202E` (RTL override), `\u200B` (ZWSP) en andere bidi-control characters bevatten. Geen XSS, wel social engineering via misleidende tabtitels. |
| **Oplossing** | Strip `[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]` in `valideerPotjeNaam`/`valideerDeelnemerNaam`. Aanvullend DB-CHECK-constraint via `regexp_replace`. |

---

### E9 — Geen rate-limit op `deelnemers_update`

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (traject 12, 2026-12-06): directe UPDATE op `deelnemers` is ingetrokken; afmelden via RPC `meld_af` kan maar één keer per deelnemer |
| **Omschrijving** | Onbeperkt afmelden → realtime-broadcast spam naar abonnees op het kanaal. |
| **Oplossing** | Rate-limit op `deelnemers_update`: max 30 updates per minuut per `auth.uid()`. |

---

### E10 — `Referrer-Policy: strict-origin-when-cross-origin` lekt origin

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | 🔴 Open (SEC-A13) |
| **Omschrijving** | Bij Tikkie-fallback wordt `Referer: https://digipot.app` meegestuurd. Niet ernstig (origin is publiek), wel netter als `no-referrer`. |
| **Oplossing** | `_headers` aanpassen: `Referrer-Policy: no-referrer`. |

---

## F — Supabase Data API GRANT-verplichting (2026-05-30)

### F1 — Geen expliciete GRANTs in migratiepad

| | |
|---|---|
| **Ernst** | Hoog |
| **Status** | ✅ Afgelost (2026-05-13, TO v8.7) |
| **Omschrijving** | Supabase vereist vanaf 30 mei 2026 expliciete GRANTs op public-tabellen voor nieuwe projecten; vanaf 30 oktober 2026 voor alle bestaande projecten. Het Digipot-migratiepad bevatte geen `GRANT`-statements. Bij een fresh rebuild na die datum zouden alle Data API-calls falen met fout 42501. |
| **Oplossing** | Migratie `20260530000000_data_api_grants.sql` toegevoegd. Combineert de GRANTs met E5-opschoning (REVOKE ALL + exacte GRANT per tabel/rol). Migratie is idempotent en veilig opnieuw uitvoerbaar. |
| **Migratie** | `supabase/migrations/20260530000000_data_api_grants.sql` |
| **Productie-actie** | `apply_migration` uitvoeren vóór 30 oktober 2026 op het productieproject (`aqeuehfjgnpytfibncwy`). |

---

## G — Items uit security-audit 2026-06-14

### G1 — SECURITY DEFINER functies aanroepbaar via REST API

| | |
|---|---|
| **Ernst** | **Hoog** |
| **Status** | ✅ Afgelost (2026-06-14, TO v8.9) |
| **Omschrijving** | Zes SECURITY DEFINER functies in het `public` schema waren aanroepbaar via `/rest/v1/rpc/` door `anon` en/of `authenticated` rollen. PostgreSQL kent standaard EXECUTE toe aan PUBLIC bij `CREATE FUNCTION`. Hierdoor kon elke bezoeker van de app lifecycle-functies aanroepen die potjes sluiten of verwijderen, en trigger-functies direct uitvoeren buiten hun bedoeld trigger-context. |
| **Getroffen functies** | `digipot_roep_lifecycle_aan`, `lifecycle_sluit_verlopen_potjes`, `lifecycle_verwijder_oude_potjes`, `rls_auto_enable`, `sluit_potje_bij_laatste_afmelding`, `log_verwijderde_transactie` |
| **Misbruikscenario** | Aanvaller roept `POST /rest/v1/rpc/digipot_roep_lifecycle_aan` aan met `{"functie_naam": "lifecycle-verwijderen"}` — verwijdert potjes van andere gebruikers. Aanvaller roept `lifecycle_sluit_verlopen_potjes()` aan buiten de geplande pg_cron-context — sluit actieve potjes. |
| **Oplossing** | `REVOKE EXECUTE FROM PUBLIC` op alle zes functies. `is_mijn_deelnemer()` bewust uitgesloten — wordt door RLS-policies aangeroepen en vereist `anon`/`authenticated` execute-rechten. |
| **Migraties** | `20260614000000_revoke_execute_security_definer_functies.sql` + `20260614000100_revoke_public_execute_security_definer_functies.sql` |

---

### G2 — `transacties_log` heeft RLS ingeschakeld maar geen policies

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | 🟡 Geaccepteerd |
| **Omschrijving** | Supabase Advisor meldt INFO dat `transacties_log` RLS heeft ingeschakeld zonder policies. Dit is bewust: de tabel is append-only via de SECURITY DEFINER trigger `trg_log_verwijderde_transactie`. `anon`/`authenticated` hebben geen directe toegangsrechten op deze tabel (geen GRANT). Lezen uitsluitend via `service_role`. |
| **Risico** | Geen. Het ontbreken van policies in combinatie met ontbrekende GRANTs betekent dat niemand buiten `postgres`/`service_role` deze tabel kan benaderen. |
| **Acceptatiedatum** | 2026-06-14 |

---

### G3 — `is_mijn_deelnemer` aanroepbaar via REST API

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | 🟡 Geaccepteerd |
| **Omschrijving** | Supabase Advisor meldt WARN dat `is_mijn_deelnemer()` aanroepbaar is door `anon`/`authenticated` via `/rest/v1/rpc/`. Dit is vereist: RLS-policies evalueren deze functie namens de aanroepende rol. REVOKE zou alle eigenaarschapschecks breken. |
| **Mitigatie** | De functie geeft uitsluitend een boolean terug op basis van `auth.uid()` vergelijking. Geen side-effects, geen data-lekkage, geen schrijfoperaties. Direct aanroepen is zinloos voor een aanvaller — het retourneert alleen true/false voor de eigen sessie. |
| **Acceptatiedatum** | 2026-06-14 |

---

## H — Dependency-audit 2026-12-05

### H1 — Kwetsbare dependencies; CI-gate stond rood

| | |
|---|---|
| **Ernst** | **Hoog** |
| **Status** | ✅ Afgelost (2026-12-05, TO v8.10) |
| **Omschrijving** | `npm audit --audit-level=high` meldde 4 critical en 13 high. Vijf high-meldingen zaten in de productiebundel (`react-router-dom`, `dompurify`, `protobufjs`, `zod`, `ws`); de criticals alleen in testtooling (`vitest`, `tinypool`, `cross-spawn`). Doordat de CI-stap *Vulnerability scan* faalde, werden unit tests, e2e en de CI-deploy op `main` overgeslagen. |
| **Bijkomende bevinding** | De Git-koppeling van Cloudflare Pages bouwde en publiceerde `main` zelfstandig, ook terwijl CI rood was. Daarmee werden alle CI-gates omzeild. Actie eigenaar: automatische deployments in Cloudflare Pages uitschakelen, zodat alleen de CI-deploy (na groene tests en e2e) publiceert. |
| **Oplossing** | `npm audit fix` + devDependency-upgrades `vite` ^8.4.1, `vitest` ^5.1.2, `@vitest/coverage-v8` ^5.1.2. Resultaat: 0 kwetsbaarheden. |

### H2 — PostHog remote config geblokkeerd door CSP

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (2026-12-05, TO v9.1) |
| **Omschrijving** | Na de upgrade naar posthog-js 1.457 (H1) vroeg de SDK op elke pagina een remote config op bij `eu-assets.i.posthog.com`; de CSP blokkeerde dat, met een console-fout als gevolg. |
| **Oplossing** | `advanced_disable_flags` en `disable_external_dependency_loading` aan in `web/src/utils/posthogConfig.js`. CSP ongewijzigd. |

### H3 — Instabiele e2e-tests tegen live Supabase

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | 🔴 Open |
| **Omschrijving** | In elke CI-run slagen 1 à 3 e2e-tests pas bij de herhaalpoging (o.a. PW-3, PW-4a/4e, PW-5b/5e, PW-13c/13e). Steeds een time-out (8 s) op een actie tegen de live Supabase. Eén keer faalde PW-13e ook bij de herhaling, waardoor een PR-run rood werd zonder echte fout. |
| **Risico** | Rode CI zonder oorzaak → verleiding om echte fouten te negeren of te bypassen. |
| **Richting** | Oorzaak bepalen (latency, de rate-limit-trigger op `transacties`, of te krappe time-outs) vóór time-outs ophogen. |
| **Oorzaak (2026-12-05)** | Supabase Auth-logs tonen tijdens e2e-runs herhaaldelijk `failed to connect to host=localhost user=supabase_auth_admin` en `context canceled` (Auth kan tijdelijk geen databaseverbinding krijgen), ook vóór de RLS-wijziging van traject 11. Oorzaak: CI draait al met 1 worker, maar elke test opende eerst `/` zonder sessie; de app maakte dan via `signInAnonymously` een nieuwe anonieme gebruiker aan (~80 per run). Die golf aanmeldingen bracht Supabase Auth in de problemen. |
| **Oplossing (H3-fix, 2026-12-05)** | Eerste poging (gedeelde sessie als `storageState` voor elke context) maakte het slechter: tests die juist géén sessie verwachten faalden, en alle contexten deelden één refresh token. Teruggedraaid. Nu: fixture `web/e2e/fixtures.js` blokkeert in elke testcontext `POST /auth/v1/signup` (anonieme aanmelding); tests met sessie gebruiken zoals voorheen `setAuthInBrowser()`. Status na meting in CI: zie PR #97. |

### H4 — Dagelijkse health check stond uit

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (2026-12-05); herhaling voorkomen met `beveiliging.yml` → job `levend-houden` (TO 9.5) |
| **Omschrijving** | De workflow `health.yml` was uitgeschakeld (GitHub schakelt geplande workflows uit bij inactiviteit). Uitval van app of Supabase werd daardoor niet gesignaleerd. Weer geactiveerd; handmatig gestart ter controle. |

### H5 — High-meldingen parse5 en plist; CI-gate stond rood

| | |
|---|---|
| **Ernst** | Hoog (melding); feitelijk risico laag: alleen test- en buildtooling |
| **Status** | ✅ Afgelost (2026-12-23, TO 9.42) |
| **Omschrijving** | `npm audit --audit-level=high` meldde 14 high uit twee bronnen: `parse5` via `jsdom` (GHSA-wp8c-jm64-5g84) en `plist` via `simple-plist`, `xcode` en de Expo-tooling (GHSA-rwwr-mcmf-whxp). Daardoor faalden de dagelijkse controle en de verplichte check *Unit tests* op elke PR. |
| **Oplossing** | `jsdom` ^31.3.0 en een `overrides`-regel die `plist` onder `simple-plist` op ^5.2.2 zet, bewaakt door `app/test/plistOverride.test.js`. |
| **Opruimen** | De override kan weg zodra `simple-plist` of `xcode` zelf `plist` >= 5.0.1 vraagt. Controleren bij elke Expo SDK-update. |

### H6 — High-meldingen node-forge

| | |
|---|---|
| **Ernst** | Hoog (melding); feitelijk risico laag: alleen buildtooling |
| **Status** | ✅ Afgelost (2026-12-30, TO 9.43) |
| **Omschrijving** | `npm audit --audit-level=high` meldde `node-forge` <= 1.4.6 (o.a. GHSA-4f24-j528-49r3), via `@expo/cli` en `@expo/code-signing-certificates`. De dagelijkse controle faalde; de verplichte check *Unit tests* bevat dezelfde controle. |
| **Oplossing** | `node-forge` 1.6.0 in de lockfile, bewaakt door `app/test/nodeForgeCertificaten.test.js`. Geen `overrides` nodig. |

### H7 — High-meldingen ws en js-yaml

| | |
|---|---|
| **Ernst** | Hoog (melding); feitelijk risico laag: alleen ontwikkel- en buildtooling |
| **Status** | ✅ Afgelost (2026-12-31, TO 9.44) |
| **Omschrijving** | `npm audit --audit-level=high` meldde `ws` <= 7.5.15 en 8.0.0–8.23.3 (o.a. GHSA-rx28-c24h-x234), via Metro, React Native-devtools en `@expo/cli`, en `js-yaml` 4.0.0–4.3.2 (GHSA-2xrw-5p2q-h55j), via ESLint en `@expo/cli`. De dagelijkse controle faalde; de verplichte check *Unit tests* bevat dezelfde controle. |
| **Oplossing** | `ws` 7.5.16 en 8.23.4 en `js-yaml` 4.3.3 in de lockfile, bewaakt door `app/test/wsEnJsYaml.test.js`. Geen `overrides` nodig. |

## I — Native app, traject 7 (2026-12-05)

### I1 — App-schermen en usePotje (app) niet geautomatiseerd getest

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | 🟡 Deels afgelost (traject 15, TO 9.29) |
| **Omschrijving** | De platformlaag en de schrijfacties van de app zijn met unit tests gedekt; de schermen en sheets (Aanmaken, Deelnemer, Storten, Overzicht, Eindafrekening, Betaling, Afmelden, Sluiten) en de hook `usePotje` (app) niet. De logica daarin komt uit `shared/` en is daar wel gedekt, maar navigatie, realtime-updates en toegankelijkheidslabels worden alleen handmatig getest via Expo Go. |
| **Richting** | E2e met Maestro (simulator/toestel), bij voorkeur in CI na de eerste development build. Alternatief voor componenten: jest-expo + @testing-library/react-native. |
| **Stand (traject 15)** | Maestro op een iOS-simulator in CI (`app-e2e.yml`) dekt Aanmaken, Deelnemer (ook via deellink), Storten, Overzicht met live-updates en de overgang naar Eindafrekening bij sluiten door een ander (regressie DIGIPOT-APP-1). Nog open: Betaling, Afmelden en Sluiten vanuit de app, inhoud Eindafrekening, Instellingen/Profiel/Open/Gesloten potjes, universal links (na I2), Android. De job is nog geen verplichte check; maak hem verplicht na ca. twee weken zonder valse meldingen. |

### I2 — Deellink en "Openen in de webversie" wijzen naar digipotapp.nl, dat nog niet live is

| | |
|---|---|
| **Ernst** | **Hoog** (blokkerend vóór de app buiten de eigen test komt) |
| **Status** | 🔴 Open |
| **Omschrijving** | De app bouwt elke deellink op `https://digipotapp.nl` (besluit traject 7). Op 2026-12-05 had het domein nog geen DNS. Een gedeelde link werkt dus pas als het domein aan het Cloudflare Pages-project "digipot" gekoppeld is. Stand 2026-12-11: domein is geregistreerd, maar de zone digipotapp.nl staat nog niet in het Cloudflare-account en het Pages-project heeft alleen `digipot.pages.dev`. Ook `/privacy` en `/support` (vereist door de stores en gelinkt vanuit Instellingen) zijn daardoor op digipotapp.nl nog niet bereikbaar. Stand 2026-12-12: nameservers, A-record en MX staan bij Provalue (`ns1/2/3.provalue.nl`); de zone wordt naar Cloudflare verhuisd (MX overnemen). Apple controleert de privacy-URL uit App Store Connect, dus dit blokkeert ook de beta-review. (Sinds traject 8 verwijst de app zelf niet meer naar de webversie; alleen genodigden zonder app gebruiken de link.) |
| **Richting** | DNS naar Cloudflare, custom domain op Pages, `www` doorverwijzen; daarna testen met een gedeelde link. Later: universal links / App Links (`.well-known`). |

### I3 — Sentry-sourcemaps en Expo-plugin voor de app nog niet ingericht

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (traject 10: plugin, Metro-config; token als EAS-secret, zie docs/STORE.md) |
| **Omschrijving** | In Expo Go is Sentry uit (`__DEV__`). Voor een store-build zijn de `@sentry/react-native/expo`-plugin, `getSentryExpoConfig` in Metro en het uploaden van sourcemaps nodig; anders zijn stack traces onleesbaar. Ook een apart Sentry-project + `APP_SENTRY_DSN`. |
| **Richting** | Meenemen in het traject van de eerste EAS-build. |

### I4 — Moderate npm-audit-meldingen via Expo- en Sentry-buildtooling

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | 🟡 Geaccepteerd |
| **Omschrijving** | Na het toevoegen van `app/` meldt `npm audit` 6 moderate (o.a. `minimatch`/`glob` via `@expo/fingerprint` en `@sentry/bundler-plugins`). Alleen buildtooling, niet in de app-bundle. De CI-gate (`--audit-level=high`) blijft groen. `npm audit fix --force` zou Expo terugzetten naar SDK 52 — niet acceptabel. |
| **Richting** | Meenemen bij elke Expo SDK-update; opnieuw beoordelen als een melding high wordt. |

### I5 — Geen tandwiel/Instellingen in de app

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (traject 9, TO 9.4) |
| **Omschrijving** | CLAUDE.md schrijft het tandwiel voor op Aanmaken en Overzicht. De app heeft nog geen Instellingenschermen (S1–S4), dus het tandwiel ontbreekt. |
| **Richting** | Toevoegen samen met S1–S4 in een volgend traject. |

### I6 — Web gebruikt per klik een nieuwe idempotency-sleutel

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | 🔴 Open |
| **Omschrijving** | `PaginaStorten` (web) maakt bij elke klik een nieuwe `idempotency_key`. Na een time-out waarbij de eerste insert tóch is opgeslagen, boekt een tweede klik een dubbele storting. De app gebruikt één sleutel per bedrag-keuze en behandelt een duplicaat op de index als succes (`registreerTransactie`). Betalingen op web hebben helemaal geen sleutel. |
| **Richting** | Web dezelfde aanpak geven, bij voorkeur via een gedeelde helper; meenemen in traject 10 (web afslanken). |

### I7 — Web Open/Gesloten potjes zoekt op naam en toont potjes van naamgenoten

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (2026-12-12, TO 9.31) |
| **Omschrijving** | `web/src/hooks/useMijnPotjes.js` zoekt deelnemers op `device_id` én met `ilike('naam', profielnaam)`. Sinds D21 wordt `device_id` niet meer gevuld, dus in de praktijk alleen op naam — over álle potjes. Wie als profielnaam "Jan" instelt, ziet de open en gesloten potjes van elke Jan, inclusief namen en bedragen. Er lekt niets wat via de open SELECT (E7) niet al op te vragen is, maar het is verwarrend en voelt als een datalek. |
| **Misbruik** | Profielnaam van iemand anders instellen → zijn potjes en verrekeningen in je eigen lijst. |
| **Oplossing** | `web/src/hooks/useMijnPotjes.js` zoekt op `user_id = auth.uid()` en verrijkt via `@digipot/shared/mijnPotjes`, zoals de app. Profielnaam en device-ID spelen geen rol meer; `useDeviceId` (web) verwijderd. Borging: `web/src/test/useMijnPotjes.test.jsx` (MP-02, MP-05) en PW-8c zonder profielnaam. Ook opgelost: zonder profielnaam bleef de lijst leeg. |

### I8 — `transacties_log` had geen bewaartermijn

| | |
|---|---|
| **Ernst** | Medium (AVG: opslagbeperking) |
| **Status** | ✅ Afgelost (migratie toegepast 2026-12-05; pg_cron-job `digipot-transactielog-opschonen` actief) |
| **Omschrijving** | Elke verwijderde transactie — ook bij het automatisch opruimen van potjes na 7 dagen — blijft onbeperkt in `transacties_log` staan (bedrag, tijdstip, pseudonieme ID's, geen namen). De privacyverklaring belooft maximaal 30 dagen. |
| **Oplossing** | Migratie `20261205000000_transactielog_bewaartermijn.sql`: pg_cron verwijdert dagelijks regels ouder dan 30 dagen. Toepassen vóór de store-publicatie. |

### I10 — Anonieme gebruikers hadden geen bewaartermijn

| | |
|---|---|
| **Ernst** | Medium (AVG: opslagbeperking) |
| **Status** | ✅ Afgelost (migratie toegepast 2026-12-05; pg_cron-job `digipot-anonieme-gebruikers-opschonen` actief, 03:50 UTC) |
| **Omschrijving** | Elke bezoeker krijgt een anonieme Supabase-gebruiker (`auth.users`). Potjes en deelnemers verdwijnen na 7 dagen, maar de anonieme gebruikers bleven onbeperkt staan. |
| **Oplossing** | `internal.verwijder_oude_anonieme_gebruikers()`: verwijdert dagelijks max. 500 anonieme gebruikers ouder dan 30 dagen die nergens deelnemer zijn. Migratie `20261205203839_anonieme_gebruikers_opruimen.sql` (bestand pas in traject 12 in de repo gezet). Privacyverklaring 1.1 (2026-12-06) noemt de termijn. |

### I9 — Alle potjes zijn via de publieke API op te vragen (E7 opnieuw bekeken)

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (traject 11, 2026-12-05): lezen alleen voor deelnemers; niet-deelnemers via RPC `potje_voor_deelname` (namen, geen bedragen) |
| **Omschrijving** | E7 (open SELECT) is eerder geaccepteerd. Met een app in de stores verandert de context: wie de publieke anon key uit de app haalt, kan álle potjes met namen en bedragen opvragen, niet alleen die waarvan hij de link heeft. De privacyverklaring formuleert het daarom voorzichtig ("iedereen met de link"), maar de techniek is ruimer. |
| **Richting** | SELECT beperken tot potjes waarvan je het ID opvraagt (bijv. RPC `haal_potje(id)` of RLS die een lijst-query zonder `id`-filter weigert) en tot eigen deelnemers voor lijsten. Vóór of kort na de lancering. |

### I11 — Schrijfrechten: deelnemer kan de eindafrekening sturen

| | |
|---|---|
| **Ernst** | Hoog |
| **Status** | ✅ Afgelost (traject 12; stap B toegepast, geverifieerd in productie 2026-12-09) |
| **Omschrijving** | UPDATE op `potjes` en `deelnemers` stond voor anon/authenticated op alle kolommen open. Wie sloot, koos zelf `gesloten_op`/`gesloten_door`; een deelnemer kon ook ná sluiting `actief`, `afgemeld_op`, `aangemaakt_op` en `potje_id` van zijn eigen record wijzigen. Daarmee verschuift `wasActiefOp()` en dus ieders verrekening; ook heractivatie en verhuizen naar een (gesloten) potje waren mogelijk. "Afmelden alleen na storten" werd alleen in de UI afgedwongen. Gevonden in de review van 2026-12-05. |
| **Oplossing** | RPC's `sluit_potje(p_potje_id)` en `meld_af(p_deelnemer_id)` (SECURITY DEFINER) dwingen de regels af en zetten de tijd met `now()`; UPDATE op beide tabellen ingetrokken. Migraties `20261206000000` (A) en `20261206000100` (B). |

### I12 — DELETE op transacties na verwijderen undo

| | |
|---|---|
| **Ernst** | Hoog |
| **Status** | ✅ Afgelost (traject 12, stap B toegepast; geverifieerd 2026-12-09) |
| **Omschrijving** | Undo is op 2026-04-26 uit de UI gehaald, maar grant en policy `transacties_delete` bleven bestaan. De saldotrigger (V2) werkt alleen bij INSERT: een eigen storting verwijderen ná een betaling liet het potje negatief achter en verlaagde de eigen inleg (en dus het eigen aandeel) naar nul. |
| **Oplossing** | DELETE-grant en -policy ingetrokken (migratie `20261206000100`). Transacties zijn nu onveranderlijk. |

### I13 — INSERT op alle kolommen

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (traject 12, stap B toegepast; geverifieerd 2026-12-09) |
| **Omschrijving** | De client kon `aangemaakt_op` meesturen; met een datum in het verleden telt een transactie niet mee in de rate-limit (laatste minuut) — en bij `deelnemers` stuurde dat `wasActiefOp()`, net als `actief`/`afgemeld_op`. (De review noemde ook een ontbrekende unieke deelnemer per sessie; die bestaat al als partiële index `deelnemers_potje_id_user_id_key` sinds fase 2 — bevinding vervallen, bevestigd door e2e T12-E6.) |
| **Oplossing** | INSERT-grants op kolomniveau: `potjes (id, naam, status, valuta)`, `deelnemers (id, potje_id, naam, user_id)`, `transacties (potje_id, deelnemer_id, type, bedrag, idempotency_key)`. Migratie `20261206000100`. Nog open: anonieme sessies zijn gratis, dus de rate-limit per sessie blijft te omzeilen met nieuwe sessies (zie E6; captcha op anonieme aanmelding is een optie). |


### I15 — Overzicht na meedoen via link toonde € 0,00 (app)

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (traject 15, TO 9.29, 2026-12-11) |
| **Omschrijving** | Een gast ziet een potje via RPC `potje_voor_deelname`: namen, geen transacties. Na meedoen bleef SchermPotje onder Storten gemount en werd niet herladen, dus het Overzicht toonde € 0,00 in de pot en € 0 per deelnemer tot een pull-to-refresh of app-wissel. Gevonden door Maestro-flow 02. Web niet geraakt. |
| **Oplossing** | `verwerkDeelname()` start na deelnemen `herlaad()`. Unit tests VD-1/VD-2, end-to-end flow 02. |

### I14 — Realtime-kanaalnaam gedeeld tussen schermen (app)

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO 9.20, 2026-12-11) |
| **Omschrijving** | `usePotje` opende altijd kanaal `potje-<id>`. In de app staan SchermPotje en SchermStorten tegelijk in de stack; de tweede instantie kreeg het al gesubscribede kanaal terug en `.on()` gooide (Sentry DIGIPOT-APP-1). Stortenscherm zonder live-updates. Ook: gedeelde `actief`-ref kon na een snelle remount een kanaal openen dat nooit werd opgeruimd. |
| **Oplossing** | `uniekeKanaalNaam()` (`@digipot/shared/realtimeKanaal`) in web en app; `gestopt`-vlag per effect-run in de app-hook. Regressietest met echte `RealtimeClient`. |
| **Restrisico** | Rest van `usePotje` (app) blijft zonder unit tests; e2e met Maestro staat onder I1. |

### I16 — Onafgevangen `Linking.openURL`/`openSettings` (app)

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (TO 9.34, 2026-12-12) |
| **Omschrijving** | `SchermInstellingen` opende de privacyverklaring en hulppagina met een kale `Linking.openURL`. Weigerde iOS de browser (Apple-beta-review, build 1.0.0 (2)), dan zag de gebruiker niets en kwam er een onhandled rejection in Sentry. Zelfde op Profiel met `Linking.openSettings()` ("Unable to open app settings"). |
| **Oplossing** | `openWebpagina()` vangt de weigering af; Instellingen toont het adres in een voorgelezen, selecteerbare foutmelding. `openTelefoonInstellingen()` doet hetzelfde voor Profiel. Statische test voorkomt nieuwe rechtstreekse `Linking.openURL`/`openSettings` in schermen, componenten en routes. `openTikkie` en `deelLink` vingen al af. |
| **Restrisico** | Weergave van de melding zelf is niet met een unit test gedekt (schermen, zie I1); handmatig of met Maestro te testen. |

---

## J — Securityreview 2026-12-09

Rapport: projectbestanden `security/20261209 Securityreview Digipot.pdf`.

### J1 — Race condition in saldocontrole en maximum deelnemers (M2)

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (traject 13, migratie `20261209000000`, TO 9.14) |
| **Omschrijving** | `controleer_potsaldo` (V2) en `controleer_max_deelnemers` telden zonder vergrendeling; twee gelijktijdige INSERTs passeerden beide. Potsaldo kon onder nul, of een 21e deelnemer erbij. |
| **Oplossing** | `pg_advisory_xact_lock` per potje vóór het tellen. E2e PW-16 T13-R1. |
| **Restpunt** | Rate-limit in policy `transacties_insert` telt nog zonder lock (laag risico, raakt geen saldo). |

### J2 — E2e-tests draaien tegen de productiedatabase (M1)

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (traject 13b, TO 9.15, PR #106; opgeruimd 2026-12-09, TO 9.16) |
| **Omschrijving** | CI-e2e gebruikt dezelfde `VITE_SUPABASE_URL` en `SUPABASE_SERVICE_ROLE_KEY` als productie. Op 2026-12-09 stonden 92 testgebruikers met e-mail en wachtwoord in productie; de opruimjob ruimt alleen anonieme gebruikers op en de teardown draait niet bij een afgebroken run. Op 2026-12-09 maakten twee gelijktijdige e2e-runs de live app traag (p50 ~10 ms → 1–2 s). |
| **Oplossing** | E2e draait tegen project Digipot-test (eigen secrets, `.env.e2e.local` lokaal); vangnet `controleerTestomgeving()` stopt een run die naar productie wijst; één e2e-run tegelijk via `concurrency`. Digipot-test op schema van productie gebracht. |
| **Opruiming (2026-12-09)** | Met akkoord van de eigenaar: 91 testgebruikers `*@digipot-e2e.test` uit productie verwijderd (de 92e had de teardown al opgeruimd); daarna 0 over, geen testpotjes. GitHub-secret `SUPABASE_SERVICE_ROLE_KEY` (productie) verwijderd door de eigenaar. Eerste CI-run tegen Digipot-test: 98 geslaagd. |
| **Restpunt** | Schema-drift: nieuwe migraties eerst naar Digipot-test (TO §18 *Testdatabase*); nog geen automatische controle. |

### J3 — Deellink is een toegangssleutel zonder rollen (M3)

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | 🟡 Geaccepteerd (besluit eigenaar 2026-12-09) |
| **Omschrijving** | Wie de link heeft, kan meedoen; elke actieve deelnemer kan het potje sluiten en betalingen registreren tot het volledige potsaldo (V2 kijkt naar het potje, niet naar de eigen inleg). |
| **Motivatie** | De deellink gaat alleen naar bekenden; rollen maken de app minder eenvoudig. Misbruik vraagt iemand binnen de groep en is zichtbaar voor iedereen (betalingen en sluiten staan op naam). |
| **Herzien als** | De app gebruikt gaat worden buiten vriendengroepen (bijv. verenigingen, openbare links) of er meldingen van misbruik komen. Richting dan: alleen de maker mag sluiten. |

### J4 — Sessiebestand e2e niet uitgesloten van git (M4)

| | |
|---|---|
| **Ernst** | Medium |
| **Status** | ✅ Afgelost (traject 13: `.gitignore` `**/e2e/.auth/`) |
| **Omschrijving** | `e2e/.auth/` gold alleen in de root; `web/e2e/.auth/sessie.json` (tokens van een productietestgebruiker) kon met `git add .` in de publieke repo belanden. |

### J5 — Edge Functions en dubbele lifecycle-jobs (L2)

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (traject 14, migratie `20261209190000` toegepast op productie 2026-12-09); de drie Edge Functions zijn op 2026-12-09 uit het dashboard verwijderd en geverifieerd (0 over) |
| **Omschrijving** | `lifecycle-sluiten`/`-verwijderen`/`-keepalive` (verify_jwt uit) vergelijken `x-cron-secret` niet in constante tijd, geven databasefoutteksten terug, staan niet in de repo en gebruiken de legacy `SUPABASE_SERVICE_ROLE_KEY`. Sluiten en verwijderen gebeurt ook al direct in SQL via pg_cron. |
| **Richting** | Edge-cronjobs en functies opheffen (SQL-jobs doen hetzelfde). |

### J6 — CI-workflows zonder expliciete rechten (L4)

| | |
|---|---|
| **Ernst** | Laag |
| **Status** | ✅ Afgelost (traject 13: `permissions: contents: read` in `ci.yml` en `health.yml`) |

---

## Overzicht

| Item | Ernst | Status |
|---|---|---|
| B1 — Geen TypeScript | Medium | 🟡 Geaccepteerd |
| B3 — PII in Sentry | Laag | 🟡 Geaccepteerd |
| E1 — service_role secret in .env.local | Kritiek | ✅ Afgelost |
| E2 — IDOR deelnemers_insert | Kritiek | ✅ Afgelost |
| E3 — Migratiebestanden uit sync | Hoog | ✅ Afgelost |
| E4 — push_subscriptions tabel | Hoog | ✅ Afgelost |
| E5 — Onnodig brede privileges | Hoog | ✅ Afgelost |
| E6 — Geen rate-limit potjes_insert | Medium | 🔴 Open |
| E7 — Open SELECT op alle tabellen | Medium | ✅ Afgelost (traject 11) |
| E8 — Unicode bidi in namen | Medium | ✅ Afgelost (traject 13) |
| E9 — Geen rate-limit deelnemers_update | Laag | ✅ Afgelost (traject 12: geen UPDATE meer) |
| E10 — Referrer-Policy | Laag | 🔴 Open |
| F1 — Geen expliciete GRANTs in migratiepad | Hoog | ✅ Afgelost |
| G1 — SECURITY DEFINER functies aanroepbaar via REST | Hoog | ✅ Afgelost |
| G2 — transacties_log RLS zonder policies | Laag | 🟡 Geaccepteerd |
| G3 — is_mijn_deelnemer aanroepbaar via REST | Laag | 🟡 Geaccepteerd |
| H1 — Kwetsbare dependencies / CI-gate rood | Hoog | ✅ Afgelost |
| H2 — PostHog remote config vs CSP | Laag | ✅ Afgelost |
| H3 — Instabiele e2e-tests | Medium | 🔴 Open |
| H4 — Health check uitgeschakeld | Medium | ✅ Afgelost |
| H5 — High-meldingen parse5 en plist / CI-gate rood | Hoog | ✅ Afgelost |
| H6 — High-meldingen node-forge | Hoog | ✅ Afgelost |
| H7 — High-meldingen ws en js-yaml | Hoog | ✅ Afgelost |
| I1 — App-schermen niet geautomatiseerd getest | Medium | 🟡 Deels afgelost (traject 15) |
| I2 — digipotapp.nl nog niet live (deellinks app) | Hoog | 🔴 Open |
| I3 — Sentry-sourcemaps app | Laag | ✅ Afgelost |
| I4 — Moderate audit-meldingen Expo/Sentry-tooling | Laag | 🟡 Geaccepteerd |
| I5 — Tandwiel/Instellingen ontbreekt in app | Laag | ✅ Afgelost |
| I6 — Web: nieuwe idempotency-sleutel per klik | Laag | 🔴 Open |
| I7 — Web: Open/Gesloten potjes van naamgenoten | Medium | ✅ Afgelost (via I9: RLS toont alleen eigen potjes) |
| I8 — Bewaartermijn transacties_log | Medium | ✅ Afgelost (toegepast 2026-12-05) |
| I10 — Bewaartermijn anonieme gebruikers | Medium | ✅ Afgelost (toegepast 2026-12-05) |
| I9 — Alle potjes opvraagbaar via publieke API | Medium | ✅ Afgelost |
| I11 — Schrijfrechten: eindafrekening te sturen | Hoog | ✅ Afgelost (traject 12) |
| I12 — DELETE op transacties | Hoog | ✅ Afgelost (traject 12) |
| I13 — INSERT op alle kolommen | Medium | ✅ Afgelost (traject 12) |
| I14 — Realtime-kanaalnaam gedeeld tussen schermen | Medium | ✅ Afgelost (TO 9.20) |
| I15 — Overzicht na meedoen via link € 0,00 (app) | Medium | ✅ Afgelost (traject 15) |
| I16 — Onafgevangen openURL/openSettings (app) | Medium | ✅ Afgelost (TO 9.34) |
| J1 — Race saldocontrole / max. deelnemers | Medium | ✅ Afgelost (traject 13) |
| J2 — E2e tegen productie | Medium | ✅ Afgelost (traject 13b) |
| J3 — Deellink zonder rollen | Medium | 🟡 Geaccepteerd |
| J4 — e2e-sessiebestand niet in .gitignore | Medium | ✅ Afgelost (traject 13) |
| J5 — Edge Functions / dubbele lifecycle-jobs | Laag | ✅ Afgelost (traject 14) |
| J6 — CI-workflows zonder expliciete rechten | Laag | ✅ Afgelost (traject 13) |
| Alle A-items (A1–A20) | — | ✅ Afgelost |
| Alle B-items (B2, B4–B7) | — | ✅ Afgelost |
| Alle C-items (C1–C3) | — | ✅ Afgelost |
| D21 | Medium | ✅ Afgelost |

---

## Wijzigingslog

| Versie | Datum | Wijziging |
|---|---|---|
| 1.0 | 2026-04-21 | Initieel aangelegd — gereconstrueerd uit TO-wijzigingslog v1.0–5.6, code-audit en sessie-geheugen |
| 1.1 | 2026-04-21 | B2 en B5 afgelost |
| 1.2 | 2026-04-21 | B4 en C1 afgelost |
| 1.3 | 2026-04-21 | C2 en C3 afgelost — schuldenlijst volledig leeg |
| 1.4 | 2026-04-26 | D21 toegevoegd: `device_id` tijdelijk willekeurig UUID na Fase 4 (audit 2026-04-26) |
| 1.5 | 2026-04-26 | D21 afgelost: migratie `device_id_nullable`, INSERT zonder `device_id`, UX-1/UX-5/CODE-2/CODE-4/WCAG-6 opgelost |
| 1.6 | 2026-04-26 | E-sectie toegevoegd uit security-audit 2026-04-26: E1 en E2 afgelost (Critical), E3–E10 als open/geaccepteerd opgenomen |
| 1.7 | 2026-04-27 | E3 afgelost: `20260427000000` helper-functie + `20260427000100` volledige RLS-consolidatie + vier obsolete migraties gemarkeerd + README herschreven |
| 1.8 | 2026-05-13 | E4 afgelost: DROP TABLE push_subscriptions (migratie `20260530000100`). E5 afgelost: REVOKE ALL + exacte GRANTs per tabel (migratie `20260530000000`). F1 toegevoegd en afgelost: Supabase Data API GRANT-verplichting opgelost met dezelfde migratie. |
| 1.9 | 2026-06-14 | G-sectie toegevoegd: G1 (SECURITY DEFINER functies via REST, Hoog) afgelost via twee migraties. G2 (transacties_log zonder policy) en G3 (is_mijn_deelnemer via REST) toegevoegd als geaccepteerd. |
| 1.10 | 2026-12-05 | H-sectie toegevoegd: H1 (kwetsbare dependencies, Hoog) afgelost; bijkomende bevinding Cloudflare Git-deploy omzeilt CI-gates. |
| 1.11 | 2026-12-05 | H2 (PostHog/CSP) en H4 (health check uit) afgelost; H3 (instabiele e2e-tests) open opgenomen. |
| 1.12 | 2026-12-05 | I-sectie toegevoegd (traject 7, native app): I1–I3 en I5 open, I4 geaccepteerd. |
| 1.13 | 2026-12-05 | Traject 8: I1 en I2 bijgewerkt; I6 (web idempotency) toegevoegd. |
| 1.14 | 2026-12-05 | Traject 9: I5 afgelost; I7 (web zoekt potjes op naam) toegevoegd. |
| 1.15 | 2026-12-05 | H4: structurele waarborg tegen uitschakelen van geplande workflows (TO 9.5). |
| 1.16 | 2026-12-05 | Traject 10: I3 afgelost; I8 (bewaartermijn controlelog, oplossing klaar) en I9 (alle potjes opvraagbaar) toegevoegd. |
| 1.17 | 2026-12-05 | I8 afgelost (migratie toegepast). I9 in uitvoering (traject 11, stap A toegepast). |
| 1.18 | 2026-12-05 | Traject 11 afgerond: I9, I7 en E7 afgelost (stap B + C toegepast, health check en e2e groen). |
| 1.19 | 2026-12-06 | Review 2026-12-05: I11, I12, I13 toegevoegd (traject 12, in uitvoering). E9 afgelost via traject 12. |
| 1.20 | 2026-12-06 | I10 (bewaartermijn anonieme gebruikers) alsnog vastgelegd; was op 2026-12-05 al toegepast maar ontbrak in dit document. |
| 1.35 | 2026-12-31 | H7 toegevoegd en afgelost (`ws` 7.5.16/8.23.4 en `js-yaml` 4.3.3, TO 9.44). |
| 1.34 | 2026-12-30 | H6 toegevoegd en afgelost (`node-forge` 1.6.0, TO 9.43). |
| 1.33 | 2026-12-23 | H5 toegevoegd en afgelost (`jsdom`-upgrade en `plist`-override, TO 9.42). |
| 1.32 | 2026-12-12 | I16 toegevoegd en afgelost (Sentry build 1.0.0 (2), TO 9.34). I2 bijgewerkt met de DNS-stand (Provalue). |
| 1.31 | 2026-12-12 | I7 afgelost: web Open/Gesloten potjes zoeken op `user_id` (TO 9.31). |
| 1.30 | 2026-12-11 | I1 deels afgelost: Maestro-e2e voor de hoofdroute en DIGIPOT-APP-1 (traject 15, TO 9.29). I15 gevonden door Maestro en afgelost. Restant en verplicht maken staan onder I1. |
| 1.29 | 2026-12-11 | Gecontroleerd bij TO 9.22 (eindafrekening laatste afmelder): geen nieuwe schuld, de bug is opgelost met test. J5-status rechtgezet: Edge Functions waren al verwijderd. Bekend, geen schuld: `trg_sluit_potje_bij_laatste_afmelding` staat niet in `supabase/migrations/` (definitie alleen in de database). |
| 1.28 | 2026-12-11 | Gecontroleerd bij TO 9.21 (privacyverklaring 2.0): geen nieuwe schuld. I2 bijgewerkt met de Cloudflare-stand. Configuratie vóór livegang staat in STORE.md stap 18 en 20–23. |
| 1.27 | 2026-12-11 | I14 toegevoegd en afgelost (Sentry DIGIPOT-APP-1, TO 9.20). |
| 1.26 | 2026-12-11 | Gecontroleerd bij TO 9.19: geen nieuwe schuld. `SENTRY_AUTH_TOKEN` staat nu in EAS. Nog open (configuratie): PostHog-variabelen in EAS production, GitHub-secret `APPLE_TEAM_ID`. Let op: Android-submit gebruikt nog `$GOOGLE_SERVICE_ACCOUNT_KEY_PATH` en faalt op dezelfde manier als die variabele leeg is; oplossen bij de eerste Android-submit. |
| 1.25 | 2026-12-11 | Gecontroleerd bij TO 9.18 (`ascAppId` in `eas.json`): geen nieuwe schuld, niets afgelost. Open voor de eerste store-build (configuratie, geen schuld): EAS-secret `SENTRY_AUTH_TOKEN` en GitHub-secret `APPLE_TEAM_ID`, zie docs/STORE.md stap 3 en 8. |
| 1.24 | 2026-12-09 | J3 (M3) geaccepteerd risico (besluit eigenaar). J5 (L2) afgelost: Edge Function-jobs, hulpfunctie en Vault-secrets opgeheven (traject 14). |
| 1.23 | 2026-12-09 | J2 (M1) afgelost: testgebruikers uit productie verwijderd, productie-service-secret uit GitHub verwijderd. |
| 1.22 | 2026-12-09 | J2 (M1) in uitvoering: e2e naar testdatabase Digipot-test (traject 13b, TO 9.15). |
| 1.21 | 2026-12-09 | Securityreview 2026-12-09: J-sectie (J1, J4, J6 afgelost in traject 13; J2, J5 open; J3 uitgesteld). E8 afgelost. I11–I13 op afgelost gezet (stap B was al toegepast). A19 aangevuld met verificatie dat het legacy JWT secret is ingetrokken. |
