# Besluitenlog (ADR's) — Digipot

Een ADR (*Architecture Decision Record*) legt één besluit vast: wat er besloten is, waarom, en wanneer we het opnieuw bekijken. Zo hoeft niemand later uit chats of PR's te reconstrueren waarom iets zo is.

## Overzicht

| Nr | Besluit | Datum | Status |
|---|---|---|---|
| [0001](0001-besluiten-vastleggen-in-adrs.md) | Besluiten vastleggen in ADR's | 2026-12-12 | Aangenomen |
| [0002](0002-een-repo-voor-web-app-en-shared.md) | Eén repo met `web/`, `app/` en `shared/` | 2026-12-05 | Aangenomen |
| [0003](0003-echte-native-app-met-expo.md) | Echte native app met Expo, geen web-wrapper | 2026-12-05 | Aangenomen |
| [0004](0004-app-hoofdversie-website-gastversie.md) | App is de hoofdversie; website wordt een afgeslankte gastversie | 2026-12-05 | Aangenomen, nog niet uitgevoerd |
| [0005](0005-deellink-zonder-rollen.md) | Deellink zonder rollen (securityreview M3) | 2026-12-09 | Aangenomen (geaccepteerd risico) |
| [0006](0006-e2e-alleen-tegen-testdatabase.md) | E2e-tests alleen tegen de testdatabase Digipot-test | 2026-12-09 | Aangenomen |
| [0007](0007-npm-moderates-in-buildtooling-geaccepteerd.md) | Moderate npm-meldingen in buildtooling geaccepteerd | 2026-12-05 | Aangenomen (geaccepteerd risico) |
| [0008](0008-main-alleen-via-pull-request.md) | `main` alleen via pull request, niemand omzeilt | 2026-12-12 | Aangenomen |
| [0009](0009-native-e2e-met-maestro-op-github-actions.md) | Native e2e met Maestro op GitHub Actions | 2026-12-11 | Aangenomen |
| [0010](0010-coverage-gate-per-pakket.md) | Coverage-gate per pakket | 2026-12-12 | Aangenomen |

## Werkwijze

- Nieuw besluit: kopieer [sjabloon.md](sjabloon.md) naar `NNNN-korte-titel.md` (volgend nummer, kleine letters, koppeltekens) en voeg een regel toe aan de tabel hierboven. Via een PR, zoals elke wijziging.
- Een ADR wordt niet herschreven als het besluit verandert. Zet de status op *Vervangen door NNNN* en schrijf een nieuwe ADR. Kleine aanvullingen (uitvoering, verwijzing) mogen onder *Gevolgen* met datum.
- Statussen: *Voorgesteld*, *Aangenomen*, *Aangenomen (geaccepteerd risico)*, *Vervangen door NNNN*, *Vervallen*.
- Besluiten die al in FO, TO of SCHULD staan, verwijzen daarheen; de ADR is de korte samenvatting met de reden, het detail blijft in FO/TO.
- Geen persoonsgegevens, e-mailadressen, sleutels of gebruikscijfers: deze repo is publiek.
- ADR 0002 t/m 0010 zijn op 2026-12-12 achteraf vastgelegd uit FO, TO, SCHULD en PR's. Waar de overwogen alternatieven daar niet stonden, zijn ze gereconstrueerd; corrigeer ze als het anders gelopen is.
