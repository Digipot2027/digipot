# 0008 — `main` alleen via pull request, niemand omzeilt

- **Status:** Aangenomen
- **Datum:** 2026-12-12
- **Besloten door:** eigenaar
- **Zie ook:** TO 9.39, CLAUDE.md *Git-workflow*, PR #139

## Context

De ruleset op `main` dwong de checks *Unit tests* en *E2e tests (Chromium)* af, maar de beheerdersrol mocht alles omzeilen, en er was geen regel die een pull request verplichtte. Een push of merge met rode CI was dus mogelijk, ook door Claude met beheerdersrechten.

## Besluit

- Elke wijziging op `main` gaat via een pull request; directe pushes zijn geblokkeerd.
- Verplichte checks: *Unit tests* en *E2e tests (Chromium)*.
- Niemand staat op de bypass-lijst, ook de eigenaar niet.
- Claude maakt branches en PR's; **alleen de eigenaar merget**.
- Geen verplichte review (0 goedkeuringen), omdat er nog geen tweede vaste reviewer is.

## Overwogen alternatieven

- Bypass voor de eigenaar houden: handig in noodgevallen, maar dan geldt de regel in de praktijk niet.
- Eén verplichte goedkeuring: pas zinvol als er een tweede vaste reviewer is.

## Gevolgen

- Een rode CI blokkeert ook een spoedfix. Noodprocedure: de ruleset tijdelijk op *Disabled* zetten (alleen de eigenaar kan dat), fixen, en direct weer aanzetten.
- Releases worden altijd vanaf een gemergede `main`-commit gebouwd ([RELEASE.md](../RELEASE.md)).

## Herzien als

Er een tweede vaste ontwikkelaar of reviewer bijkomt (dan: 1 verplichte goedkeuring), of de Maestro-check stabiel genoeg is om verplicht te worden.
