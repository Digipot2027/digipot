# 0004 — App is de hoofdversie; website wordt een afgeslankte gastversie

- **Status:** Aangenomen, nog niet uitgevoerd
- **Datum:** 2026-12-05 (*optie 2*)
- **Besloten door:** eigenaar
- **Zie ook:** FO §14a *Doel en positionering*

## Context

Met een native app zijn er twee volledige clients. Twee volledige versies onderhouden kost dubbel ontwerp, test- en reviewwerk. Tegelijk moet iemand die een link krijgt en de app niet heeft, toch kunnen meedoen.

## Besluit

De app wordt de hoofdversie. De website wordt een gastversie voor genodigden zonder app: alles onder een potje-link (meedoen, storten, Overzicht met betaling, afmelden en sluiten, Eindafrekening). Een potje **aanmaken** en de **Instellingen** (Open potjes, Gesloten potjes, Profiel) verdwijnen van de website; `/` wordt een downloadpagina.

## Overwogen alternatieven

- Website en app gelijkwaardig houden: dubbel onderhoud zonder duidelijke meerwaarde.
- Website helemaal weg: dan kan een genodigde zonder app niet meedoen; drempel te hoog.

## Gevolgen

- **Uitvoering pas nadat de app in de stores staat.** Tot die tijd heeft de website nog alle functies, omdat gedeelde links naar de website gaan en er nog geen app te downloaden is. Stand 2026-12-12: nog niet uitgevoerd (`web/src/App.jsx` heeft nog de routes `/` en `/instellingen/*`).
- Nieuwe functies komen eerst (of alleen) in de app.
- Universal links (`https://digipotapp.nl/potje/...` opent de app) hangen af van het koppelen van het domein (SCHULD I2).

## Herzien als

De app niet in de stores komt, of blijkt dat veel gebruikers potjes via de website willen aanmaken.
