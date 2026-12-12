# 0006 — E2e-tests alleen tegen de testdatabase Digipot-test

- **Status:** Aangenomen
- **Datum:** 2026-12-09 (securityreview M1, traject 13b)
- **Besloten door:** eigenaar
- **Zie ook:** TO §18 *Testdatabase*, CLAUDE.md, PR #106

## Context

De e2e-tests draaiden tegen de productiedatabase. Gevolg: tientallen testgebruikers en testpotjes in productie, en twee gelijktijdige testruns maakten productie merkbaar trager.

## Besluit

Alle e2e-tests (Playwright én Maestro) draaien tegen een apart Supabase-project, *Digipot-test*, nooit tegen productie. Een vangnet stopt elke run waarvan de database-host niet exact die van Digipot-test is (allowlist). Nieuwe migraties gaan eerst naar Digipot-test, daarna naar productie.

## Overwogen alternatieven

- Lokale Supabase (Docker) in CI: dichter bij een schone testomgeving, maar zwaarder en trager in CI en lokaal; Realtime en cronjobs wijken af.
- Supabase-branches: betaald.

## Gevolgen

- Twee schema's die gelijk moeten blijven; een vergeten migratie op Digipot-test betekent testen tegen een verouderd schema. Nog geen automatische controle (zie SCHULD).
- Eén e2e-run tegelijk per testsuite (concurrency-groep), omdat runs elkaars testdata opruimen.
- De productie-service-sleutel staat niet meer in GitHub; alleen de deploy en de health check gebruiken productiewaarden.

## Herzien als

Supabase gratis branches aanbiedt, of de schema's vaker uit elkaar lopen dan handmatig bij te houden is.
