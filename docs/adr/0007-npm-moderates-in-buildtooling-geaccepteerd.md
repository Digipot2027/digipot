# 0007 — Moderate npm-meldingen in buildtooling geaccepteerd

- **Status:** Aangenomen (geaccepteerd risico)
- **Datum:** 2026-12-05, bevestigd in de securityreview van 2026-12-09 (L5)
- **Besloten door:** eigenaar
- **Zie ook:** SCHULD I4, TO §19 *Dagelijkse kwetsbaarhedencheck*

## Context

Sinds `app/` erbij kwam meldt `npm audit` enkele moderate kwetsbaarheden (o.a. `minimatch`/`glob`) via de buildtooling van Expo en Sentry. Ze zitten niet in de app of de website die gebruikers draaien. `npm audit fix --force` zou Expo terugzetten naar een oude SDK.

## Besluit

Moderate en low meldingen in buildtooling accepteren. High en critical blijven blokkerend: CI faalt bij `--audit-level=high` en de dagelijkse controle (`beveiliging.yml`) faalt en stuurt een e-mail.

## Overwogen alternatieven

- `npm audit fix --force`: breekt de app (Expo-downgrade).
- `overrides` per pakket: kan tooling breken die een oudere major verwacht; onderhoud bij elke SDK-update.

## Gevolgen

De auditteller staat niet op nul. Wie nieuwe moderates ziet, beoordeelt of ze in de bundel terechtkomen; zo ja, dan geldt dit besluit niet.

## Herzien als

Bij elke Expo-SDK-update, als een melding high of critical wordt, of als een kwetsbaar pakket in de app- of webbundel terechtkomt.
