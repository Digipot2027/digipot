/**
 * Regressietest voor Sentry DIGIPOT-APP-1:
 * "cannot add `postgres_changes` callbacks for realtime:potje-<id> after `subscribe()`".
 *
 * Scenario uit de TestFlight-build: SchermPotje blijft in de navigatiestack
 * staan terwijl SchermStorten erbovenop opent. Beide roepen usePotje(potjeId)
 * aan en openen dus twee keer een realtime-kanaal voor hetzelfde potje.
 *
 * We gebruiken de echte RealtimeClient uit supabase-js (met een nep-WebSocket,
 * er gaat niets over het netwerk), zodat de test faalt als supabase-js het
 * hergebruik van kanalen ooit anders gaat doen.
 */
import { describe, it, expect, vi } from 'vitest'
import { RealtimeClient } from '@supabase/supabase-js'
import { uniekeKanaalNaam, maakKanaalStatusHandler, maakDatabaseKlaarHandler } from '@digipot/shared/realtimeKanaal'

let laatsteSocket = null
class NepWebSocket {
  constructor() { this.readyState = 0; this.verzonden = []; laatsteSocket = this }
  send(data) { this.verzonden.push(data) }
  close() {}
}

const POTJE_ID = '6cab3609-f9ae-4a26-ba49-4d8e202d3106'
const filter = { event: 'UPDATE', schema: 'public', table: 'potjes', filter: `id=eq.${POTJE_ID}` }

function nieuweClient() {
  return new RealtimeClient('ws://localhost/realtime/v1', {
    params: { apikey: 'test' },
    transport: NepWebSocket,
  })
}

/** Doet wat usePotje in één effect-run doet: kanaal openen, .on(), subscribe(). */
function abonneer(client, naam) {
  return client.channel(naam).on('postgres_changes', filter, () => {}).subscribe()
}

describe('realtime-kanaal per usePotje-instantie (DIGIPOT-APP-1)', () => {
  it('reproduceert de oude fout: dezelfde naam twee keer gooit bij .on()', () => {
    const client = nieuweClient()
    abonneer(client, `potje-${POTJE_ID}`)
    expect(() => abonneer(client, `potje-${POTJE_ID}`))
      .toThrow(/cannot add `postgres_changes` callbacks .* after `subscribe\(\)`/)
    client.disconnect()
  })

  it('twee instanties voor hetzelfde potje met uniekeKanaalNaam: geen fout, twee kanalen', () => {
    const client = nieuweClient()
    const potjescherm = abonneer(client, uniekeKanaalNaam(`potje-${POTJE_ID}`))
    const stortenscherm = abonneer(client, uniekeKanaalNaam(`potje-${POTJE_ID}`))
    expect(potjescherm).not.toBe(stortenscherm)
    expect(client.getChannels()).toHaveLength(2)
    client.disconnect()
  })

  it('opruimen van het ene kanaal laat het andere staan', async () => {
    const client = nieuweClient()
    const potjescherm = abonneer(client, uniekeKanaalNaam(`potje-${POTJE_ID}`))
    const stortenscherm = abonneer(client, uniekeKanaalNaam(`potje-${POTJE_ID}`))
    await client.removeChannel(stortenscherm)
    expect(client.getChannels()).toEqual([potjescherm])
    client.disconnect()
  })
})

/**
 * e2e PW-13b (dec 2026): SUBSCRIBED komt vóór de databasekoppeling klaar is.
 * De server meldt dat later met een `system`-bericht. Deze test speelt de
 * berichten van de server na via de nep-WebSocket en controleert dat de échte
 * supabase-js-client dat bericht bij de `system`-binding aflevert, zodat
 * maakDatabaseKlaarHandler opnieuw laadt. Faalt als supabase-js de routering
 * van system-berichten verandert.
 */
describe("herladen op het system-bericht 'postgres_changes ok' (PW-13b)", () => {
  async function verbind() {
    const client = nieuweClient()
    const herlaad = vi.fn()
    const kanaal = client.channel(uniekeKanaalNaam(`potje-${POTJE_ID}`))
      .on('postgres_changes', filter, () => {})
      .on('system', {}, maakDatabaseKlaarHandler({ herlaad }))
      .subscribe(maakKanaalStatusHandler({ herlaad, setOnline: () => {} }))
    const ws = laatsteSocket
    ws.readyState = 1
    ws.onopen({})
    await vi.waitFor(() => expect(ws.verzonden.length).toBeGreaterThan(0))
    const [joinRef] = JSON.parse(ws.verzonden[0])
    const ontvang = bericht => ws.onmessage({ data: JSON.stringify(bericht) })
    ontvang([joinRef, joinRef, kanaal.topic, 'phx_reply',
      { status: 'ok', response: { postgres_changes: [{ id: 1, ...filter }] } }])
    await vi.waitFor(() => expect(herlaad).toHaveBeenCalledTimes(1)) // SUBSCRIBED
    return { client, herlaad, systeem: payload => ontvang([joinRef, null, kanaal.topic, 'system', payload]) }
  }

  it("system 'ok' na SUBSCRIBED laadt nog een keer", async () => {
    const { client, herlaad, systeem } = await verbind()
    systeem({ extension: 'postgres_changes', status: 'ok', message: 'Subscribed to PostgreSQL', channel: 'x' })
    expect(herlaad).toHaveBeenCalledTimes(2)
    client.disconnect()
  })

  it("system 'error' laadt niet opnieuw", async () => {
    const { client, herlaad, systeem } = await verbind()
    systeem({ extension: 'postgres_changes', status: 'error', message: 'Unable to subscribe' })
    expect(herlaad).toHaveBeenCalledTimes(1)
    client.disconnect()
  })
})
