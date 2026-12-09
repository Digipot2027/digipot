/**
 * e2e/pw16-sec-securityreview.spec.js — PW-16: securityreview 2026-12-09 (traject 13)
 *
 * Borgt de databaseregels uit migratie 20261209000000 rechtstreeks tegen de
 * Data API, zoals een aanvaller met de publieke key en een geldige anonieme
 * sessie dat zou doen (geen browser).
 *
 * M2 — gelijktijdigheid (vergrendeling in de triggers):
 *   T13-R1  twee gelijktijdige betalingen die samen het saldo overschrijden
 *           → precies één slaagt, potsaldo nooit onder nul (5 rondes)
 *
 * L1 — namen (CHECK *_naam_opgeschoond en unieke index op lower(naam)):
 *   T13-N1  deelnemer met spaties rondom de naam                → 23514
 *   T13-N2  deelnemer met zero-width space                      → 23514
 *   T13-N3  deelnemer met right-to-left override                → 23514
 *   T13-N4  deelnemer met bezette naam in andere hoofdletters   → 23505
 *   T13-N5  potje met bidi-teken in de naam                     → 23514
 *   T13-N6  gewone naam met accent blijft toegestaan (regressie)
 *
 * Een race is niet deterministisch op te wekken: zonder lock slaagt de
 * dubbele betaling niet in elke ronde. Daarom 5 rondes; met lock mag geen
 * enkele ronde het saldo onder nul brengen.
 *
 * Vereist migratie 20261209000000 in de database waar de e2e tegen draait.
 */

import { test, expect } from './fixtures.js'
import {
  maakSupabaseClient, maakServiceClient, maakSessieClient, maakTestPotje,
  maakDeelnemer, maakTransactie, verwijderTestPotje, nieuweTestDeviceId,
} from './helpers.js'

const RONDES = 5

test.describe('PW-16: securityreview (traject 13)', () => {
  let potje, client, service

  test.beforeEach(async () => {
    service = maakServiceClient()
    client = await maakSessieClient()
    potje = await maakTestPotje(maakSupabaseClient(), '[E2E] PW-16 securityreview')
    await maakDeelnemer(null, potje.id, 'Ik', nieuweTestDeviceId(), true)
  })

  test.afterEach(async () => {
    if (potje) await verwijderTestPotje(null, potje.id)
  })

  // ── M2: gelijktijdige betalingen ────────────────────────────────────────────

  test('T13-R1: gelijktijdige betalingen brengen het saldo nooit onder nul', async () => {
    test.setTimeout(60_000)
    // De race zit in de trigger, niet in RLS. Daarom via de service-client met
    // een deelnemer zonder sessie: zo telt de rate-limit van de gedeelde
    // testgebruiker (10 per minuut) niet mee en blijft alleen de trigger over.
    const betaler = (await maakDeelnemer(null, potje.id, 'Betaler', nieuweTestDeviceId(), false)).deelnemer

    for (let ronde = 0; ronde < RONDES; ronde++) {
      // Per ronde €10 saldo. Twee betalingen van €6 passen elk, samen niet.
      await maakTransactie(potje.id, betaler.id, 'storting', 10)
      const betaling = () => service.from('transacties').insert({
        potje_id: potje.id, deelnemer_id: betaler.id, type: 'betaling', bedrag: 6,
      })
      const [a, b] = await Promise.all([betaling(), betaling()])
      const geslaagd = [a, b].filter(r => !r.error).length
      const geweigerd = [a, b].filter(r => r.error?.message?.includes('SALDO_TE_LAAG')).length
      expect(geslaagd).toBe(1)
      expect(geweigerd).toBe(1)
      // Restant (€4) opmaken zodat de volgende ronde weer bij €0 begint.
      await maakTransactie(potje.id, betaler.id, 'betaling', 4)
    }

    const { data } = await service.from('transacties').select('type, bedrag').eq('potje_id', potje.id)
    const som = type => data.filter(t => t.type === type).reduce((s, t) => s + Number(t.bedrag), 0)
    expect(som('betaling')).toBe(som('storting'))
  })

  // ── L1: namen ───────────────────────────────────────────────────────────────

  async function doeMeeAls(naam) {
    // Tweede deelnemer met dezelfde sessie kan niet (unieke index op user_id);
    // daarom een vers potje per poging, zodat alleen de naamregel telt.
    const ander = await maakTestPotje(maakSupabaseClient(), '[E2E] PW-16 naam')
    try {
      const { data: { user } } = await client.auth.getUser()
      return await client.from('deelnemers').insert({
        id: crypto.randomUUID(), potje_id: ander.id, naam, user_id: user.id,
      })
    } finally {
      await verwijderTestPotje(null, ander.id)
    }
  }

  test('T13-N1: naam met spaties rondom wordt geweigerd', async () => {
    const { error } = await doeMeeAls(' Anna ')
    expect(error?.code).toBe('23514')
  })

  test('T13-N2: naam met zero-width space wordt geweigerd', async () => {
    const { error } = await doeMeeAls('An\u200Bna')
    expect(error?.code).toBe('23514')
  })

  test('T13-N3: naam met right-to-left override wordt geweigerd', async () => {
    const { error } = await doeMeeAls('Anna\u202Exe')
    expect(error?.code).toBe('23514')
  })

  test('T13-N4: bezette naam in andere hoofdletters wordt geweigerd', async () => {
    // 'Ik' bestaat al in dit potje. De eigen sessie kan niet nogmaals meedoen
    // (unieke index op user_id), dus een deelnemer zonder sessie via de
    // service-client: de unieke index geldt ook daar.
    const { error } = await service.from('deelnemers').insert({
      potje_id: potje.id, naam: 'IK', user_id: null,
    })
    expect(error?.code).toBe('23505')
  })

  test('T13-N5: potje met bidi-teken in de naam wordt geweigerd', async () => {
    const { error } = await client.from('potjes').insert({
      id: crypto.randomUUID(), naam: 'Borrel\u2066', status: 'open', valuta: 'EUR',
    })
    expect(error?.code).toBe('23514')
  })

  test('T13-N6: gewone naam met accent blijft toegestaan', async () => {
    const { error } = await doeMeeAls('José')
    expect(error).toBeNull()
  })
})
