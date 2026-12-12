# Release-checklist — Digipot-app

**Versie:** 1.0 — 2026-12-12

Doorloop deze lijst bij elke app-build die naar TestFlight (of later Google Play) gaat. Eenmalige store-inrichting staat in [STORE.md](STORE.md) §1; deze lijst is voor elke build daarna. Resultaat van elke build: een nieuwe kop in [CHANGELOG.md](../CHANGELOG.md).

---

## 1. Vóór de build

1. **Alles staat op `main`.** Geen open PR die in deze build moet; elke PR is via de ruleset gemerged ([ADR 0008](adr/0008-main-alleen-via-pull-request.md)).
2. **CI op de laatste `main`-commit is groen:** *Unit tests*, *E2e tests (Chromium)* én de app-e2e (Maestro). De Maestro-check is nog niet verplicht voor merge, dus kijk hem hier zelf na. Rood of overgeslagen = niet bouwen.
3. **Database:** staat er een nieuwe migratie in deze build, dan is hij eerst op Digipot-test en daarna op productie toegepast ([ADR 0006](adr/0006-e2e-alleen-tegen-testdatabase.md)). De app praat met productie; een ontbrekende migratie breekt de build voor iedereen.
4. **FO en TO** zijn bijgewerkt voor elke wijziging in de build (projectregel).
5. **CHANGELOG voorbereiden:** zet alles onder *[Niet gebouwd]* klaar, in gebruikerstaal. Kijk met `git log --oneline <vorige build-commit>..main -- app shared package-lock.json` welke wijzigingen de app raken.
6. **Versie:** alleen bij een nieuwe store-release `version` in `app/app.config.js` ophogen (via een PR). Het buildnummer niet zelf aanpassen: EAS telt op.

## 2. Bouwen (op de iMac)

7. Schone checkout van `main`: `git switch main && git pull && git status` moet *nothing to commit, working tree clean* tonen. Noteer de commit: `git rev-parse --short HEAD`.
8. In `app/`: `npx eas-cli@latest build -p ios --profile production`. (`eas` staat niet globaal; gebruik altijd `npx eas-cli@latest`.)
9. Noteer uit de EAS-uitvoer: **versie**, **buildnummer** en of de commit gelijk is aan stap 7. Wijkt de commit af of meldt EAS uncommitted changes: build niet uploaden.

## 3. Uploaden en testen

10. Uploaden naar App Store Connect: `npx eas-cli@latest submit -p ios --latest`, of het `.ipa` via Transporter zolang `eas submit` geen API-sleutel heeft (STORE.md stap 7).
11. TestFlight: koppel de build aan de interne groep. Een interne groep altijd **zonder** *Enable automatic distribution*, anders worden EAS-builds geblokkeerd.
12. Doorloop de testlijst in STORE.md §5 op een echt toestel. Iets mis: melden, fix via PR, nieuwe build (terug naar stap 1).
13. **Sentry** (`digipot-app`): na de eerste sessie controleren dat de release van deze build bestaat en dat stacktraces leesbaar zijn (sourcemaps). Bij build 1 werden de sourcemaps niet toegepast; nakijken tot dit werkt.

## 4. Vastleggen

14. **CHANGELOG.md:** nieuwe kop `## <versie> (<buildnummer>) — <datum>` met commit, kanaal en vorige build; verplaats de regels uit *[Niet gebouwd]*. Via een PR, zoals elke wijziging.
15. *(Aanbevolen)* Tag de commit: `git tag app-<versie>+<buildnummer> <commit>` en `git push origin app-<versie>+<buildnummer>`. Dan wijst `git log app-1.0.0+3..main` direct aan wat er sinds een build veranderde.
16. Indienen voor Apple-review (beta of App Store): noteer het in CHANGELOG bij *Kanaal*.

## 5. Wat hier niet in hoort

- Geen sleutels, wachtwoorden, `.p8`-bestanden of e-mailadressen in CHANGELOG, tags of PR's: de repo is publiek.
- Geen gebruikscijfers of Sentry-gebeurtenissen met persoonsgegevens; een issuenummer (bijv. `DIGIPOT-APP-1`) is genoeg.
- Android: deze lijst geldt dan ook (stap 8 met `-p android`, stap 10 via de Play Console). Aanvullen zodra het Google Play-account bestaat.
