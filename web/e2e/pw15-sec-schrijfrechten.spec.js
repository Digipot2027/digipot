/**
 * e2e/pw15-sec-schrijfrechten.spec.js — PW-15: schrijfrechten (traject 12, SCHULD I11–I13)
 *
 * Doel: borgen dat een deelnemer met een geldige anonieme sessie via de API
 * de eindafrekening niet kan sturen. Elke aanval gaat rechtstreeks tegen de
 * Data API met de gedeelde testsessie (geen browser), precies zoals een
 * aanvaller met de publieke anon key dat zou doen.
 *
 * Aanvallen (moeten falen):
 *   T12-E1  eigen deelnemer UPDATEn (afgemeld_op/actief)         → 42501
 *   T12-E2  potje UPDATEn (gesloten_op terugzetten)               → 42501
 *   T12-E3  eigen storting DELETEn                                → 42501
 *   T12-E4  transactie INSERTen met eigen aangemaakt_op           → 42501
 *   T12-E5  deelnemer INSERTen met actief/afgemeld_op             → 42501
 *   T12-E6  tweede deelnemer met dezelfde sessie in één potje     → 23505 (bestaande index, borging)
 *
 * Regels in de RPC's (moeten gelden):
 *   T12-R1  meld_af zonder storting                → NIET_GESTORT
 *   T12-R2  meld_af na storting → afgemeld, tijd van de server; tweede keer → NIET_ACTIEF
 *   T12-R3  sluit_potje door actieve deelnemer → gesloten, tijd van de server; tweede keer geen fout
 *   T12-R4  sluit_potje door niet-deelnemer        → NIET_ACTIEF
 *   T12-R5  meld_af in gesloten potje              → POTJE_GESLOTEN
 *
 * Vereist migratie 20261206000000 (A) én 20261206000100 (B).
 */

import { test, expect } from './fixtures.js'
import {
  maakSupabaseClient, maakServiceClient, maakSessieClient, maakTestPotje,
  maakDeelnemer, maakTransactie, verwijderTestPotje, nieuweTestDeviceId,
} from './helpers.js'

/** Server- en testklok mogen iets uiteenlopen; een vervalst tijdstip ligt veel verder weg. */
const MAX_KLOKVERSCHIL_MS = 5 * 60 * 1000

function ligtRondNu(iso) {
  return Math.abs(new Date(iso).getTime() - Date.now()) < MAX_KLOKVERSCHIL_MS
}

test.describe('PW-15: schrijfrechten (traject 12)', () => {
  let potje, ik, ander, client, service

  test.beforeEach(async () => {
    service = maakServiceClient()
    client = await maakSessieClient()
    potje = await maakTestPotje(maakSupabaseClient(), '[E2E] PW-15 schrijfrechten')
    ik = (await maakDeelnemer(null, potje.id, 'Ik', nieuweTestDeviceId(), true)).deelnemer
    // Tweede deelnemer zonder sessie: voorkomt dat mijn afmelding het potje sluit.
    ander = (await maakDeelnemer(null, potje.id, 'Ander', nieuweTestDeviceId(), false)).deelnemer
  })

  test.afterEach(async () => {
    if (potje) await verwijderTestPotje(null, potje.id)
  })

  // ── Aanvallen ──────────────────────────────────────────────────────────────

  test('T12-E1: eigen deelnemer direct bijwerken wordt geweigerd', async () => {
    const { error } = await client.from('deelnemers')
      .update({ actief: false, afgemeld_op: '2099-01-01T00:00:00Z' })
      .eq('id', ik.id)
    expect(error?.code).toBe('42501')
    const { data } = await service.from('deelnemers').select('actief, afgemeld_op').eq('id', ik.id).single()
    expect(data).toEqual({ actief: true, afgemeld_op: null })
  })

  test('T12-E2: potje direct bijwerken (gesloten_op terugzetten) wordt geweigerd', async () => {
    const { error } = await client.from('potjes')
      .update({ status: 'gesloten', gesloten_op: '2000-01-01T00:00:00Z', gesloten_door: ik.id })
      .eq('id', potje.id)
    expect(error?.code).toBe('42501')
    const { data } = await service.from('potjes').select('status').eq('id', potje.id).single()
    expect(data.status).toBe('open')
  })

  test('T12-E3: eigen storting verwijderen wordt geweigerd', async () => {
    const storting = await maakTransactie(potje.id, ik.id, 'storting', 20)
    const { error } = await client.from('transacties').delete().eq('id', storting.id)
    expect(error?.code).toBe('42501')
    const { count } = await service.from('transacties').select('id', { count: 'exact', head: true }).eq('id', storting.id)
    expect(count).toBe(1)
  })

  test('T12-E4: transactie met eigen aangemaakt_op wordt geweigerd (rate-limit-omzeiling)', async () => {
    const { error } = await client.from('transacties').insert({
      potje_id: potje.id, deelnemer_id: ik.id, type: 'storting', bedrag: 5,
      aangemaakt_op: '2000-01-01T00:00:00Z',
    })
    expect(error?.code).toBe('42501')
  })

  test('T12-E5: deelnemer met actief/afgemeld_op aanmaken wordt geweigerd', async () => {
    const leeg = await maakTestPotje(maakSupabaseClient(), '[E2E] PW-15 leeg')
    try {
      const { data: { user } } = await client.auth.getUser()
      const { error } = await client.from('deelnemers').insert({
        potje_id: leeg.id, naam: 'Spook', user_id: user.id,
        actief: false, afgemeld_op: '2099-01-01T00:00:00Z',
      })
      expect(error?.code).toBe('42501')
    } finally {
      await verwijderTestPotje(null, leeg.id)
    }
  })

  test('T12-E6: tweede deelnemer met dezelfde sessie in hetzelfde potje wordt geweigerd', async () => {
    const { data: { user } } = await client.auth.getUser()
    const { error } = await client.from('deelnemers').insert({
      potje_id: potje.id, naam: 'Dubbel', user_id: user.id,
    })
    expect(error?.code).toBe('23505')
    expect(error?.message).toContain('deelnemers_potje_id_user_id')
  })

  // ── Regels in de RPC's ─────────────────────────────────────────────────────

  test('T12-R1: afmelden zonder storting → NIET_GESTORT', async () => {
    const { error } = await client.rpc('meld_af', { p_deelnemer_id: ik.id }).maybeSingle()
    expect(error?.message).toContain('NIET_GESTORT')
  })

  test('T12-R2: afmelden na storting zet de tijd van de server; tweede keer → NIET_ACTIEF', async () => {
    await maakTransactie(potje.id, ik.id, 'storting', 10)
    const { data, error } = await client.rpc('meld_af', { p_deelnemer_id: ik.id }).maybeSingle()
    expect(error).toBeNull()
    expect(data.actief).toBe(false)
    expect(ligtRondNu(data.afgemeld_op)).toBe(true)

    const tweede = await client.rpc('meld_af', { p_deelnemer_id: ik.id }).maybeSingle()
    expect(tweede.error?.message).toContain('NIET_ACTIEF')
  })

  test('T12-R2b: afmelden van andermans deelnemer geeft een leeg resultaat', async () => {
    await maakTransactie(potje.id, ander.id, 'storting', 10)
    const { data, error } = await client.rpc('meld_af', { p_deelnemer_id: ander.id }).maybeSingle()
    expect(error).toBeNull()
    expect(data).toBeNull()
    const { data: rij } = await service.from('deelnemers').select('actief').eq('id', ander.id).single()
    expect(rij.actief).toBe(true)
  })

  test('T12-R3: sluiten zet de tijd en de sluiter van de server; tweede keer geen fout', async () => {
    const { error } = await client.rpc('sluit_potje', { p_potje_id: potje.id })
    expect(error).toBeNull()
    const { data } = await service.from('potjes').select('status, gesloten_op, gesloten_door').eq('id', potje.id).single()
    expect(data.status).toBe('gesloten')
    expect(data.gesloten_door).toBe(ik.id)
    expect(ligtRondNu(data.gesloten_op)).toBe(true)

    const tweede = await client.rpc('sluit_potje', { p_potje_id: potje.id })
    expect(tweede.error).toBeNull()
  })

  test('T12-R4: sluiten door een niet-deelnemer → NIET_ACTIEF', async () => {
    const vreemd = await maakTestPotje(maakSupabaseClient(), '[E2E] PW-15 vreemd')
    try {
      const { error } = await client.rpc('sluit_potje', { p_potje_id: vreemd.id })
      expect(error?.message).toContain('NIET_ACTIEF')
      const { data } = await service.from('potjes').select('status').eq('id', vreemd.id).single()
      expect(data.status).toBe('open')
    } finally {
      await verwijderTestPotje(null, vreemd.id)
    }
  })

  test('T12-R5: afmelden in een gesloten potje → POTJE_GESLOTEN', async () => {
    await maakTransactie(potje.id, ik.id, 'storting', 10)
    await client.rpc('sluit_potje', { p_potje_id: potje.id })
    const { error } = await client.rpc('meld_af', { p_deelnemer_id: ik.id }).maybeSingle()
    expect(error?.message).toContain('POTJE_GESLOTEN')
  })
})
