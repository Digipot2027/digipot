# 0002 — Eén repo met `web/`, `app/` en `shared/`

- **Status:** Aangenomen
- **Datum:** 2026-12-05 (traject 4)
- **Besloten door:** eigenaar
- **Zie ook:** TO §3, TO 9.0, CLAUDE.md *Repository-structuur*

## Context

Naast de website kwam een native app. Beide moeten exact dezelfde regels volgen: saldo- en eindafrekeningsberekening, validaties, foutmeldingen. Twee kopieën van die logica lopen gegarandeerd uit elkaar.

## Besluit

Eén repository als npm-workspaces-monorepo: `web/` (React/Vite), `app/` (Expo/React Native) en `shared/` (platformonafhankelijke logica). Reken-, validatie- en foutlogica staat alleen in `shared/` en wordt nooit gekopieerd. `shared/` bevat geen browser-, React-, Supabase-, Sentry- of PostHog-code; ESLint dwingt dit af.

## Overwogen alternatieven

- Aparte repo's met een gepubliceerd npm-pakket voor de gedeelde logica: meer beheer (versies, publiceren) voor een team van twee.
- Logica kopiëren naar de app: uitgesloten, juist de geldlogica moet op beide platforms identiek zijn.

## Gevolgen

- Eén PR kan web, app en logica tegelijk wijzigen en wordt in één CI-run getest.
- `shared/` moet 100% gedekt blijven (ADR 0010), want een fout raakt beide clients.
- React-versie in web en app moet gelijk blijven aan wat de Expo SDK voorschrijft; samen ophogen.

## Herzien als

De app en de website functioneel zo ver uit elkaar groeien dat ze weinig delen, of een team eigen releasecycli per client nodig heeft.
