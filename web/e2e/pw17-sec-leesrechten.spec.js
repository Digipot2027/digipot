/**
 * e2e/pw17-sec-leesrechten.spec.js — PW-17: leesrechten (traject 11, SCHULD I9)
 *
 * Doel: borgen dat je met een geldige anonieme sessie alleen potjes kunt lezen
 * waarvan je deelnemer bent. Sinds migratie 20261205000200 lezen de policies
 * potjes_select, deelnemers_select en transacties_select via
 * rls.is_deelnemer_van(); daarvoor (E7) kon iedereen met de publieke anon key
 * alle potjes met namen en bedragen opvragen. Tot deze spec had die afscherming
 * geen enkele test (coverage-analyse 2026-12-11).
 *
 * Opzet: de gedeelde testsessie is de "aanvaller". Het vreemde potje heeft
 * alleen deelnemers zonder user_id, dus de sessie is daar geen deelnemer.
 * Een tweede potje waarin de sessie wél deelnemer is, dient als controle:
 * zonder die controle zou een kapotte sessie (0 rijen overal) ook groen zijn.
 *
 * Moeten gelden:
 *   T17-L1  potjes: vreemd potje niet leesbaar, ook niet in een ongefilterde lijst
 *   T17-L2  deelnemers: geen deelnemers van het vreemde potje
 *   T17-L3  transacties: geen bedragen van het vreemde potje
 *   T17-L4  controle: eigen potje, alle deelnemers en transacties wél leesbaar
 *   T17-G1  potje_voor_deelname: alleen toegestane velden, geen bedragen of sessie-ID's
 *   T17-G2  potje_voor_deelname met onbekend UUID → null
 *   T17-H1  hulp- en opruimfuncties (rls, internal, lifecycle_*) niet via de Data API aan te roepen
 *   T17-R1  Realtime: geen transactie-events van het vreemde potje, wel van het eigen potje
 *
 * Vereist migraties 20261205000100 (A), 20261205000200 (B) en 20261205000300 (C).
 */

import { test, expect } from './fixtures.js'
import {
  maakSupabaseClient, maakServiceClient, maakSessieClient, maakTestPotje,
  maakDeelnemer, maakTransactie, verwijderTestPotje, nieuweTestDeviceId,
  laadGedeeldeSessie,
} from './helpers.js'

/** Velden die de gast-RPC mag teruggeven (migratie 20261205000100). */
const GAST_POTJE_VELDEN = ['aangemaakt_op', 'gesloten_op', 'id', 'naam', 'status', 'valuta']
const GAST_DEELNEMER_VELDEN = ['actief', 'aangemaakt_op', 'id', 'naam', 'potje_id']

/** Hoe lang we wachten op een Realtime-event dat níet mag komen. */
const STILTE_MS = 5000
/** Hoe lang een Realtime-event dat wél moet komen mag duren. */
const EVENT_TIMEOUT_MS = 15000

test.describe('PW-17: leesrechten (traject 11)', () => {
  let vreemdPotje, eigenPotje, vreemdeDeelnemer, eigenDeelnemer, andereInEigen, client

  test.beforeEach(async () => {
    client = await maakSessieClient()

    // Vreemd potje: twee deelnemers zonder user_id → de sessie is geen deelnemer.
    vreemdPotje = await maakTestPotje(maakSupabaseClient(), '[E2E] PW-17 vreemd')
    vreemdeDeelnemer = (await maakDeelnemer(null, vreemdPotje.id, 'Vreemd', nieuweTestDeviceId(), false)).deelnemer
    await maakDeelnemer(null, vreemdPotje.id, 'Vreemd 2', nieuweTestDeviceId(), false)
    await maakTransactie(vreemdPotje.id, vreemdeDeelnemer.id, 'storting', 42.50)

    // Eigen potje (controle): de sessie is deelnemer, plus één andere deelnemer.
    eigenPotje = await maakTestPotje(maakSupabaseClient(), '[E2E] PW-17 eigen')
    eigenDeelnemer = (await maakDeelnemer(null, eigenPotje.id, 'Ik', nieuweTestDeviceId(), true)).deelnemer
    andereInEigen = (await maakDeelnemer(null, eigenPotje.id, 'Ander', nieuweTestDeviceId(), false)).deelnemer
    await maakTransactie(eigenPotje.id, andereInEigen.id, 'storting', 10)
  })

  test.afterEach(async () => {
    if (client) await client.removeAllChannels()
    if (vreemdPotje) await verwijderTestPotje(null, vreemdPotje.id)
    if (eigenPotje) await verwijderTestPotje(null, eigenPotje.id)
  })

  // ── Tabellen ───────────────────────────────────────────────────────────────

  test('T17-L1: vreemd potje is niet leesbaar, ook niet in een ongefilterde lijst', async () => {
    const opId = await client.from('potjes').select('id').eq('id', vreemdPotje.id)
    expect(opId.error).toBeNull()
    expect(opId.data).toEqual([])

    const lijst = await client.from('potjes').select('id').limit(1000)
    expect(lijst.error).toBeNull()
    const ids = lijst.data.map(p => p.id)
    expect(ids).not.toContain(vreemdPotje.id)
    expect(ids).toContain(eigenPotje.id)
  })

  test('T17-L2: deelnemers van een vreemd potje zijn niet leesbaar', async () => {
    const opPotje = await client.from('deelnemers').select('id').eq('potje_id', vreemdPotje.id)
    expect(opPotje.error).toBeNull()
    expect(opPotje.data).toEqual([])

    const opId = await client.from('deelnemers').select('id').eq('id', vreemdeDeelnemer.id)
    expect(opId.error).toBeNull()
    expect(opId.data).toEqual([])
  })

  test('T17-L3: transacties van een vreemd potje zijn niet leesbaar', async () => {
    const { data, error } = await client.from('transacties').select('id, bedrag').eq('potje_id', vreemdPotje.id)
    expect(error).toBeNull()
    expect(data).toEqual([])

    const lijst = await client.from('transacties').select('potje_id').limit(1000)
    expect(lijst.error).toBeNull()
    expect(lijst.data.map(t => t.potje_id)).not.toContain(vreemdPotje.id)
  })

  test('T17-L4: controle — eigen potje, alle deelnemers en transacties zijn leesbaar', async () => {
    const potje = await client.from('potjes').select('id').eq('id', eigenPotje.id).single()
    expect(potje.error).toBeNull()
    expect(potje.data.id).toBe(eigenPotje.id)

    const deelnemers = await client.from('deelnemers').select('id').eq('potje_id', eigenPotje.id)
    expect(deelnemers.error).toBeNull()
    expect(deelnemers.data.map(d => d.id).sort()).toEqual([eigenDeelnemer.id, andereInEigen.id].sort())

    const transacties = await client.from('transacties').select('bedrag').eq('potje_id', eigenPotje.id)
    expect(transacties.error).toBeNull()
    expect(transacties.data.map(t => Number(t.bedrag))).toEqual([10])
  })

  // ── Gast-RPC ───────────────────────────────────────────────────────────────

  test('T17-G1: potje_voor_deelname geeft alleen toegestane velden, geen bedragen', async () => {
    const { data, error } = await client.rpc('potje_voor_deelname', { p_id: vreemdPotje.id })
    expect(error).toBeNull()
    expect(Object.keys(data).sort()).toEqual(['deelnemers', 'potje'])
    expect(Object.keys(data.potje).sort()).toEqual(GAST_POTJE_VELDEN)
    expect(data.potje.id).toBe(vreemdPotje.id)
    expect(data.deelnemers).toHaveLength(2)
    for (const d of data.deelnemers) {
      // Geen user_id, device_id, afgemeld_op of bedragen.
      expect(Object.keys(d).sort()).toEqual(GAST_DEELNEMER_VELDEN)
    }
    expect(JSON.stringify(data)).not.toContain('42.5')
  })

  test('T17-G2: potje_voor_deelname met een onbekend UUID geeft null', async () => {
    const { data, error } = await client.rpc('potje_voor_deelname', { p_id: crypto.randomUUID() })
    expect(error).toBeNull()
    expect(data).toBeNull()
  })

  // ── Hulpfuncties ───────────────────────────────────────────────────────────

  test('T17-H1: hulp- en opruimfuncties zijn niet via de Data API aan te roepen', async () => {
    const aanroepen = {
      // Schema rls is niet blootgesteld aan de Data API (alleen voor policies).
      'rls.is_deelnemer_van': client.schema('rls').rpc('is_deelnemer_van', { p_potje_id: vreemdPotje.id }),
      'rls.potje_is_open': client.schema('rls').rpc('potje_is_open', { p_potje_id: vreemdPotje.id }),
      // Opruimjobs (pg_cron): verwijderen data, execute ingetrokken voor anon/authenticated.
      'internal.verwijder_oude_transactielog': client.schema('internal').rpc('verwijder_oude_transactielog'),
      'internal.verwijder_oude_anonieme_gebruikers': client.schema('internal').rpc('verwijder_oude_anonieme_gebruikers'),
      'public.lifecycle_sluit_verlopen_potjes': client.rpc('lifecycle_sluit_verlopen_potjes'),
      'public.lifecycle_verwijder_oude_potjes': client.rpc('lifecycle_verwijder_oude_potjes'),
    }
    const namen = Object.keys(aanroepen)
    const resultaten = await Promise.all(Object.values(aanroepen))
    resultaten.forEach(({ data, error }, i) => {
      expect(error, `${namen[i]} gaf ${JSON.stringify(data)} in plaats van een fout`).not.toBeNull()
    })

    // Het vreemde potje bestaat nog: geen van de aanroepen heeft iets gedaan.
    const { data } = await maakServiceClient().from('potjes').select('status').eq('id', vreemdPotje.id).single()
    expect(data.status).toBe('open')
  })

  // ── Realtime ───────────────────────────────────────────────────────────────

  test('T17-R1: Realtime stuurt geen transacties van een vreemd potje, wel van het eigen potje', async () => {
    const { session } = laadGedeeldeSessie()
    await client.realtime.setAuth(session.access_token)

    const ontvangen = { vreemd: [], eigen: [] }
    const abonneer = (soort, potjeId) => new Promise((resolve, reject) => {
      client
        .channel(`pw17-${soort}-${crypto.randomUUID()}`)
        .on('postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'transacties', filter: `potje_id=eq.${potjeId}` },
          payload => ontvangen[soort].push(payload.new))
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') resolve()
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(err ?? new Error(status))
        })
    })
    await abonneer('vreemd', vreemdPotje.id)
    await abonneer('eigen', eigenPotje.id)

    await maakTransactie(vreemdPotje.id, vreemdeDeelnemer.id, 'storting', 7.77)
    await maakTransactie(eigenPotje.id, andereInEigen.id, 'storting', 3.33)

    // Controle eerst: komt het eigen event binnen, dan werkt het kanaal.
    await expect.poll(() => ontvangen.eigen.length, { timeout: EVENT_TIMEOUT_MS }).toBe(1)
    expect(Number(ontvangen.eigen[0].bedrag)).toBe(3.33)

    // Daarna nog even wachten: het vreemde event mag ook later niet komen.
    await new Promise(r => setTimeout(r, STILTE_MS))
    expect(ontvangen.vreemd).toEqual([])
  })
})
