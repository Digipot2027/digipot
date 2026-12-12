# 0003 — Echte native app met Expo, geen web-wrapper

- **Status:** Aangenomen
- **Datum:** 2026-12-05 (traject 7)
- **Besloten door:** eigenaar
- **Zie ook:** FO §14a, TO §3a, STORE.md

## Context

Digipot moet in de Apple App Store en Google Play. Apple weigert apps die alleen een website in een omhulsel zijn (richtlijn 4.2, minimale functionaliteit).

## Besluit

Een native app met Expo / React Native voor iOS en Android, met eigen schermen en native functies: deelmenu, opslag van de sessie in Keychain/Keystore, live-updates, pull-to-refresh, VoiceOver en Dynamic Type, universal links. Bundle ID en package: `nl.digipotapp.app` (permanent na registratie).

## Overwogen alternatieven

- Web-wrapper (WebView, Capacitor met de bestaande site): snelst, maar groot risico op afwijzing onder 4.2 en geen echte native ervaring.
- Twee volledig native apps (Swift en Kotlin): dubbel werk en geen gedeelde logica met de website.

## Gevolgen

- Builds en uploads via EAS (Expo); zie [RELEASE.md](../RELEASE.md).
- Schermen worden niet met unit tests gedekt (React Native-runtime nodig) maar met Maestro (ADR 0009).

## Herzien als

Expo een benodigde native functie niet ondersteunt, of de onderhoudslast van Expo-SDK-upgrades te hoog wordt.
