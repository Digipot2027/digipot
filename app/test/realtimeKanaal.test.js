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
import { describe, it, expect } from 'vitest'
import { RealtimeClient } from '@supabase/supabase-js'
import { uniekeKanaalNaam } from '@digipot/shared/realtimeKanaal'

class NepWebSocket {
  constructor() { this.readyState = 0 }
  send() {}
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
