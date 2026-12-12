# 0005 — Deellink zonder rollen (securityreview M3)

- **Status:** Aangenomen (geaccepteerd risico)
- **Datum:** 2026-12-09
- **Besloten door:** eigenaar
- **Zie ook:** FO §14a *Wie mag wat met de deellink* (6.11), TO §3a, SCHULD J3

## Context

De securityreview van 9 december (bevinding M3) wees erop dat de deellink een toegangssleutel zonder rollen is: wie de link heeft, kan meedoen; elke actieve deelnemer kan het potje sluiten en betalingen registreren tot het volledige potsaldo.

## Besluit

Zo laten. Er komt geen aparte rol voor de maker.

## Overwogen alternatieven

- Alleen de maker mag sluiten: veiliger, maar maakt de app ingewikkelder en blokkeert de groep als de maker weg is.
- Betalingen begrenzen op de eigen inleg: past niet bij hoe een potje in de kroeg werkt (wie aan de bar staat, betaalt voor de groep).

## Gevolgen

- Risico: iemand in de groep sluit het potje te vroeg of registreert een onjuiste betaling. Beperkt doordat de link alleen naar bekenden gaat en alle acties op naam zichtbaar zijn.
- De database blijft de grens bewaken: betalingen nooit boven het potsaldo (V2), sluiten alleen via RPC `sluit_potje` door een actieve deelnemer.

## Herzien als

De app gebruikt wordt buiten vriendengroepen (verenigingen, openbare links) of er meldingen van misbruik komen. Richting dan: alleen de maker mag sluiten.
