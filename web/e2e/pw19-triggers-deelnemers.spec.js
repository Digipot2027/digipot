/**
 * e2e/pw19-triggers-deelnemers.spec.js — PW-19: triggers op deelnemers
 *
 * Doel: borgen dat de twee database-triggers op deelnemers doen wat FO §2 en
 * de zombie-preventie (FO 2.5) beloven. Beide hadden geen enkele test
 * (coverage-analyse 2026-12-11).
 *
 *   check_max_deelnemers_voor_insert (controleer_max_deelnemers)
 *     Max. 20 deelnemers per potje (MAX_DEELNEMERS in @digipot/shared/constants).
 *     Telt álle deelnemers, ook afgemelde — gelijk aan valideerDeelnemerNaam()
 *     in de client, die de volledige deelnemerslijst krijgt. Advisory lock per
 *     potje (securityreview M2) tegen gelijktijdige inserts.
 *
 *   trg_sluit_potje_bij_laatste_afmelding (sluit_potje_bij_laatste_afmelding)
 *     Meldt de laatste actieve deelnemer zich af, dan sluit het potje met
 *     gesloten_door = die deelnemer en gesloten_op = zijn afgemeld_op.
 *
 * Moeten gelden:
 *   T19-M1  20e deelnemer via de API mag (controle)
 *   T19-M2  21e deelnemer via de API → MAX_DEELNEMERS
 *   T19-M3  afgemelde deelnemers tellen mee voor het maximum
 *   T19-M4  twee gelijktijdige inserts bij 19 deelnemers → precies één slaagt
 *   T19-A1  afmelden terwijl een ander nog actief is → potje blijft open
 *   T19-A2  afmelden als laatste actieve → potje gesloten door mij, op mijn afmeldtijd
 *   T19-A3  update van actief zonder overgang true → false sluit niets
 */

import { test, expect } from './fixtures.js'
import {
  maakSupabaseClient, maakServiceClient, maakSessieClient, maakTestPotje,
  maakDeelnemer, maakTransactie, verwijderTestPotje, nieuweTestDeviceId,
  laadGedeeldeSessie,
} from './helpers.js'

const MAX = 20

test.describe('PW-19: triggers op deelnemers', () => {
  let service, client, potje

  test.beforeEach(async () => {
    service = maakServiceClient()
    client = await maakSessieClient()
    potje = await maakTestPotje(maakSupabaseClient(), '[E2E] PW-19 triggers')
  })

  test.afterEach(async () => {
    if (potje) await verwijderTestPotje(null, potje.id)
  })

  /** Vult het potje met `aantal` deelnemers zonder sessie (in één insert). */
  async function vulPotje(aantal, velden = {}, voorvoegsel = 'Vulling') {
    const rijen = Array.from({ length: aantal }, (_, i) => ({
      potje_id: potje.id, naam: `${voorvoegsel} ${i + 1}`, device_id: nieuweTestDeviceId(), ...velden,
    }))
    const { error } = await service.from('deelnemers').insert(rijen)
    if (error) throw new Error(`vulPotje mislukt: ${error.message}`)
  }

  /** Doet mee via de Data API met de gedeelde sessie, zoals de app dat doet. */
  function doeMee(naam = 'Ik') {
    const { userId } = laadGedeeldeSessie()
    return client.from('deelnemers').insert({ potje_id: potje.id, naam, user_id: userId }).select().single()
  }

  async function telDeelnemers() {
    const { count, error } = await service.from('deelnemers')
      .select('id', { count: 'exact', head: true }).eq('potje_id', potje.id)
    expect(error).toBeNull()
    return count
  }

  async function haalPotje() {
    const { data, error } = await service.from('potjes')
      .select('status, gesloten_op, gesloten_door').eq('id', potje.id).single()
    expect(error).toBeNull()
    return data
  }

  // ── Maximaal 20 deelnemers ─────────────────────────────────────────────────

  test('T19-M1: twintigste deelnemer via de API mag', async () => {
    await vulPotje(MAX - 1)
    const { data, error } = await doeMee()
    expect(error).toBeNull()
    expect(data.potje_id).toBe(potje.id)
    expect(await telDeelnemers()).toBe(MAX)
  })

  test('T19-M2: eenentwintigste deelnemer via de API wordt geweigerd', async () => {
    await vulPotje(MAX)
    const { error } = await doeMee()
    expect(error?.message).toContain('MAX_DEELNEMERS')
    expect(await telDeelnemers()).toBe(MAX)
  })

  test('T19-M3: afgemelde deelnemers tellen mee voor het maximum', async () => {
    await vulPotje(5, { actief: false, afgemeld_op: new Date().toISOString() }, 'Afgemeld')
    await vulPotje(MAX - 5)
    const { error } = await doeMee()
    expect(error?.message).toContain('MAX_DEELNEMERS')
  })

  test('T19-M4: twee gelijktijdige inserts bij 19 deelnemers — precies één slaagt', async () => {
    await vulPotje(MAX - 1)
    const insert = naam => service.from('deelnemers')
      .insert({ potje_id: potje.id, naam, device_id: nieuweTestDeviceId() })
    const resultaten = await Promise.all([insert('Race A'), insert('Race B')])

    const fouten = resultaten.filter(r => r.error)
    expect(fouten).toHaveLength(1)
    expect(fouten[0].error.message).toContain('MAX_DEELNEMERS')
    expect(await telDeelnemers()).toBe(MAX)
  })

  // ── Sluiten bij de laatste afmelding ───────────────────────────────────────

  test('T19-A1: afmelden terwijl een ander nog actief is — potje blijft open', async () => {
    const ik = (await maakDeelnemer(null, potje.id, 'Ik', nieuweTestDeviceId(), true)).deelnemer
    await maakDeelnemer(null, potje.id, 'Ander', nieuweTestDeviceId(), false)
    await maakTransactie(potje.id, ik.id, 'storting', 10)

    const { error } = await client.rpc('meld_af', { p_deelnemer_id: ik.id }).maybeSingle()
    expect(error).toBeNull()

    const na = await haalPotje()
    expect(na.status).toBe('open')
    expect(na.gesloten_op).toBeNull()
  })

  test('T19-A2: afmelden als laatste actieve — potje gesloten door mij, op mijn afmeldtijd', async () => {
    const ik = (await maakDeelnemer(null, potje.id, 'Ik', nieuweTestDeviceId(), true)).deelnemer
    // Een eerder afgemelde deelnemer telt niet als actief.
    await vulPotje(1, { actief: false, afgemeld_op: new Date(Date.now() - 60_000).toISOString() }, 'Eerder weg')
    await maakTransactie(potje.id, ik.id, 'storting', 10)

    const { data: afgemeld, error } = await client.rpc('meld_af', { p_deelnemer_id: ik.id }).maybeSingle()
    expect(error).toBeNull()

    const na = await haalPotje()
    expect(na.status).toBe('gesloten')
    expect(na.gesloten_door).toBe(ik.id)
    expect(new Date(na.gesloten_op).toISOString()).toBe(new Date(afgemeld.afgemeld_op).toISOString())
  })

  test('T19-A3: update van actief zonder overgang naar inactief sluit niets', async () => {
    const enige = (await maakDeelnemer(null, potje.id, 'Enige', nieuweTestDeviceId(), false)).deelnemer

    // actief true → true: de trigger vuurt (UPDATE OF actief) maar mag niets doen.
    const { error } = await service.from('deelnemers').update({ actief: true }).eq('id', enige.id)
    expect(error).toBeNull()

    expect((await haalPotje()).status).toBe('open')
  })
})
