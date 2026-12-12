# Digipot

Groepsuitgaven bijhouden en eerlijk verdelen — zonder account, zonder gedoe.

## Wat is het?

Digipot is een Nederlandse webapp waarmee groepen gezamenlijke uitgaven kunnen bijhouden. Deelnemers storten geld in een gedeeld potje, registreren betalingen, en krijgen bij afsluiting een eerlijke eindafrekening met wie wie nog wat verschuldigd is.

Geen account nodig. Toegang via een gedeelde link. Apparaatidentificatie via een UUID in localStorage.

## Stack

| Onderdeel | Technologie |
|---|---|
| Frontend | React 19 + Vite 8 |
| Backend | Supabase (PostgreSQL 17 + Realtime) |
| Routing | React Router 7 |
| Foutlogging | Sentry |
| Tests (unit) | Vitest + @testing-library/react |
| Tests (e2e) | Playwright |
| Deployment | Cloudflare Pages |
| CI | GitHub Actions |

## Repository-structuur

npm-workspaces monorepo:

| Map | Pakket | Inhoud |
|---|---|---|
| `web/` | `@digipot/web` | React/Vite webapp (Cloudflare Pages) |
| `shared/` | `@digipot/shared` | Platformonafhankelijke logica: berekeningen, validatie, formattering, foutvertaling — gedeeld door web en (straks) de native app |

Alle commando's hieronder draai je vanuit de **root**. `.env.local` staat ook in de root.

## Lokaal draaien

```bash
npm install
cp .env.example .env.local   # vul VITE_SUPABASE_URL en VITE_SUPABASE_ANON_KEY in
npm run dev
```

## Tests

```bash
npm run test:run        # unit tests (Vitest) — shared/ + web/
npm run e2e:chromium    # e2e tests (Playwright, Chromium)
npm run lint            # ESLint
```

## Documentatie

- `docs/FO.md` — Functioneel Ontwerp (gebruikersflows, schermen, validaties)
- `docs/TO.md` — Technisch Ontwerp (architectuur, datamodel, security, testen)
- `docs/adr/` — Besluitenlog (ADR's): waarom iets zo gebouwd is en wanneer we het herzien
- `docs/RELEASE.md` — Release-checklist per app-build
- `CHANGELOG.md` — Wat er in elke app-build zit (versie, buildnummer, commit)
- `docs/STORE.md` — Eenmalige inrichting App Store en Google Play
- `docs/SCHULD.md` — Technische schuld en geaccepteerde risico's

## Git hooks (eenmalige installatie)

Dit project heeft twee git hooks die lokaal geïnstalleerd moeten worden:

```bash
cp scripts/pre-commit-hook.sh .git/hooks/pre-commit
cp scripts/pre-push-hook.sh .git/hooks/pre-push
chmod +x .git/hooks/pre-commit .git/hooks/pre-push
```

**pre-commit** — toont alle gewijzigde maar niet-gestagede bestanden vóór elke commit. Blokkeert niet, maar waarschuwt als je iets bent vergeten te stagen.

**pre-push** — blokkeert een push naar `main` als lint, unit tests of e2e-tests niet recent en groen zijn.

### Commit workflow

Vóór elke commit:

```bash
git status                  # zie wat gewijzigd is
git diff --stat             # zie welke bestanden geraakt zijn
git add .                   # stage alles, of benoem bestanden expliciet
git commit -m "..."
```

Nooit committen zonder eerst `git status` te hebben gezien — zo voorkom je dat gewijzigde bestanden achterblijven.

## Ontwikkelworkflow

`main` is de enige vaste branch en de productiebranch. Elke wijziging gaat via een feature branch en een Pull Request naar `main`:

```
feat/traject-N-korte-omschrijving
  ↓ PR naar main   (Unit tests + E2e tests moeten groen zijn)
main → Cloudflare Pages deploy
```

```bash
git checkout main && git pull
git checkout -b feat/traject-N-korte-omschrijving
```

`main` is beschermd met de ruleset `main-protection`: alleen via PR, verplichte checks, geen force push, en niemand kan de regels omzeilen (zie TO §19). Open werk staat als GitHub Issue op het Project-bord "Digipot beheer".

## Licentie

Privéproject. Niet bedoeld voor publieke distributie.
