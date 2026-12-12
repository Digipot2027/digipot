# 0010 — Coverage-gate per pakket

- **Status:** Aangenomen
- **Datum:** 2026-12-12 (PR #121)
- **Besloten door:** eigenaar
- **Zie ook:** TO §18 *Coverage-gate*, TO 9.30

## Context

Testdekking werd gemeten maar niet bewaakt. De gedeelde geldlogica raakt web én app; een ongeteste wijziging daar raakt elke gebruiker.

## Besluit

CI faalt als de dekking onder de drempel van een pakket zakt:

- `shared/`: 100% regels en functies (99% statements en branches, met gemotiveerde uitzonderingen).
- `web/` en `app/`: *niet dalen*. De drempel is de gemeten stand; wie de dekking verhoogt, verhoogt in dezelfde PR de drempel.

## Overwogen alternatieven

- Eén absolute drempel voor alles: zet aan tot tests die regels raken zonder gedrag te controleren, vooral in schermcode die al door e2e gedekt is.
- Geen drempel: dekking zakt ongemerkt.

## Gevolgen

Een laag percentage voor `app/` betekent niet dat de code ongetest is: schermen worden door Maestro getest, wat de drempel niet meet.

## Herzien als

Schermtests in de app wel met unit tests mogelijk worden, of de drempel aantoonbaar tot zinloze tests leidt.
