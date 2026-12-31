# Functioneel Ontwerp — Digipot

**Versie:** 6.38
**Datum:** 2026-12-31
**Status:** Actueel
**Auteur:** Projectteam Digipot

---

## Inhoudsopgave

1. Productbeschrijving
2. Gebruikers en context
3. Schermen en gebruikersflows
4. Scherm 1 — Aanmaken
5. Scherm 2 — Deelnemer
6. Scherm 3 — Storten/Inleggen
7. Scherm 4 — Overzicht
8. Scherm 5 — Eindafrekening
9. Instellingenscherm S1 — Instellingen
10. Instellingenscherm S2 — Open potjes
11. Instellingenscherm S3 — Gesloten potjes
12. Instellingenscherm S4 — Profiel
13. Scherm 404 — Pagina niet gevonden
14. Dwarsdoorsnijdende functionaliteit
14a. Native app (iOS en Android)
15. Validaties en begrenzingen
16. Uitgestelde functionaliteit
17. Wijzigingslog

---

## 1–13. Productbeschrijving t/m Scherm 404

Zie versie 1.8 (ongewijzigd).

---

## 14. Dwarsdoorsnijdende functionaliteit

### Apparaatidentificatie

UUID in localStorage (`digipot_device_id`). Gevalideerd bij elke sessie via `useDeviceId()`. Ongeldige waarde wordt vervangen door nieuw UUID. De hook wordt altijd gebruikt als bron van het device-ID — nooit `localStorage.getItem()` direct.

**Bootstrap bij module-load:** `supabaseClient.js` roept `bootstrapDeviceId()` aan vóór het aanmaken van de Supabase-client. Dit garandeert dat de `x-device-id` header altijd een geldig UUID bevat, ook bij het eerste bezoek of na een iOS Safari localStorage-reset. Dit is de fix voor Sentry REACT-8 en REACT-9 (RLS 42501 bij INSERT op `transacties`).

### Foutafhandeling

Alle gebruikersfouten via `logFout()` → Sentry + Nederlandse gebruikerstekst. Bekende situaties (verlopen links, ontbrekende deelnemers) geven correcte meldingen zonder Sentry-ruis.

#### Foutmelding bij niet-bestaand of verwijderd potje (PGRST116)

> "Dit potje bestaat niet of is verwijderd. Controleer de link."

#### Foutmelding bij ontbrekend deelnemersprofiel bij afmelden

> "Afmelden mislukt. Je deelnemersprofiel is niet meer beschikbaar."

### Levenscyclus

Open potjes > 24 uur → automatisch gesloten. Potjes > 7 dagen → verwijderd. Via Supabase Edge Functions + pg_cron.

**Zombie-preventie (2026-04-18):** een potje mag nooit in de toestand "open zonder actieve deelnemers" komen te staan. Wanneer de laatste actieve deelnemer zich afmeldt, wordt het potje automatisch en direct gesloten door de databasetrigger `trg_sluit_potje_bij_laatste_afmelding`. Het sluittijdstip (`gesloten_op`) wordt gelijkgesteld aan het afmeldtijdstip van die laatste deelnemer. Het veld `gesloten_door` bevat de id van die deelnemer. Voor de eindafrekening telt deze laatste afmelder als **actief** (6.16): hij draagt het deel van de uitgaven dat niet door eerder afgemelde deelnemers is gedekt, net als de actieve deelnemers bij een gewone sluiting. Eerder afgemelde deelnemers houden hun vaste bijdrage (volledige inleg). Algemene regel: is er op het sluitmoment niemand meer actief, dan tellen de deelnemer(s) met het laatste afmeldtijdstip als actief. Zijn er nog wel actieve deelnemers, dan blijft gelden dat afmelden op hetzelfde moment als sluiting telt als afgemeld. Voorbeeld: één deelnemer stort €35, betaalt €24,50 en meldt zich af; zijn verrekening is €0,00 (niet −€10,50 "moet bijbetalen"), en "Alles vereffend" klopt. De gebruiker die op het punt staat als laatste af te melden, krijgt in de afmeld-modal een aanvullende waarschuwing te zien: *"Het potje wordt direct afgesloten — jij bent de laatste actieve deelnemer. Iedereen ziet meteen de eindafrekening."* De sluiting zelf gebeurt atomair op databaseniveau en wordt via de bestaande realtime-synchronisatie automatisch zichtbaar op alle verbonden apparaten.

### Monitoring

De beschikbaarheid en gezondheid van de applicatie worden bewaakt via drie lagen:

**UptimeRobot** controleert elke 5 minuten of de app en de Supabase-database bereikbaar zijn. Bij downtime volgt direct een e-mailmelding.

**Sentry** logt alle onverwachte fouten in productie. Een alert wordt verstuurd bij elke nieuw type fout. Wekelijks verschijnt een digest met een overzicht van de meest voorkomende fouten.

**PostHog** (eu.i.posthog.com — EU-hosting) logt alle gebruiksgebeurtenissen: succesacties (potje aangemaakt, storting geslaagd, afgemeld, etc.) en bekende gebruiksfouten (saldo te laag, naam bezet, etc.). IP-masking is actief; er worden geen persoonsprofielen aangemaakt. Rapportages zijn beschikbaar via het PostHog-dashboard. Alleen actief in productie.

**Dagelijkse kwetsbaarhedencheck** (sinds 6.2): elke dag worden alle gebruikte bibliotheken gecontroleerd op bekende kwetsbaarheden. Bij een ernstige (high/critical) volgt automatisch een e-mail. Geen effect voor gebruikers.

**GitHub Actions health check** draait dagelijks om 08:00 UTC en verifieert of Supabase schrijft en leest (INSERT + SELECT — geen DELETE, by design), en de app bereikbaar is op Cloudflare Pages (de controle op de lifecycle Edge Function is in 6.11 vervallen: sluiten en opruimen gebeurt alleen nog in de database). Testpotjes krijgen naam `__healthcheck__` en worden dagelijks om 03:30 UTC opgeruimd via een pg_cron job. Bij een mislukte check volgt automatisch een e-mailmelding via GitHub.

### Geautomatiseerde kwaliteitswaarborg

#### Unit- en regressietests (Vitest)

Business logic wordt getest als pure functies. Alle bekende regressiescenario's zijn gedekt.

#### E2e-tests (Playwright)

13 specs op 5 browsers (Chromium, WebKit, Mobile Safari, Android Chrome, Firefox). 230 tests geslaagd (227 passed, 3 skipped). In CI draait alleen Chromium; de volledige 5-browsers suite draait lokaal.

**Aparte testdatabase (traject 13b, TO 9.15):** e2e-tests draaien altijd tegen het Supabase-project *Digipot-test*, nooit tegen productie. Testaccounts en testpotjes komen dus niet meer tussen echte gebruikers terecht, en een testrun kan de live app niet vertragen. Wijst de configuratie per ongeluk naar productie, dan stopt de run direct met een duidelijke melding. In CI draait steeds maar één e2e-run tegelijk.

**Native app (traject 15, TO 9.29):** de app wordt ook automatisch getest op een iPhone-simulator, met Maestro. De test bedient de app zoals een gebruiker: hij tikt op knoppen en vult velden in. Dat gebeurt via dezelfde namen die VoiceOver voorleest, zodat ook de toegankelijkheid van die elementen meegetest wordt. Vier routes (03 en 04 sinds FO 6.31):

| Flow | Wat wordt getest |
|---|---|
| 01 Aanmaken, meedoen en storten | App openen, potje aanmaken, meedoen met een naam, € 10 storten, nieuw saldo en eigen naam op het Overzicht |
| 02 Meedoen via link en live-updates | Meedoen via een deellink aan het potje van een ander, een storting van de ander verschijnt live op het Overzicht, en als de ander het potje sluit terwijl jij op Storten staat, ga je vanzelf naar de Eindafrekening (regressie Sentry DIGIPOT-APP-1) |
| 03 Betalen en afmelden | Met een tweede deelnemer in het potje: storten, een te hoge betaling wordt geweigerd met het beschikbare bedrag, een betaling van € 12 werkt het saldo en je eigen rij bij, afmelden toont "afgemeld" en blokkeert nieuwe transacties; het potje blijft open |
| 04 Sluiten en eindafrekening | Eigen potje: storten, betalen, zelf sluiten; de Eindafrekening verschijnt direct met "Alles vereffend" |

De tests draaien tegen de testdatabase, nooit tegen productie. Testfouten gaan niet naar Sentry en testgebruik niet naar PostHog. De test draait bij elke wijziging aan de app, maar blokkeert een merge nog niet; dat gebeurt pas als hij een tijd stabiel is. Nog niet automatisch getest: Betaling, Afmelden, Sluiten vanuit de app zelf, de inhoud van de Eindafrekening, de instellingenschermen en Android.

Gedekte scenario's (web, Playwright):

| Spec | Wat wordt getest |
|---|---|
| PW-1: Happy path storten | Snelknop, vrij bedrag, disabled zonder bedrag |
| PW-2: Geen/ongeldig device_id | Geen RLS-crash, bootstrapDeviceId herstelt UUID |
| PW-3: Betaling via modal | Betaling bevestigen, saldo-check, annuleren |
| PW-4: Deelnemen-flow | Naam invullen, validatie, profielnaam, localStorage |
| PW-5: Keyboard-navigatie | Escape, Tab-trap, focus, Enter, detail-sheet |
| PW-6: Responsive | Tabel en knoppen op 320/375/768/1440px |
| PW-7: Profiel en instellingen | Naam opslaan/verwijderen, tekstgrootte, navigatie |
| PW-8: Potjeslijsten en routing | Lege staat, potje in lijst, 404, aanmaken |
| PW-9: Terugkerende deelnemer | Herkend op device_id, afgemelde terugkomer |
| PW-10: Naambotsing | Bezette naam, profielnaam pre-ingevuld, fout-reset |
| PW-11: Realtime sluiting | Potje sluit terwijl op overzicht of stortenscherm |
| PW-12: Twee devices | Realtime sync, naamconflict, afmelding zichtbaar |
| PW-13: Betaling en afmelden | Betaling verlaagt het saldo, afgemelde deelnemer kan niet meer storten, betaling bij saldo=0 |
| PW-14: Eigenaar-check deelnemen | Deelnemen namens een ander of zonder sessie wordt geweigerd |
| PW-15: Schrijfrechten | Sluiten/afmelden alleen volgens de regels, tijd van de server; directe wijzigingen via de API geweigerd |
| PW-16: Securityreview | Gelijktijdige betalingen brengen het saldo nooit onder nul; naamregels gelden ook in de database |
| PW-17: Leesrechten | Wie geen deelnemer is, ziet het potje, de deelnemers en de bedragen niet (ook niet live); met de link zie je alleen naam, status en deelnemersnamen |
| PW-18: Opruimjobs | Open potjes sluiten na 24 uur en verdwijnen na 7 dagen, jongere potjes blijven ongemoeid; elke verwijderde betaling of storting wordt 30 dagen vastgelegd |
| PW-19: Maximum en laatste afmelding | Meer dan 20 deelnemers (afgemelde tellen mee) wordt geweigerd, ook bij gelijktijdig meedoen; meldt de laatste actieve deelnemer zich af, dan sluit het potje automatisch |
| PW-20: Toegankelijkheid (axe) | Elk scherm en elke modal van de website wordt automatisch gecontroleerd op de WCAG-regels niveau A en AA (contrast, labels, rollen, namen van knoppen) |

### Icoonbibliotheek (2026-04-24)

De applicatie gebruikt **Lucide React** (`lucide-react`) als icoonbibliotheek. Alle decoratieve emoji's in UI-componenten zijn vervangen door Lucide SVG-icons. Lucide is gekozen vanwege MIT-licentie, React 19-compatibiliteit, tree-shakeability (alleen gebruikte icons in de bundle), en consistente visuele lijn (1.5–2px strokeWidth, 16–22px grootte).

Alle icons zijn voorzien van `aria-hidden="true"` — de toegankelijke naam zit altijd op de omliggende knop via `aria-label` of zichtbare knoptekst.

## 14a. Native app (iOS en Android)

*Toegevoegd in versie 5.9 (traject 7), uitgebreid in 6.0 (traject 8) en 6.1 (traject 9). Alleen te testen via Expo Go; nog niet in de App Store of Google Play.*

### Doel en positionering

Naast de webversie komt er een native app voor iOS en Android. **Besluit 2026-12-05 (optie 2):** de app wordt de hoofdversie; de webversie wordt later afgeslankt tot alles onder een potje-link (Deelnemer, Storten, Overzicht met betaling/afmelden/sluiten, Eindafrekening) voor genodigden zonder app. Aanmaken en Instellingen verdwijnen dan van het web en `/` wordt een downloadpagina — pas nadat de app in de stores staat. Een gedeelde link opent tot die tijd de webversie (zolang universal links / App Links nog niet bestaan). Berekeningen, validaties en foutmeldingen zijn in app en web identiek, omdat beide dezelfde gedeelde logica gebruiken.

App-naam onder het icoon: **Digipot**. Identificatie in de stores: `nl.digipotapp.app` (iOS bundle ID én Android package). Voor iOS is dit definitief: bundle ID en app-record **Digipot** zijn op 2026-12-11 in App Store Connect geregistreerd (team Capica B.V.). Voor Android wordt het definitief zodra de app in Google Play is geregistreerd.

### Wat de app kan

| Scherm | In de app | Toelichting |
|---|---|---|
| 1 — Aanmaken | ✅ | Naam invoeren (max. 30 tekens, teller), zelfde validatie en meldingen als web. Daarna direct naar het potje. |
| 2 — Deelnemer | ✅ (6.0) | Volledig scherm (web: modal). Naam kiezen; uniek binnen het potje, max. 30 tekens, max. 20 deelnemers. Na meedoen direct naar Storten. Wie een potje aanmaakt, komt hier ook eerst. |
| 3 — Storten/Inleggen | ✅ (6.0) | Snelkeuze €5/€10/€20/€50 of ander bedrag (decimaal toetsenbord, max. 2 decimalen, max. €999,99). Bevestiging "✓ €X gestort", na 1,2 s terug naar Overzicht. |
| 4 — Overzicht | ✅ | Saldo, gemiddelde per actieve deelnemer, deelnemerslijst, live bijgewerkt (ook wijzigingen vlak na het openen of tijdens een verbroken verbinding: zodra de live-verbinding (weer) staat, ververst het scherm zich, 6.20; en nog een keer zodra de server bevestigt dat hij wijzigingen doorgeeft, 6.35). Acties (6.0): Vrienden uitnodigen, Storten, Betaling (bottom sheet), Afmelden en Pot sluiten (bottom sheets met dezelfde teksten en waarschuwingen als web, incl. "laatste actieve deelnemer" en "achtergelaten bedrag"). |
| 5 — Eindafrekening | ✅ (6.0) | Totalen, per deelnemer verrekening met uitklapbare transacties, vereffening en Tikkie-knop (opent de Tikkie-app, anders tikkie.me). Knop "Nieuw potje starten". |
| S1 — Instellingen | ✅ (6.1) | Via het tandwiel rechtsboven op Aanmaken, Overzicht en Eindafrekening. Rijen Open potjes, Gesloten potjes, Profiel (met ingestelde naam); onderaan het versienummer. |
| S2 — Open potjes | ✅ (6.1) | Potjes waaraan je in de app meedoet: naam, aantal deelnemers, aanmaakdatum en "nog te besteden". Tik → potje. Lege staat met knop "Nieuw potje maken". Ververst bij openen en met omlaag trekken. |
| S3 — Gesloten potjes | ✅ (6.1) | Afgeronde potjes (tot 7 dagen na sluiten) met jouw verrekening: "+€X terug" of "-€X bijbetalen". Tik → Eindafrekening. |
| S4 — Profiel | ✅ (6.1) | Naam opslaan of verwijderen (max. 30 tekens); wordt vooraf ingevuld op Deelnemer met de hint *"Uit je profiel. Je kunt de naam aanpassen."* **Tekstgrootte:** geen eigen instelling; de app volgt de tekstgrootte van de telefoon, met een knop naar de telefooninstellingen. Weigert de telefoon die te openen, dan verschijnt onder de knop: *"De instellingen konden niet worden geopend. Open de app Instellingen op je telefoon zelf."* (voorgelezen, 6.28). |

De app verwijst niet meer naar de webversie (6.0): de knop "Openen in de webversie" en de melding "meedoen kan nog niet" zijn vervallen.

### Regels die in de app identiek zijn aan web

- Betaling alleen als het potje genoeg saldo heeft; afgemelde deelnemers kunnen niets meer invoeren; afmelden pas na een storting; alleen actieve deelnemers kunnen het potje sluiten. Bron: `@digipot/shared` (transactieregels, berekenSaldi) — dezelfde code als web.
- Meldingen: *"Het potje heeft niet genoeg saldo. Maximaal beschikbaar: €X."*, *"Je hebt je afgemeld en kunt geen transacties meer invoeren."*, *"Dit potje is gesloten."*, *"Je doet niet mee aan dit potje."*, *"Kies een bedrag of voer een bedrag in."*, *"Het maximale bedrag per storting is €999,99."*

### Dubbele boekingen

Elke storting en betaling in de app krijgt een unieke sleutel per bedrag-keuze. Valt de verbinding weg na het versturen en tikt de gebruiker opnieuw, dan wordt de transactie nooit twee keer geboekt; was de eerste poging toch gelukt, dan ziet de gebruiker gewoon "gelukt".

### Gedrag dat afwijkt van web (native meerwaarde)

- **Vrienden uitnodigen** opent het deelmenu van het toestel (WhatsApp, Signal, Berichten e.d.). De link is altijd `https://digipotapp.nl/potje/<id>`, ongeacht waar de app draait. Annuleren geeft geen melding; mislukt delen geeft *"Delen is niet gelukt. Probeer het opnieuw."*
- **Omlaag trekken** op Overzicht ververst het potje.
- **Terug naar de app**: komt de app terug op de voorgrond, dan wordt het potje opnieuw geladen, zodat wijzigingen die tijdens de achtergrond zijn gemist toch zichtbaar worden.
- **Verbindingsbanner**: *"Verbinding verbroken. Wijzigingen worden niet opgeslagen."* (gelijk aan web sinds 6.0); bij herstel *"Verbinding hersteld."*
- **Voorlezen**: foutmeldingen, bevestigingen en de verbindingsbanner worden door VoiceOver (iOS) en TalkBack (Android) voorgelezen.
- **Tekstgrootte** volgt de systeeminstelling van het toestel (Dynamic Type / Lettergrootte); er is (nog) geen eigen instelling zoals op web.
- **Nieuw potje** via Eindafrekening, via Open potjes (lege staat) of door terug te gaan naar Aanmaken.
- **Welke potjes zijn "van mij"** (S2/S3): alle potjes waaraan je met deze app-installatie of deze browser meedoet (gekoppeld aan de anonieme sessie). Sinds 6.25 werkt web hetzelfde als de app; de profielnaam speelt geen rol meer bij het vinden van je potjes (SCHULD I7).
- **Ongeldige link**: een potje-link met een ongeldig ID of een onbekende route toont *"Dit potje bestaat niet. Controleer de link."* met een knop "Nieuw potje maken".

### Identificatie en sessie

Net als web logt de app anoniem in bij Supabase. De sessie en het device-ID staan in de beveiligde opslag van het toestel (iOS-sleutelhanger / Android Keystore), alleen op dit toestel. Wie de app en de webversie op hetzelfde toestel gebruikt, is voor Digipot twee verschillende gebruikers: een deelname via de webversie wordt in de app niet als "jij" herkend.

### Validaties en meldingen

Identiek aan web (zelfde bron): potjesnaam verplicht, max. 30 tekens en zonder onzichtbare of richtingstekens (6.9); time-out na 10 seconden met *"Het verzoek duurde te lang. Controleer je verbinding en probeer het opnieuw."*; niet-bestaand of verwijderd potje met de bekende PGRST116-melding.

### Uiterlijk en herkenbaarheid (6.3)

- **App-icoon:** een glas vol eurobiljetten op een blauwe achtergrond. Op Android verkleind binnen de veilige zone van het ronde of afgeronde icoon.
- **Opstartscherm:** hetzelfde glas op blauw (`#03299b`).
- **Merkkleur blauw** (`#1d4ed8`): primaire knoppen, snelkeuzebedragen, laad- en verversindicator. Groen blijft voor betekenis: "geslaagd", "krijgt geld terug", open potje. Rood voor fouten en onomkeerbare acties.
- **Instellingen** heeft twee extra rijen: **Privacyverklaring** en **Hulp en contact**; beide openen de webpagina in de browser. Weigert de telefoon de browser te openen (bijvoorbeeld omdat Safari via Schermtijd of een bedrijfsbeheerprofiel is afgeschermd), dan blijft de gebruiker op Instellingen en verschijnt onder de rijen in rood: "De pagina kon niet worden geopend. Ga in je browser naar digipotapp.nl/privacy." (of `/support`). De melding wordt voorgelezen door VoiceOver en TalkBack, en de tekst is te selecteren en kopiëren. Een volgende tik wist de melding en probeert opnieuw. Edge case: is het domein zelf onbereikbaar, dan opent de browser wel en toont die zijn eigen foutpagina; dat ziet de app niet.

### Links naar de app (6.3, actief zodra de stores en digipotapp.nl live zijn)

Een link `https://digipotapp.nl/potje/<id>` opent direct de app als die geïnstalleerd is (iOS universal links, Android App Links), anders de webversie.

### Wie wat mag zien (6.4, traject 11)

- **Deelnemers** van een potje zien alles van dat potje: deelnemers, stortingen, betalingen, eindafrekening.
- **Wie alleen de link heeft** (nog niet meedoet) ziet de naam van het potje en de namen van de deelnemers, zodat hij kan meedoen en geen bezette naam kiest. Bedragen niet.
- **Zonder link** is een potje niet te vinden. Ook niet via de technische interface: daar zie je alleen potjes waaraan je zelf meedoet (geldt voor web en app; daarvoor was alles opvraagbaar, SCHULD I9).
- Open/Gesloten potjes (S2/S3) tonen op web en in de app alleen potjes waaraan je met die browser of app-installatie meedoet; naamgenoten verschijnen niet (SCHULD I7, volledig sinds 6.25).
- Voor de gebruiker verandert verder niets: meedoen via een link werkt als voorheen.

### Wie wat mag wijzigen (6.5, traject 12)

De regels hieronder golden al in de schermen; sinds traject 12 dwingt de database ze ook af, zodat ze niet via de technische interface te omzeilen zijn.

- **Pot sluiten** kan alleen een actieve deelnemer van dat potje. Het sluitmoment is de tijd van de server, niet van het toestel. Sluiten van een al gesloten potje geeft geen fout (twee mensen tegelijk: het potje is gewoon dicht).
- **Afmelden** kan alleen voor jezelf, alleen in een open potje, alleen als je hebt gestort, en maar één keer (geen heractivatie). Het afmeldmoment is de tijd van de server.
- **Na sluiten** verandert er niets meer aan deelnemers of transacties; de eindafrekening ligt vast.
- **Transacties** zijn definitief: een storting of betaling kan niet worden verwijderd of gewijzigd.
- **Eén deelnemer per apparaat-sessie** per potje (gold al sinds fase 2; nu ook als foutmelding vertaald).
- Voor de gebruiker verandert er niets in de flows. Nieuwe meldingen (alleen bij afwijkend gebruik of een race met een ander toestel):
  - *"Je kunt je pas afmelden als je hebt gestort."*
  - *"Je bent afgemeld en kunt dit potje niet meer wijzigen."*
  - *"Dit potje is al gesloten en kan niet meer worden gewijzigd."*
  - *"Je doet al mee aan dit potje. Ververs de pagina."*

### Namen en gelijktijdige acties (6.9, traject 13)

Deze regels dwingt sinds de securityreview van 2026-12-09 ook de database af, zodat ze niet via de technische interface te omzeilen zijn.

- **Namen** van potjes en deelnemers mogen niet beginnen of eindigen met een spatie en mogen geen onzichtbare tekens of tekens die de leesrichting omdraaien bevatten. Zo kan niemand een naam aanmaken die in de lijst op die van een ander lijkt.
  - **Automatisch opschonen (6.11, traject 14):** de schermen Aanmaken, Deelnemer en Profiel (web en app) halen zulke tekens zelf weg vóór opslaan; een tab of regeleinde wordt een spatie, spaties rondom verdwijnen. De gebruiker hoeft niets te doen en ziet geen foutmelding. Zulke tekens komen vooral mee bij plakken uit een chat- of notitie-app en zijn onzichtbaar, dus een melding was niet op te volgen.
  - Bestaat de naam na opschonen uit niets, dan volgt de gewone melding voor een lege naam en blijft de knop uitgeschakeld.
  - Een naam die na opschonen gelijk is aan een bestaande (bijv. "Anna" met een onzichtbaar teken) geldt als bezet.
  - Alleen als de database toch zo'n naam weigert (bijv. een verouderde app-versie) verschijnt: *"De naam bevat tekens die niet zijn toegestaan."*
- **Bezette naam** geldt ongeacht hoofdletters: naast "Anna" kan niemand "anna" of "ANNA" kiezen (gold al in de schermen, nu ook in de database). Melding ongewijzigd: *"Deze naam is al bezet in dit potje. Kies een andere naam."*
- **Gelijktijdige betalingen:** komen twee betalingen in hetzelfde potje precies tegelijk binnen en is er saldo voor maar één, dan wordt de tweede geweigerd met de bestaande saldomelding. Het potsaldo kan zo nooit onder nul komen. Hetzelfde geldt voor de 21e deelnemer als twee mensen tegelijk meedoen.
- Voor normaal gebruik verandert er niets in de flows.

### Wie mag wat met de deellink (6.11, besluit eigenaar)

Iedereen met de link kan meedoen. Elke actieve deelnemer mag storten, betalingen registreren tot het volledige potsaldo en het potje sluiten. Er is geen aparte rol voor de maker. Dit is een bewuste keuze van de eigenaar (2026-12-09): de link gaat alleen naar bekenden, en rollen maken de app minder eenvoudig. Het risico (iemand in de groep sluit het potje te vroeg of registreert een onjuiste betaling) is geaccepteerd; zie SCHULD J3.

### Privacyverklaring en support (6.3)

Webpagina's `/privacy` en `/support` (statisch, zonder scripts), versie 2.0 van 2026-12-11. Beide pagina's hebben bovenaan een navigatie naar elkaar en onderaan de bedrijfsgegevens.

**Privacyverklaring 2.0** noemt: verwerkingsverantwoordelijke Capica B.V., Pelmolenlaan 2, 3447 GW Woerden, KvK 52932605, contact digipot.galvanize197@passmail.com; welke gegevens en wie ze ziet (potjenaam en deelnemernaam voor iedereen met de link, bedragen alleen voor deelnemers, anonieme ID, IP-adres en apparaattype van de anonieme sessie, foutmeldingen, statistiek); opslag op het apparaat (app: Keychain/Keystore, geen statistiek-ID; web: lokale opslag en een PostHog-cookie); grondslagen (art. 6 lid 1 b en f, met belangenafweging); geen verplichting en geen geautomatiseerde besluitvorming; bewaartermijnen (24 uur open, 7 dagen bewaard, controlelog max. 30 dagen, anonieme ID met sessie na 30 dagen zonder deelname, databaselogs max. 7 dagen, foutmeldingen max. 90 dagen, statistiek max. 1 jaar); verwerkers met locatie (Supabase Ierland, Sentry Duitsland, PostHog EU, Cloudflare wereldwijd) plus Apple en Google als distributeur; doorgifte buiten de EU (Data Privacy Framework of standaardcontractbepalingen); beveiliging; alle rechten (inzage, verbetering, verwijdering, beperking, overdraagbaarheid, bezwaar), reactie binnen een maand, identificatie via potjelink en deelnemernaam; klacht bij de AP; 16+.

**Hulp en contact 2.0**: contactadres met reactietermijn van 5 werkdagen, veelgestelde vragen (hoe werkt het, meedoen zonder app, geen bedragen zichtbaar, verkeerd bedrag, afmelden, wie mag sluiten, levensduur van een potje, potje kwijt, maximaal 20 deelnemers) en wat je meldt bij een fout, misbruik of privacyvraag.

**Edge cases:** wie zijn gegevens wil inzien of laten verwijderen, kan niet met een account worden herkend. Digipot vraagt daarom de potjelink en de deelnemernaam en geeft bedragen alleen door als aannemelijk is dat de aanvrager die deelnemer is. Is het potje al verwijderd (na 7 dagen), dan is er niets meer te leveren.

**Voorwaarden vóór livegang** (staan in STORE.md): digipotapp.nl gekoppeld aan Cloudflare Pages, Sentry *Prevent Storing of IP Addresses* aan, PostHog *Discard client IP data* aan, DPA's geaccepteerd. Zonder die instellingen klopt de tekst niet.

### Privacy

Sentry en PostHog volgen dezelfde regels als web: alleen buiten de ontwikkelomgeving, geen namen, bedragen of device-ID's. PostHog bewaart in de app geen eigen ID op het toestel; elke app-start telt als nieuwe anonieme gebruiker. Events uit de app zijn herkenbaar aan `platform: app`.

---

## 15. Validaties en begrenzingen

Zie versie 1.8 (grotendeels ongewijzigd).

### Bedragvelden — maximaal 2 decimalen (2026-04-23, uitgebreid 2026-04-25)

Alle invoervelden voor geldbedragen accepteren maximaal 2 cijfers achter de komma (of punt). Dit geldt voor:
- **ModalTransactie** — storting en betaling
- **PaginaStorten** — vrij invoerveld

De beperking werkt op twee lagen:
1. **Preventief (UI-laag):** de `onChange`-handler roept `beperkDecimalen()` aan, die de invoerstring direct afkapt tot 2 decimalen. De gebruiker ziet de extra cijfers dus niet verschijnen.
2. **Statusmelding bij afkapping (2026-04-25):** `PaginaStorten` vergelijkt de ruwe invoer met de afgekapte waarde. Zodra een derde decimaal wordt afgekapt, toont de component een informatieve statusmelding: *"Bedragen hebben maximaal 2 decimalen."* De melding verschijnt met `role="status"` (niet `alert`) direct onder het invoerveld en verdwijnt zodra de gebruiker minder dan 2 decimalen heeft of de komma/punt verwijdert.
3. **Verdediging in de diepte (validatielaag):** `valideerTransactieBedrag()` controleert ook op meer dan 2 decimalen en geeft de melding *"Voer maximaal 2 cijfers achter de komma in."* terug als die check mislukt. Dit vangt edge-cases op zoals programmatisch ingestelde waarden.

Snelknoppen op het stortenscherm zijn vaste gehele getallen en zijn niet geraakt door deze wijziging.

---

## 16. Uitgestelde functionaliteit

### Multicurrency — definitief niet geactiveerd (2026-04-21)

De valutakeuze bij het aanmaken van een potje wordt niet geïmplementeerd. Alle potjes krijgen altijd EUR. Dit is een definitieve beslissing — geen tijdelijke uitstelling.

De DB-kolom `potjes.valuta` en de constante `STANDAARD_VALUTA` blijven aanwezig omdat ze actief worden gebruikt voor de correcte weergave van transactiebedragen via `formatBedrag()`. De `VALUTA_OPTIES`-export en het UI-herstelblok in `PaginaNieuwPotje.jsx` zijn verwijderd uit de codebase.

---

## 17. Wijzigingslog

| Versie | Datum | Wijziging | Reden |
|---|---|---|---|
| 6.38 | 2026-12-31 | **Geen functionele wijziging — kwetsbare hulpbibliotheken bijgewerkt (TO 9.44):** de dagelijkse kwetsbaarhedencheck meldde ernstige kwetsbaarheden in twee bibliotheken die alleen bij het ontwikkelen, controleren en bouwen worden gebruikt. Beide zijn bijgewerkt. Ze zitten niet in de website of de app; schermen, flows, validaties en berekeningen zijn ongewijzigd. | Dagelijkse kwetsbaarhedencheck rood |
| 6.37 | 2026-12-30 | **Geen functionele wijziging — kwetsbare hulpbibliotheek bijgewerkt (TO 9.43):** de dagelijkse kwetsbaarhedencheck meldde ernstige kwetsbaarheden in een bibliotheek die alleen bij het bouwen van de iOS-app wordt gebruikt. Die is bijgewerkt. Ze zit niet in de website of de app; schermen, flows, validaties en berekeningen zijn ongewijzigd. | Dagelijkse kwetsbaarhedencheck rood |
| 6.36 | 2026-12-23 | **Geen functionele wijziging — kwetsbare hulpbibliotheken bijgewerkt (TO 9.42):** de dagelijkse kwetsbaarhedencheck meldde twee ernstige kwetsbaarheden in bibliotheken voor testen en voor het bouwen van de iOS-app. Beide zijn bijgewerkt. Ze zitten niet in de website of de app; schermen, flows, validaties en berekeningen zijn ongewijzigd. | Dagelijkse kwetsbaarhedencheck rood |
| 6.35 | 2026-12-12 | **Geen gemiste live-update meer vlak na het openen (TO 9.41):** gebeurde er iets in het potje in de eerste seconden nadat je het opende (bijvoorbeeld: je werd op een ander apparaat afgemeld), dan kon het scherm dat missen tot je ververste. Nu ververst het scherm zich ook op het moment dat de server bevestigt dat live-updates echt doorkomen. Geldt voor web en app. | E2e-test PW-13b faalde op `main` |
| 6.34 | 2026-12-12 | **Per app-versie vastgelegd wat erin zit (TO 9.40):** voor elke versie van de app die naar testers of de App Store gaat, staat nu in de repo welke verbeteringen en oplossingen erin zitten (`CHANGELOG.md`), met een vaste controlelijst om een nieuwe versie te maken. Belangrijke keuzes, zoals dat de website een afgeslankte versie voor gasten wordt en dat iedereen met de link mag meedoen en sluiten, staan met hun reden in een besluitenlog (`docs/adr/`). Geen wijziging voor de gebruiker. | Overdraagbaarheid en terugvindbaarheid van besluiten |
| 6.33 | 2026-12-12 | **Afspraken over beheer vastgelegd (TO 9.39):** elke wijziging aan Digipot gaat nu verplicht via een controle met alle automatische tests; niemand kan die overslaan. Openstaand werk staat in een overzicht in GitHub. Geen wijziging voor de gebruiker. | Beheer gestructureerder |
| 6.32 | 2026-12-12 | **Groene knoppen en bedragen beter leesbaar (TO 9.38):** de groene kleur op de website is iets donkerder. Witte tekst op groene knoppen (zoals Storten en Meedoen) en groene bedragen waren te licht voor slechtzienden (contrast 3,3 in plaats van minimaal 4,5). Ook lichtgrijze teksten ("Beheer", € 0 bij uitgegeven, de nog niet actieve stortknop) zijn donkerder, net als de rode waarschuwing bij Pot sluiten en het rode totaal in het detailscherm van een deelnemer. Voor schermlezers komt de naam van een deelnemersrij, de uitnodigknop en de Tikkie-knop nu overeen met de zichtbare tekst, zodat spraakbediening ("klik op Vrienden uitnodigen") werkt. De website wordt nu bij elke wijziging automatisch op toegankelijkheid gecontroleerd. | Teststrategie stap 4; gevonden door de nieuwe controle |
| 6.31 | 2026-12-12 | **App-tests voor betalen, afmelden en sluiten (TO 9.37):** de automatische iPhone-test controleert nu ook dat een te hoge betaling wordt geweigerd met het beschikbare bedrag, dat een betaling het saldo bijwerkt, dat je na afmelden geen transacties meer kunt doen, en dat sluiten direct de eindafrekening toont. Geen wijziging voor de gebruiker. | Teststrategie stap 3 |
| 6.30 | 2026-12-12 | **Overbodige testbestanden opgeruimd (TO 9.36):** twee lege bestanden en twee bestanden die alleen al elders geteste regels herhaalden zijn verwijderd. Geen wijziging voor de gebruiker. | Testvalidatie 2026-12-12 |
| 6.29 | 2026-12-12 | **Browsertests controleren de eindafrekening tot op de cent (TO 9.35):** de tests die een potje sluiten keken alleen of de eindafrekening verscheen; nu controleren ze ook de bedragen, wie geld terugkrijgt en wie moet bijbetalen, en de overboeking. Geen wijziging voor de gebruiker. | Testvalidatie 2026-12-12 |
| 6.28 | 2026-12-12 | **Privacyverklaring en Hulp en contact openen veilig (app, TO 9.34):** weigert de telefoon de browser te openen, dan zie je op Instellingen een melding met het adres om zelf in te typen. Hetzelfde voor de knop naar de telefooninstellingen op Profiel. Voorheen gebeurde er niets en kwam er een foutmelding in Sentry. | Sentry-melding build 1.0.0 (2), Apple-beta-review |
| 6.27 | 2026-12-12 | **Tests controleren nu de echte schermen (TO 9.33):** de automatische tests voor Storten, Overzicht, Eindafrekening, Deelnemer, Profiel en de meldingen testten tot nu een kopie van de code; ze zijn vervangen door tests die de echte schermen openen en bedienen (bijv. de eindafrekening van referentiescenario A tot op de cent). Geen wijziging voor de gebruiker. | Testvalidatie 2026-12-12 |
| 6.26 | 2026-12-12 | **Extra controles op de rekenregels (TO 9.32):** nieuwe tests borgen wie aan wie betaalt bij de eindafrekening (grootste bedragen eerst, zo min mogelijk overboekingen), dat een restant van één cent nog wordt verrekend, en de regel "laatste afmelder draagt het restant". Geen wijziging voor de gebruiker. | Testvalidatie 2026-12-12 |
| 6.25 | 2026-12-12 | **Open en Gesloten potjes op de website vinden je potjes weer zonder profielnaam (TO 9.31):** de lijsten toonden op de website alleen potjes als je in Profiel een naam had ingesteld, en zochten op die naam. Nu tonen ze, net als in de app, alle potjes waaraan je in deze browser meedoet. Je eigen verrekening bij een gesloten potje is altijd die van jezelf, ook als iemand anders in dat potje je profielnaam heeft. Een potje waaraan je in een andere browser of op een ander apparaat meedeed, zie je hier niet (zoals in de app). Edge case: wie zijn browsergegevens wist, krijgt een nieuwe sessie en ziet eerdere potjes niet meer in de lijst; de link naar het potje blijft werken voor meelezen, maar je wordt daar niet meer als jezelf herkend (bestaand gedrag). | Testvalidatie: de oude tests testten een kopie van de code en misten dit |
| 6.24 | 2026-12-12 | **Testdekking wordt bewaakt (TO 9.30):** de automatische controle bij elke wijziging faalt nu als de gedeelde reken- en regelcode niet volledig getest is, of als de testdekking van website of app daalt. Geen wijziging voor de gebruiker. | Teststrategie stap 2 |
| 6.23 | 2026-12-12 | **Automatische tests voor de app (traject 15, TO 9.29):** de hoofdroute (aanmaken, meedoen via link, storten) en de live-updates worden nu getest op een iPhone-simulator, inclusief de fout uit versie 6.14. Voor VoiceOver- en TalkBack-gebruikers: de naam van een invoerveld (bijv. "Jouw naam") wordt nog maar één keer voorgelezen; voorheen las de app eerst het label en daarna het veld. Opgelost: wie in de app via een link meedeed, zag daarna op het Overzicht € 0,00 in de pot en € 0 per deelnemer, tot hij de lijst ververste. Nu staan de bedragen er direct. Verder geen wijziging voor de gebruiker. | De fout uit 6.14 werd door geen enkele test gevangen |
| 6.22 | 2026-12-12 | **Juiste melding bij storten of betalen in een gesloten potje (TO 9.28):** op de website kreeg je bij een storting of betaling in een potje dat net gesloten was de melding dat je sessie niet herkend werd. Nu zie je "Dit potje is gesloten.", zoals in de app en zoals beschreven bij de meldingen. Daarnaast zijn de tests voor meedoen, storten, betalen, sluiten en afmelden vervangen door tests op de echte code. | Teststrategie stap 1: de nieuwe hooktest vond de afwijking |
| 6.21 | 2026-12-12 | **Potje opent weer meteen (TO 9.27):** sinds versie 6.20 kon het openen van een potje lang blijven laden (soms meer dan 30 seconden) als de live-verbinding een paar keer opnieuw verbond. Nu verschijnt het potje zodra de eerste gegevens binnen zijn; latere verversingen werken het scherm ongemerkt bij. Geldt voor web en app. | Regressie uit 6.20, gevonden door de app-test (Maestro) |
| 6.20 | 2026-12-11 | **Geen gemiste live-updates meer (TO 9.26):** gebeurde er iets in het potje vlak nadat je het opende, of terwijl je verbinding even weg was (bijvoorbeeld een betaling of afmelding van een ander), dan zag je dat pas na verversen. Nu ververst het scherm zich automatisch zodra de live-verbinding (weer) staat. Geldt voor web en app. | Gevonden via de wankele e2e-test PW-12 |
| 6.19 | 2026-12-11 | **Test voor maximum deelnemers en sluiten bij laatste afmelding (TO 9.25):** nieuwe e2e-test PW-19 borgt dat een potje maximaal 20 deelnemers heeft (afgemelde tellen mee, ook bij gelijktijdig meedoen) en dat het potje sluit zodra de laatste actieve deelnemer zich afmeldt, maar niet eerder. Geen wijziging voor de gebruiker. | Coverage-analyse 2026-12-11: beide database-triggers hadden geen test |
| 6.18 | 2026-12-11 | **Test voor de opruimjobs (TO 9.24):** nieuwe e2e-test PW-18 borgt dat een open potje na 24 uur automatisch sluit, na 7 dagen met alle gegevens verdwijnt, en dat jongere potjes ongemoeid blijven. Elke verwijderde transactie staat daarna in het controlelog. Geen wijziging voor de gebruiker. | Coverage-analyse 2026-12-11: deze jobs verwijderen data en hadden geen test |
| 6.17 | 2026-12-11 | **Test voor leesrechten (TO 9.23):** nieuwe e2e-test PW-17 borgt dat je alleen potjes kunt bekijken waaraan je meedoet, ook via de API en via live updates. Met een gedeelde link zie je vóór het meedoen alleen naam, status en deelnemersnamen, geen bedragen. PW-16 toegevoegd aan het testoverzicht (ontbrak). Geen wijziging voor de gebruiker. | Coverage-analyse 2026-12-11: de afscherming van potjes (SCHULD I9) had geen test |
| 6.16 | 2026-12-11 | **Eindafrekening bij sluiten door de laatste afmelding (TO 9.22):** sluit de laatste afmelding het potje, dan telt die deelnemer in de eindafrekening als actief en draagt hij het restant van de uitgaven. Voorheen kreeg iedereen zijn volledige inleg als bijdrage, waardoor het niet-uitgegeven saldo als schuld verscheen ("−€10,50, moet bijbetalen") terwijl het blok "Alles vereffend" zei dat niemand hoefde bij te betalen. Geldt in app en web; ook voor al gesloten potjes (de berekening gebeurt bij het tonen). §14 Levenscyclus bijgewerkt. | Bug uit TestFlight 1.0.0 (2), potje "Test 3" |
| 6.15 | 2026-12-11 | **Privacyverklaring 2.0 en Hulp en contact 2.0 (TO 9.21):** privacyverklaring aangevuld met adres en KvK, IP-adres en apparaattype van de sessie, opslag op het apparaat en cookie (web), belangenafweging, bewaartermijnen van logs, foutmeldingen en statistiek, doorgifte buiten de EU, beveiliging en alle rechten met reactietermijn. Hulppagina met veelgestelde vragen en reactietermijn van 5 werkdagen. Beide pagina's toegankelijker (navigatie, tabelkoppen, focusrand). App en webapp ongewijzigd. | AVG art. 13 volledig maken vóór indienen in de stores |
| 6.14 | 2026-12-11 | **Stortenscherm in de app weer live (TO 9.20):** opende je vanuit het potje het stortenscherm, dan kwamen daar geen live-updates binnen (bijvoorbeeld als iemand anders het potje sloot) en ontstond een foutmelding in de logging. Nu krijgt elk scherm zijn eigen live-verbinding. Geen zichtbare wijziging verder; web ongewijzigd. | Sentry-melding uit de eerste TestFlight-build |
| 6.13 | 2026-12-11 | **Eerste iOS-build en upload naar TestFlight (TO 9.19):** configuratie voor het uploaden aangepast. Geen wijziging voor de gebruiker. De eerste build heeft nog geen PostHog-analytics. | `eas submit` faalde bij eerste TestFlight-upload |
| 6.12 | 2026-12-11 | **App geregistreerd in App Store Connect (TO 9.18):** bundle ID `nl.digipotapp.app` en app-record Digipot bestaan; de iOS-identificatie is daarmee definitief. Geen wijziging voor de gebruiker. | Voorbereiding eerste iOS-build en TestFlight |
| 6.11 | 2026-12-09 | **Restpunten securityreview (traject 14, TO 9.17):** onzichtbare en richtingstekens in namen worden automatisch weggehaald in plaats van een melding te geven; foutmelding in Aanmaken (web) wordt voorgelezen en is aan het veld gekoppeld; vastgelegd dat iedereen met de deellink mag sluiten en betalen (geaccepteerd risico); health check controleert geen Edge Function meer. Flows ongewijzigd. | UX-/WCAG-review en securityreview 2026-12-09 (L2, M3) |
| 6.10 | 2026-12-09 | **E2e-tests naar aparte testdatabase (traject 13b, TO 9.15):** testruns gebruiken het project Digipot-test; vangnet stopt een run die naar productie wijst; één e2e-run tegelijk in CI. Geen wijziging voor de gebruiker; wel geen testgegevens en geen vertraging meer in productie door tests. | Securityreview 2026-12-09 (M1) |
| 6.9 | 2026-12-09 | **Namen en gelijktijdige acties (traject 13, TO 9.14):** namen zonder spaties rondom en zonder onzichtbare of richtingstekens, bezette naam ongeacht hoofdletters, gelijktijdige betalingen kunnen het saldo niet meer onder nul brengen. Twee nieuwe meldingen voor ongeldige tekens. Flows ongewijzigd. | Securityreview 2026-12-09 (M2, L1) |
| 6.8 | 2026-12-09 | **App gekoppeld aan het Expo-buildproject (TO 9.13).** Geen wijziging voor de gebruiker. | Voorbereiding publicatie |
| 6.7 | 2026-12-09 | **Apple-team vastgelegd voor publicatie (TO 9.12):** de iOS-app wordt ingediend onder het team van Capica B.V. Geen wijziging voor de gebruiker. | Voorbereiding App Store-publicatie |
| 6.6 | 2026-12-06 | **Privacyverklaring 1.1:** bewaartermijn van de anonieme gebruikers-ID toegevoegd (30 dagen, daarna verwijderd als je nergens meer deelnemer bent). Geen wijziging in de app. | AVG-transparantie (SCHULD I10) |
| 6.5 | 2026-12-06 | **Wie wat mag wijzigen (traject 12, TO 9.10):** sluiten en afmelden via de database met servertijd; afmelden alleen na storten en eenmalig; transacties definitief; vier nieuwe foutmeldingen. Geen wijziging in de flows. | Security (SCHULD I11–I13): eindafrekening was via de API te beïnvloeden |
| 6.4 | 2026-12-05 | **Potjes afschermen (traject 11, TO 9.7):** lezen alleen voor deelnemers; wie de link heeft ziet naam en deelnemers (geen bedragen) om mee te doen. Privacyverklaring hierop aangepast. Geen zichtbare wijziging in de flows. | Privacy/security (SCHULD I9, I7) |
| 6.3 | 2026-12-05 | **Store-gereed (traject 10, TO 9.6):** app-icoon en opstartscherm, merkkleur blauw in de app, privacyverklaring en supportpagina op de webversie (ook gelinkt in Instellingen), universal links / App Links voor potje-links. **Web:** nieuwe statische pagina's `/privacy` en `/support`; verder geen functionele wijziging. | Publicatie in App Store en Google Play |
| 6.2 | 2026-12-05 | **Dagelijkse kwetsbaarhedencheck (TO 9.5):** §14 Monitoring aangevuld. Geen functionele wijziging. | Wens eigenaar |
| 6.1 | 2026-12-05 | **Native app — Instellingen (traject 9, TO 9.4):** S1–S4 in de app met tandwiel op Aanmaken, Overzicht en Eindafrekening; Open/Gesloten potjes op basis van de eigen sessie; profielnaam vult Deelnemer vooraf in; tekstgrootte volgt de telefoon. **Web:** geen wijziging. | Native app (iOS/Android) |
| 6.0 | 2026-12-05 | **Native app — meedoen en transacties (traject 8, TO 9.3):** §14a uitgebreid met Deelnemer, Storten, Betaling, Afmelden, Pot sluiten en Eindafrekening in de app; verwijzingen naar de webversie uit de app verwijderd; idempotente stortingen en betalingen; voorlezen van meldingen op iOS. Besluit vastgelegd: app wordt hoofdversie, web later afgeslankt tot potje-links (na store-lancering). **Web:** geen functionele wijziging (transactieregels en snelkeuzebedragen uit `shared/`). | Native app (iOS/Android) |
| 5.9 | 2026-12-05 | **Native app — eerste versie (traject 7, TO 9.2):** nieuwe §14a. Schermen Aanmaken (volledig) en Overzicht (alleen lezen, live) in een Expo/React Native-app voor iOS en Android, te testen via Expo Go. Delen via het native deelmenu met een vaste link op digipotapp.nl; omlaag trekken om te verversen; herladen bij terugkeer naar de voorgrond. Deelnemen, storten, betalen, afmelden, sluiten, eindafrekening en instellingen volgen later; tot dan verwijst de app naar de webversie. **Web:** geen functionele wijziging (gedeelde foutclassificatie en realtime-verwerking verplaatst naar `shared/`). | Native app (iOS/Android) |
| 5.8 | 2026-12-05 | **Geen functionele wijziging (TO 9.1):** de gebruiksstatistiek (PostHog) haalt geen externe configuratie meer op. Voor gebruikers verandert niets; er verschijnt geen foutmelding meer in de browserconsole. Privacy: PostHog kan nu ook vanuit de projectinstellingen geen extra meetfuncties meer inschakelen. | Bugfix CSP-conflict |
| 5.7 | 2026-12-05 | **Geen functionele wijziging — interne herstructurering (TO 9.0):** code verdeeld over `web/` en `shared/` als voorbereiding op de native app. Schermen, flows, validaties, berekeningen en foutmeldingen zijn ongewijzigd; alle 878 unit tests en de e2e-suite borgen dit. Impact voor gebruikers: geen. | Voorbereiding native app (iOS/Android) |
| 5.6 | 2026-12-05 | **Geen functionele wijziging — dependency-beveiligingsupdates (TO 8.10):** bibliotheken bijgewerkt om bekende kwetsbaarheden te verhelpen. Schermen, flows, validaties en berekeningen zijn ongewijzigd; unit tests en e2e borgen dit. | Security (SCHULD H1) |
| 5.2 | 2026-04-26 | **Undo verwijderd:** na een betaling is er geen undo-knop meer in de toast. Toast toont alleen bevestiging. | UX |
| 5.1 | 2026-04-26 | **UX ModalTransactie:** bevestigknop groen i.p.v. rood; knoptekst toont bedrag ('Storten €X,XX' / 'Bevestig €X,XX'); bedrag-preview verwijderd. | UX-review |
| 5.0 | 2026-04-26 | **Audit laag + D21 afgelost:** `ModalDeelnemen` emoji's vervangen door Lucide-icons (Beer, TrendingUp, BarChart2). Verbindingsbanner emoji vervangen door WifiOff. Status-tekens `✓`/`!` in eindafrekening voorzien van `aria-hidden`. `role="list"` toegevoegd aan potjeslijsten. D21 afgelost: `device_id` kolom nullable; INSERT stelt geen nep-UUID meer in. | Audit lage bevindingen 2026-04-26 |
| 4.9 | 2026-04-26 | **Audit 2026-04-26 — security en toegankelijkheid:** CSP uitgebreid met PostHog-host (`https://eu.i.posthog.com`) in `connect-src` — analytics werkte niet in productie. CI-actions gecorrigeerd naar v4. `detail-sluit-knop` kleur gecorrigeerd naar `--grijs-500` (WCAG 1.4.3) en focus-ring toegevoegd (WCAG 2.4.7). Architectuurschuld D21 (`device_id` tijdelijk willekeurig UUID) gedocumenteerd in SCHULD.md. | Audit 2026-04-26 |
| 4.8 | 2026-04-26 | **Bugfix kolombreedte 'Uitgegeven':** `col width` verhoogd van 72 naar 80px — de 'N' viel af bij 11px uppercase tekst. **Pot sluiten beperkt tot actieve deelnemers:** `disabled` op Pot sluiten-knop uitgebreid met `!ikBenActief` — afgemelde deelnemers kunnen het potje niet meer sluiten. | Visuele afkapping kolomkop; logische beperking sluitrechten |
| 4.7 | 2026-04-26 | **Bugfix: ChevronLeft → ChevronRight op Afmelden-rij:** de chevron op de Afmelden-actierij wees links (←) in plaats van rechts (→). Import `ChevronLeft` verwijderd uit `PaginaOverzicht.jsx`. | Visuele typefout — inconsistent met Pot sluiten-rij |
| 4.6 | 2026-04-26 | **PostHog dekking uitgebreid:** `logMelding()` toegevoegd op 13 nieuwe plaatsen in 7 componenten/hooks. Gedekte events: validatiefouten (`fout_validatie_deelnemen`, `fout_validatie_geen_bedrag`, `fout_validatie_bedrag_te_hoog`), gebruikersblokkeringen (`fout_gebruiker_saldo_te_laag`, `fout_gebruiker_niet_actief`, `fout_gebruiker_deelnemer_ontbreekt`, `fout_gebruiker_potje_gesloten`, `fout_gebruiker_geen_deelnemer`, `fout_gebruiker_undo_niet_eigen`, `fout_gebruiker_undo_saldo_te_laag`, `fout_gebruiker_afmelden_niet_gestort`), succesevents (`succes_verbinding_hersteld`, `succes_link_gekopieerd`) en technische crash (`fout_technisch_crash`). Import `logMelding` toegevoegd aan `ModalDeelnemen`, `ModalTransactie`, `PaginaPotje`, `DeelKnop` en `ErrorBoundary`. | Volledige PostHog eventdekking op alle gebruikerspaden |
| 4.5 | 2026-04-25 | **PostHog analytics toegevoegd:** §14 Monitoring uitgebreid met PostHog (eu.i.posthog.com, EU-hosting). Logt succesacties en bekende gebruiksfouten voor frequentie-rapportages. IP-masking actief; geen persoonsprofielen. | Meldingfrequentie meetbaar maken |
| 4.4 | 2026-04-25 | **Statusmelding bij afkapping 3e decimaal (PaginaStorten):** na `beperkDecimalen()` vergelijkt de component de ruwe invoer met de afgekapte waarde. Bij afkapping toont een `role="status"`-element *"Bedragen hebben maximaal 2 decimalen."* De melding verdwijnt zodra minder dan 2 decimalen aanwezig zijn. Foutmelding (`role="alert"`) en statusmelding zijn semantisch gescheiden. | UX: stille afkapping schond Nielsen heuristiek #1 — gebruiker kreeg geen feedback |
| 4.3 | 2026-04-24 | **Cache-fix `index.html`:** `public/_headers` uitgebreid met `Cache-Control: no-cache, no-store, must-revalidate` specifiek voor `/index.html`. Browsers en Cloudflare Pages laadden na een deploy de gecachede HTML-shell met de oude JS-bundle-hash — waardoor de gebruiker een verouderde versie te zien kreeg, ook na refresh. Vite-assets zijn content-hashed en kunnen oneindig worden gecached; `index.html` zelf nooit. | Bug: stale deploy na Traject-2 |
| 4.2 | 2026-04-24 | **Traject-3: stortenscherm invoervalidatie + kleur:** letters en spaties worden gefilterd uit bedragveld (verschijnen niet); realtime foutmelding "Voer alleen cijfers in." bij niet-numerieke invoer; snelknoppen herstijld naar lichtgroen in rust, vol groen actief. | Bug: letters konden worden ingevoerd zonder feedback; UX: saai kleurschema |
| 4.1 | 2026-04-24 | **Tests gesynchroniseerd met traject-2:** UX-01/UX-02 (conditionele helptekst) vervangen door UX-03/04/05 (vaste helptekst altijd aanwezig). E2e PW-5g (uitnodigknop focusbaar), PW-5h (action-list Tab-focus), PW-6e (action-list verticale stapeling op 320px) toegevoegd. | Dekking actueel houden na overzichtscherm redesign |
| 4.0 | 2026-04-24 | **Traject-2: overzichtscherm redesign:** knopstructuur herschreven — "Vrienden uitnodigen" als dashed-border knop boven het actiegrid; Beheer-sectie omgezet van grid-2 naar action-list (volledige rijen met chevron-pijl) voor "Afmelden" en "Pot sluiten" (rood); helptekst "Iedereen kan het potje afsluiten." altijd zichtbaar (niet conditioneel); DeelKnop tekstlink-variant en "Link kopiëren" verwijderd. | UX-review traject 2 |
| 3.9 | 2026-04-24 | **Lucide-icoonmigratie:** `lucide-react` toegevoegd als dependency. Alle decoratieve emoji's in UI-componenten vervangen door Lucide SVG-icons. Iconen zijn `aria-hidden="true"`; toegankelijke naam zit op de knop. Kolomnamen deelnemerstafel gewijzigd: "In de pot" → "Gestort", "Betaald" → "Uitgegeven". Welkomsttekst "Welkom, [naam]" verwijderd uit Overzichtscherm. Potbedrag nu direct onder naam als "[bedrag] in de pot". | Consistente icoonset; betere leesbaarheid; UX-review 2026-04-24 |
| 3.8 | 2026-04-24 | **UX stortenscherm:** naam deelnemer verwijderd uit subtitel (alleen pottitel blijft); gestort-banner verwijderd; preview-kaart verwijderd; knop altijd enabled (bij klikken zonder bedrag: inline foutmelding); inline successtate op knop (`✓ €X,XX gestort`, 1,2s, daarna automatisch navigeren naar overzicht); state-toast na storten verwijderd. Terminologie geüniformeerd: 'inleggen' vervangen door 'storten' in alle UI, FO en TO. `useLocation` en state-toast-handler verwijderd uit `PaginaPotje.jsx`. | UX-review 2026-04-24 |
| 3.7 | 2026-04-23 | **Audit 2026-04-23:** `sessionStorage.`-patroon toegevoegd aan `controleer-patronen.js`; partial failure in `usePotje.js` verduidelijkt; UX-wijzigingen stortenscherm (knop toont bedrag, infoblok verwijderd) en modals gedocumenteerd. | Periodieke code-audit 2026-04-23 |
| 3.6 | 2026-04-23 | **§15 Validaties bijgewerkt — max. 2 decimalen bij bedragvelden:** invoervelden voor geldbedragen (`ModalTransactie`, `PaginaStorten` vrij bedrag) beperken invoer actief tot maximaal 2 decimalen via `beperkDecimalen()` in de `onChange`-handler. Als verdediging in de diepte weigert `valideerTransactieBedrag()` ook programmatisch ingevoerde waarden met meer dan 2 decimalen. | Gebruikers konden meer dan 2 decimalen invullen in bedragvelden, wat niet overeenkomt met een geldig eurobedrag |
| 3.5 | 2026-04-22 | **§7 Afmelden modal — bottom-sheet restyling:** titel 'Afmelden?' zonder emoji; subtekst 'Dit is onomkeerbaar. Na het afmelden:'; genummerde lijst (1–3, optioneel 4 bij laatste actieve deelnemer); oranje waarschuwingsbanner voor achtergelaten bedrag (los van de lijst); knoppen gestapeld ('Ja, meld me af' rood boven 'Annuleren' wit); drag handle + slide-up + outside-click + swipe-down. | UX-restyling conform mockup |
| 3.4 | 2026-04-22 | **§7 Pot sluiten modal — bottom-sheet restyling:** waarschuwingsicoon in roze cirkel; titel 'Pot sluiten?'; subtekst met 'onomkeerbaar' bold; rode infobanner met actief deelnemercount; knoppen gestapeld ('Ja, sluit de pot' rood boven 'Annuleren' wit); drag handle + slide-up + outside-click + swipe-down. Nieuwe prop `aantalActiefDeelnemers` doorgegeven vanuit `PaginaPotje`. | UX-restyling conform mockup |
| 1.0 | 2026-03-01 | Initieel FO opgesteld | Projectstart |
| 1.1 | 2026-04-02 | Valutakeuze verborgen; UX-verbeteringen; mobiele tabel | UX + multicurrency uitgesteld |
| 1.2 | 2026-04-03 | Scherm 404; DeelnemerDetailSheet; toast-timing; UUID-validatie; roving tabindex | Auditbevindingen |
| 1.3 | 2026-04-04 | SEC-H1 (INSERT error-check); SEC-S4 (Tikkie noopener) | Auditbevindingen 2026-04-04 |
| 1.4 | 2026-04-04 | push_subscriptions RLS gedocumenteerd | Security-audit |
| 1.5 | 2026-04-04 | Lifecycle via Cloudflare Worker gedocumenteerd | Lifecycle had geen aanroeper |
| 1.6 | 2026-04-07 | Lifecycle → Supabase Edge Functions + pg_cron; RLS SEC-PRIO2 + SEC-PRIO3 | Auditbevindingen 2026-04-07 |
| 1.7 | 2026-04-12 | §14: PGRST116 melding gedocumenteerd | Sentry-issue #17a27ebc |
| 1.8 | 2026-04-12 | §7 foutafhandeling afmelden + sluiten; §14 apparaatidentificatie aangescherpt | Code-audit 2026-04-12 |
| 1.9 | 2026-04-15 | **§14 uitgebreid:** bootstrapDeviceId gedocumenteerd als fix voor Sentry REACT-8/9; e2e-testdekking (PW-1/2/3) toegevoegd aan §14 dwarsdoorsnijdende functionaliteit | Playwright e2e-infrastructuur opgezet; 27/27 tests groen op Chromium, WebKit, Mobile Safari |
| 2.0 | 2026-04-16 | **§14 monitoring toegevoegd:** UptimeRobot, Sentry alerts, GitHub Actions health check gedocumenteerd; e2e-testoverzicht bijgewerkt naar 13 specs / 342 tests op 5 browsers | Monitoring-stack opgezet; e2e-suite uitgebreid met PW-9 t/m PW-13 |
| 2.1 | 2026-04-16 | **§14 kwaliteitswaarborg bijgewerkt:** e2e-testoverzicht gecorrigeerd naar 230 tests (227 passed, 3 skipped); CI-context toegevoegd (Chromium only in CI, 5 browsers lokaal) | E2e-tests opgenomen in GitHub Actions CI |
| 2.2 | 2026-04-16 | **§14 apparaatidentificatie aangevuld:** centrale localStorage-abstractielaag gedocumenteerd (`src/utils/storage.js`); bug-fix `main.jsx` literal string → `TEKSTGROOTTE_KEY` gedocumenteerd | Storage-abstractielaag geïntroduceerd voor onderhoudbaarheid en testbaarheid |
| 2.3 | 2026-04-17 | **Technische schuld afgelost (3 items):** E2e in CI, `berekenSaldi.js` gesplitst in vier modules (`berekenSaldi`, `berekenEindafrekening`, `berekenVereffening`, `berekenHelpers`), localStorage-abstractielaag volledig doorgevoerd | Technische schuld items 1/5/6 uit schuldenlijst |
| 2.4 | 2026-04-17 | **CSS-migratie fase 1:** utility-klassen en component-specifieke klassen toegevoegd aan `index.css` (`.flex`, `.grid-2`, `.truncate`, `.knop-icoon`, `.nav-rij`, `.kaart-header`, `.skeleton-*`, `.lege-staat`, `.saldo-display`, e.a.); dit is de eerste stap van de gefaseerde migratie van inline `style={{}}` naar CSS | Technische schuld: inline stijlen (hoog volume) — fase 1 van 10 |
| 2.5 | 2026-04-18 | **§14 zombie-preventie gedocumenteerd:** laatste afmelding sluit automatisch het potje via DB-trigger; afmeld-modal toont extra waarschuwing wanneer gebruiker de laatste actieve deelnemer is | Uit testpraktijk bleek dat een potje in zombie-toestand kon belanden (status=open zonder actieve deelnemers), onherstelbaar via de reguliere flow door RLS-policy |
| 2.7 | 2026-04-20 | **Technische schuld 3 items afgelost (A8, N4, A18):** query timeouts via `metTimeout()` op alle Supabase-calls — bij overschrijding ziet de gebruiker "Het verzoek duurde te lang. Controleer je verbinding en probeer het opnieuw."; naam-matching in Open/Gesloten potjes nu case-insensitief (profielnaam "jan" vindt deelnemer "Jan"); 42501-fouten (RLS na stabiele bootstrapDeviceId-fix) worden voortaan als bugs naar Sentry gestuurd voor monitoring. | Technische schuld audit 2026-04-20 — tweede batch |
| 2.8 | 2026-04-21 | **§16 multicurrency definitief niet geactiveerd:** valutakeuze wordt niet geïmplementeerd; potjes krijgen altijd EUR; `VALUTA_OPTIES` en UI-herstelblok verwijderd uit codebase; §16 herschreven van "uitgesteld" naar "definitief niet geactiveerd" | Definitieve beslissing multicurrency |
| 2.9 | 2026-04-21 | **§4 Overzichtscherm aangevuld:** gemiddeld resterend saldo per actieve deelnemer (`potSaldo ÷ actieveDeelnemers.length`) getoond onder het pot-saldo in de header-kaart. Verborgen bij ≤1 actieve deelnemer (niet informatief). | UX-verzoek: inzicht in gemiddeld beschikbaar saldo per persoon |
| 3.0 | 2026-04-21 | **§7 afmeld-modal uitgebreid:** extra waarschuwingsbullet getoond wanneer de deelnemer bij afmelding een bedrag van ≥ €2 achterlaat in het potje. Tekst: *"Je laat ~€XX,XX achter in het potje — dit geld ben je kwijt."* Berekening: evenredig aandeel op basis van `(eigen gestort / potTotaal) × potSaldo`. Drempel €2 voorkomt melding bij verwaarloosbare bedragen. Berekening in `berekenAchtergelatenBedrag()` in `berekenSaldi.js`. | Deelnemer was onbewust geld kwijt bij afmelding zonder waarschuwing |
| 3.1 | 2026-04-21 | **§7 Overzichtscherm — "Nodig vrienden uit" verplaatst naar Beheer-sectie:** knop stond voorheen in de header-kaart (altijd zichtbaar), maar is een eenmalige actie per potje. Verplaatst naar de Beheer-sectie onderaan, onder de afmeld- en afsluitknoppen. Header-kaart toont nu alleen naam, welkomsttekst, saldo en gemiddelde. | Header te druk; uitnodigen is een beheersactie, geen primaire actie |
| 3.2 | 2026-04-21 | **§14 audit trail (B2):** verwijderde transacties worden voortaan vastgelegd in `transacties_log` via DB-trigger `trg_log_verwijderde_transactie`. Undo en lifecycle-CASCADE zijn niet langer definitief verloren. **§14 downtime-herstel (B5):** bij REQUEST_TIMEOUT of netwerkfout op het stortenscherm of de betalingsmodal wordt het ingevoerde bedrag bewaard in sessionStorage via `formulierBuffer.js`; bij terugkeer op hetzelfde tabblad verschijnt een herstelbanner met het bewaarde bedrag. | Technische schuld B2 en B5 opgelost |
| 5.3 | 2026-04-26 | **§14 eigenaar-check op deelname (SEC-A2, Critical):** de RLS-policy `deelnemers_insert` is aangescherpt zodat een nieuwe deelnemer altijd aan de aanmakende anonieme sessie (`auth.uid()`) is gekoppeld. Functioneel gevolg: een deelname zonder geldige sessie (zeer zeldzame edge-case wanneer `bootstrapAnonAuth()` faalt door rate-limit of netwerkprobleem) wordt geweigerd met de bestaande melding *"Je sessie is niet herkend. Ververs de pagina en probeer opnieuw."* In de happy path is geen waarneembaar verschil: `bootstrapAnonAuth()` zorgt automatisch voor een sessie vóór het deelneemscherm verschijnt. Voorkomt dat een aanvaller een deelnemer kan aanmaken namens een andere gebruiker (impersonation) of zonder eigenaar (weesdeelnemer). | Security-audit 2026-04-26, Critical IDOR |
| 5.5 | 2026-05-14 | **Health check smoke test — DELETE vervangen door SELECT:** de smoke test in `health.yml` deed een DELETE na een INSERT om op te ruimen. Potjes hebben geen DELETE-grant voor `anon`/`authenticated` — by design. Na de Data API GRANT-migratie faalde de workflow daardoor met 42501. Oplossing: DELETE verwijderd; SELECT teruggelezen als lees-verificatie. Testpotjes krijgen naam `__healthcheck__` en worden dagelijks om 03:30 UTC opgeruimd via `internal.verwijder_healthcheck_potjes()` (pg_cron). §14 monitoring bijgewerkt. | Health check #30 faalde na Data API GRANT-migratie |
| 5.4 | 2026-04-27 | **§14 migratie-infrastructuur gesynchroniseerd (SEC-A3):** geen functionele wijziging voor eindgebruikers. De migratiebestanden in de repository zijn nu gesynchroniseerd met de live database-state. Twee consoliderende migraties toegevoegd (`is_mijn_deelnemer` functie + volledige Fase 4 RLS-policy-set). Vier verouderde migraties gemarkeerd als obsolete. `supabase/migrations/README.md` herschreven. Relevant voor ontwikkelaars die een fresh DB-rebuild doen (dev-branch, disaster recovery). | Security-audit 2026-04-27, SEC-A3 |
