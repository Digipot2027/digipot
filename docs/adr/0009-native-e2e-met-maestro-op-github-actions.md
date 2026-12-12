# 0009 — Native e2e met Maestro op GitHub Actions

- **Status:** Aangenomen
- **Datum:** 2026-12-11 (traject 15)
- **Besloten door:** eigenaar
- **Zie ook:** TO §18 *App-e2e (Maestro)*, PR #112

## Context

Een fout in de app (Sentry DIGIPOT-APP-1) kwam niet uit de tests naar boven: unit tests mocken Supabase en de Playwright-e2e test alleen de website. De app-schermen hadden geen automatische end-to-endtest.

## Besluit

Maestro (open source) op een macOS-runner van GitHub Actions met een iOS-simulator, tegen Digipot-test (ADR 0006), zonder Sentry en PostHog in de testbuild. Alleen iOS; Android later. De check is eerst informatief en wordt pas na ongeveer twee weken stabiel draaien verplicht voor merge.

## Overwogen alternatieven

- EAS Workflows: betaald abonnement plus kosten per build en testjob.
- Maestro Cloud: circa $250 per toestel per maand.

## Gevolgen

- Gratis zolang de repo **publiek** is. Wordt de repo privé, dan kosten macOS-minuten circa $2 per run. Neem dit mee in een besluit over publiek of privé.
- Een run duurt 25 tot 40 minuten; daarom draait hij alleen bij wijzigingen in `app/`, `shared/` of de lockfile.

## Herzien als

De repo privé wordt, Android erbij komt, of de runs langdurig instabiel zijn.
