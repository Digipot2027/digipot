# 0001 — Besluiten vastleggen in ADR's

- **Status:** Aangenomen
- **Datum:** 2026-12-12
- **Besloten door:** eigenaar

## Context

Belangrijke keuzes (structuur van de repo, wat de website wel en niet doet, welke risico's geaccepteerd zijn) stonden verspreid over FO, TO, SCHULD, PR-beschrijvingen en chats. Wie later instapt, ziet wél wat er gebouwd is, maar niet waarom, en ook niet wanneer een keuze opnieuw bekeken moet worden.

## Besluit

Elk besluit dat de architectuur, beveiliging, werkwijze of het productbereik raakt, krijgt een korte ADR in `docs/adr/`. Het detail blijft in FO/TO/SCHULD; de ADR geeft de reden en het moment om te herzien.

## Overwogen alternatieven

- Alleen FO/TO: daar staat het *wat*, maar het *waarom* raakt verstopt in de wijzigingslog.
- GitHub-issues of -discussies: niet versiebeheerd met de code, en gesloten issues verdwijnen uit beeld.

## Gevolgen

Een PR die zo'n besluit invoert of wijzigt, voegt een ADR toe of past de status van een bestaande aan.

## Herzien als

Het aantal ADR's onoverzichtelijk wordt, of een ander hulpmiddel de rol overneemt.
