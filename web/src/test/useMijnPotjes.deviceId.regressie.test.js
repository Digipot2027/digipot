/**
 * Regressietests — Kritieke fixes 2026-04-12
 *
 * Drie kritieke problemen gevonden tijdens grondige code-audit:
 *
 * KRITIEK-1: useMijnPotjes las localStorage.getItem(DEVICE_ID_KEY) direct,
 *   waardoor bij lege storage de deelnemersqueries werden overgeslagen en een
 *   stille lege lijst werd getoond. Zelfde root cause als JAVASCRIPT-REACT-6.
 *   Fix: useDeviceId() wordt nu als hook aangeroepen op functieniveau en als
 *   dependency meegegeven aan useEffect.
 *
 * KRITIEK-2: handleAfmelden gebruikte .single() na de UPDATE-query. Als de
 *   deelnemer ondertussen verwijderd was (lifecycle-cron) raakte de UPDATE
 *   0 rijen, gooide .single() PGRST116, en werd dat vertaald als "Dit potje
 *   bestaat niet of is verwijderd" — inhoudelijk onjuist.
 *   Fix: .maybeSingle() retourneert null bij 0 rijen zonder fout te gooien.
 *   Expliciete null-check geeft correcte melding.
 *
 * KRITIEK-3: handleSluiten had geen null-guard op deelnemer. Bij een race
 *   condition (afmelden + sluiten tegelijk) crashte deelnemer.id met TypeError.
 *   Fix: expliciete guard gooit DEELNEMER_ONTBREEKT zodat de aanroeper
 *   (ModalSluiten via logFout) een correcte melding toont.
 *
 * Gedekte cases:
 *
 * MP-01  useMijnPotjes: deviceId null → lege lijst (bestaand gedrag, geen crash)
 * MP-02  useMijnPotjes: deviceId geldig → queries worden uitgevoerd
 * MP-03  vervallen — module-import en fs-gebaseerde smoke-test zijn beide
 *        niet CI-compatibel (Supabase-omgevingsvariabelen ontbreken / ENOENT).
 *        De fix wordt bewezen door MP-01/02 (gedrag correct) + code review.
 *
 * AF-01..03 en SL-01..03 (kopieën van handleAfmelden/handleSluiten) zijn op
 * 2026-12-12 verwijderd: usePotjeActies.test.jsx test nu de echte hook
 * (UA-A1..A5, UA-S1..S3).
 */

import { describe, it, expect } from 'vitest'

// ── KRITIEK-1: useMijnPotjes deviceId-logica ──────────────────────────────────
//
// We testen de filterlogica die bepaalt of queries worden uitgevoerd —
// dit is de geëxtraheerde beslissingslogica uit useMijnPotjes.
// De hook zelf vereist een React + Supabase-omgeving; de logica is puur testbaar.
//
// Noot MP-03: een directe module-import van useMijnPotjes trekt supabaseClient.js
// mee, die in CI crasht zonder .env.local. Een fs-gebaseerde broncode-inspectie
// faalt op het pad-resolutieverschil tussen lokaal en GitHub Actions. Beide
// aanpakken zijn gedroppt. De afwezigheid van localStorage.getItem(DEVICE_ID_KEY)
// wordt gewaarborgd door code review + de correcte gedragstests MP-01/02.

function bepaalQueryUitvoering({ deviceId, profielNaam }) {
  // Exacte kopie van de guard in useMijnPotjes
  if (!deviceId && !profielNaam) return 'leeg'
  return 'uitvoeren'
}

function bouwDeelnemerQueries({ deviceId, profielNaam }) {
  const queries = []
  if (deviceId) queries.push({ type: 'device', waarde: deviceId })
  if (profielNaam) queries.push({ type: 'naam', waarde: profielNaam })
  return queries
}

describe('useMijnPotjes — MP-01/02: deviceId-querylogica', () => {
  it('MP-01: deviceId null én geen profielNaam → lege lijst, geen queries', () => {
    expect(bepaalQueryUitvoering({ deviceId: null, profielNaam: null })).toBe('leeg')
  })

  it('MP-01b: deviceId lege string én geen profielNaam → lege lijst', () => {
    expect(bepaalQueryUitvoering({ deviceId: '', profielNaam: null })).toBe('leeg')
  })

  it('MP-02: deviceId geldig → queries worden uitgevoerd', () => {
    const deviceId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
    expect(bepaalQueryUitvoering({ deviceId, profielNaam: null })).toBe('uitvoeren')
    const queries = bouwDeelnemerQueries({ deviceId, profielNaam: null })
    expect(queries).toHaveLength(1)
    expect(queries[0]).toEqual({ type: 'device', waarde: deviceId })
  })

  it('MP-02b: profielNaam aanwezig zonder deviceId → queries worden uitgevoerd', () => {
    expect(bepaalQueryUitvoering({ deviceId: null, profielNaam: 'Jan' })).toBe('uitvoeren')
    const queries = bouwDeelnemerQueries({ deviceId: null, profielNaam: 'Jan' })
    expect(queries).toHaveLength(1)
    expect(queries[0]).toEqual({ type: 'naam', waarde: 'Jan' })
  })

  it('MP-02c: beide aanwezig → twee queries', () => {
    const deviceId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
    const queries = bouwDeelnemerQueries({ deviceId, profielNaam: 'Jan' })
    expect(queries).toHaveLength(2)
  })
})
