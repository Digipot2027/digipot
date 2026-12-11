/**
 * e2e/pw18-opruimjobs.spec.js — PW-18: opruimjobs en log-trigger
 *
 * Doel: borgen dat de pg_cron-jobs precies de juiste potjes sluiten en
 * verwijderen, en dat elke verwijderde transactie in transacties_log belandt.
 * Deze functies verwijderen echte data en hadden geen enkele test
 * (coverage-analyse 2026-12-11).
 *
 * Opzet: testpotjes worden via de service-client "verouderd" door
 * aangemaakt_op terug te zetten. Daarna roept de test de functie aan die
 * pg_cron ook aanroept. Elke test heeft een potje net binnen en net buiten de
 * grens: alleen het oude potje mag geraakt worden.
 *
 * Let op: de functies werken op de hele testdatabase, precies zoals de cronjob
 * (elke 15 minuten / dagelijks 03:00). De tests controleren daarom alleen de
 * eigen testpotjes en niet het aantal dat de functie teruggeeft: de cronjob kan
 * tussendoor hetzelfde werk al gedaan hebben.
 *
 * Moeten gelden:
 *   T18-S1  lifecycle_sluit_verlopen_potjes: open potje > 24 uur → gesloten door het systeem
 *   T18-S2  … potje < 24 uur blijft open; al gesloten potje houdt zijn sluitgegevens
 *   T18-V1  lifecycle_verwijder_oude_potjes: potje > 7 dagen weg, met deelnemers en transacties
 *   T18-V2  … potje < 7 dagen blijft staan, met alles erin
 *   T18-L1  log-trigger: verwijderde transactie staat in transacties_log met alle velden
 *   T18-L2  log-trigger: ook transacties die via de opruimjob (cascade) verdwijnen worden gelogd
 *
 * Niet in deze spec: internal.verwijder_oude_transactielog en
 * internal.verwijder_oude_anonieme_gebruikers. Die zijn bewust niet aanroepbaar
 * via de Data API, ook niet met de service-sleutel (PW-17 T17-H1). Testen
 * vraagt een directe databaseverbinding; zie TO §18.
 */

import { test, expect } from './fixtures.js'
import {
  maakSupabaseClient, maakServiceClient, maakTestPotje, maakDeelnemer,
  maakTransactie, verwijderTestPotje, nieuweTestDeviceId,
} from './helpers.js'

const UUR = 60 * 60 * 1000
const DAG = 24 * UUR

/** Tijdstip `ms` geleden als ISO-string. */
function geleden(ms) {
  return new Date(Date.now() - ms).toISOString()
}

test.describe('PW-18: opruimjobs en log-trigger', () => {
  let service, potjes

  test.beforeEach(() => {
    service = maakServiceClient()
    potjes = []
  })

  test.afterEach(async () => {
    for (const id of potjes) await verwijderTestPotje(null, id)
  })

  /** Testpotje met één deelnemer en één storting, aangemaakt `leeftijdMs` geleden. */
  async function maakPotjeVanLeeftijd(naam, leeftijdMs, velden = {}) {
    const potje = await maakTestPotje(maakSupabaseClient(), naam)
    potjes.push(potje.id)
    const { deelnemer } = await maakDeelnemer(null, potje.id, 'Deelnemer', nieuweTestDeviceId(), false)
    const transactie = await maakTransactie(potje.id, deelnemer.id, 'storting', 12.34)
    const { error } = await service.from('potjes')
      .update({ aangemaakt_op: geleden(leeftijdMs), ...velden })
      .eq('id', potje.id)
    if (error) throw new Error(`potje verouderen mislukt: ${error.message}`)
    return { potje, deelnemer, transactie }
  }

  async function haalPotje(id) {
    const { data, error } = await service.from('potjes')
      .select('status, gesloten_op, gesloten_door').eq('id', id).maybeSingle()
    expect(error).toBeNull()
    return data
  }

  async function telRijen(tabel, kolom, waarde) {
    const { count, error } = await service.from(tabel)
      .select('*', { count: 'exact', head: true }).eq(kolom, waarde)
    expect(error).toBeNull()
    return count
  }

  // ── Sluiten na 24 uur ──────────────────────────────────────────────────────

  test('T18-S1: open potje ouder dan 24 uur wordt door het systeem gesloten', async () => {
    const { potje } = await maakPotjeVanLeeftijd('[E2E] PW-18 verlopen', 25 * UUR)

    const { error } = await service.rpc('lifecycle_sluit_verlopen_potjes')
    expect(error).toBeNull()

    const na = await haalPotje(potje.id)
    expect(na.status).toBe('gesloten')
    expect(na.gesloten_door).toBeNull()
    expect(Math.abs(new Date(na.gesloten_op).getTime() - Date.now())).toBeLessThan(5 * 60 * 1000)
  })

  test('T18-S2: jong potje blijft open, al gesloten potje houdt zijn sluitgegevens', async () => {
    const { potje: jong } = await maakPotjeVanLeeftijd('[E2E] PW-18 jong', 23 * UUR)
    const eerderGesloten = '2026-01-01T12:00:00+00:00'
    const { potje: oudGesloten, deelnemer } = await maakPotjeVanLeeftijd('[E2E] PW-18 al dicht', 3 * DAG)
    const { error: sluitFout } = await service.from('potjes')
      .update({ status: 'gesloten', gesloten_op: eerderGesloten, gesloten_door: deelnemer.id })
      .eq('id', oudGesloten.id)
    expect(sluitFout).toBeNull()

    const { error } = await service.rpc('lifecycle_sluit_verlopen_potjes')
    expect(error).toBeNull()

    expect((await haalPotje(jong.id)).status).toBe('open')
    const dicht = await haalPotje(oudGesloten.id)
    expect(dicht.status).toBe('gesloten')
    expect(new Date(dicht.gesloten_op).toISOString()).toBe(new Date(eerderGesloten).toISOString())
    expect(dicht.gesloten_door).toBe(deelnemer.id)
  })

  // ── Verwijderen na 7 dagen ─────────────────────────────────────────────────

  test('T18-V1: potje ouder dan 7 dagen verdwijnt met deelnemers en transacties', async () => {
    const { potje } = await maakPotjeVanLeeftijd('[E2E] PW-18 oud', 8 * DAG)

    const { error } = await service.rpc('lifecycle_verwijder_oude_potjes')
    expect(error).toBeNull()

    expect(await haalPotje(potje.id)).toBeNull()
    expect(await telRijen('deelnemers', 'potje_id', potje.id)).toBe(0)
    expect(await telRijen('transacties', 'potje_id', potje.id)).toBe(0)
  })

  test('T18-V2: potje jonger dan 7 dagen blijft staan met alles erin', async () => {
    const { potje } = await maakPotjeVanLeeftijd('[E2E] PW-18 bijna', 6 * DAG)

    const { error } = await service.rpc('lifecycle_verwijder_oude_potjes')
    expect(error).toBeNull()

    expect(await haalPotje(potje.id)).not.toBeNull()
    expect(await telRijen('deelnemers', 'potje_id', potje.id)).toBe(1)
    expect(await telRijen('transacties', 'potje_id', potje.id)).toBe(1)
  })

  // ── Log-trigger ────────────────────────────────────────────────────────────

  test('T18-L1: verwijderde transactie komt met alle velden in transacties_log', async () => {
    const { potje, deelnemer, transactie } = await maakPotjeVanLeeftijd('[E2E] PW-18 log', 0)

    const { error } = await service.from('transacties').delete().eq('id', transactie.id)
    expect(error).toBeNull()

    const { data, error: logFout } = await service.from('transacties_log')
      .select('transactie_id, potje_id, deelnemer_id, type, bedrag, aangemaakt_op, verwijderd_op, verwijderd_door')
      .eq('transactie_id', transactie.id)
    expect(logFout).toBeNull()
    expect(data).toHaveLength(1)
    const [log] = data
    expect(log.potje_id).toBe(potje.id)
    expect(log.deelnemer_id).toBe(deelnemer.id)
    expect(log.type).toBe('storting')
    expect(Number(log.bedrag)).toBe(12.34)
    expect(new Date(log.aangemaakt_op).toISOString()).toBe(new Date(transactie.aangemaakt_op).toISOString())
    expect(Math.abs(new Date(log.verwijderd_op).getTime() - Date.now())).toBeLessThan(5 * 60 * 1000)
    // Service-sleutel heeft geen gebruiker: auth.uid() is null.
    expect(log.verwijderd_door).toBeNull()
  })

  test('T18-L2: transacties die de opruimjob verwijdert, worden ook gelogd', async () => {
    const { transactie } = await maakPotjeVanLeeftijd('[E2E] PW-18 cascade', 8 * DAG)

    const { error } = await service.rpc('lifecycle_verwijder_oude_potjes')
    expect(error).toBeNull()

    expect(await telRijen('transacties', 'id', transactie.id)).toBe(0)
    expect(await telRijen('transacties_log', 'transactie_id', transactie.id)).toBe(1)
  })
})
