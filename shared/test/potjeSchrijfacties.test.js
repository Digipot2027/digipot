/**
 * potjeSchrijfacties — sluiten en afmelden via RPC (traject 12, SCHULD I11).
 *
 *   PS-01  sluitPotjeInDatabase roept sluit_potje aan met alleen het potje-ID
 *   PS-02  sluitPotjeInDatabase gooit een databasefout door
 *   PS-03  meldAfInDatabase roept meld_af aan met alleen het deelnemer-ID
 *   PS-04  meldAfInDatabase geeft het record terug, of null bij leeg resultaat
 *   PS-05  meldAfInDatabase gooit een databasefout door
 *   PS-06  geen van beide stuurt een tijdstip mee (de database zet now())
 */
import { describe, it, expect, vi } from 'vitest'
import {
  sluitPotjeInDatabase, meldAfInDatabase, SLUIT_POTJE_RPC, MELD_AF_RPC,
} from '../src/potjeSchrijfacties'

function nepSupabase(resultaat = { data: null, error: null }) {
  const keten = {
    maybeSingle: vi.fn(() => keten),
    then: (ok, nok) => Promise.resolve(resultaat).then(ok, nok),
  }
  return { keten, rpc: vi.fn(() => keten) }
}

describe('sluitPotjeInDatabase', () => {
  it('PS-01: roept sluit_potje aan met alleen het potje-ID', async () => {
    const sb = nepSupabase()
    await sluitPotjeInDatabase(sb, 'p1')
    expect(SLUIT_POTJE_RPC).toBe('sluit_potje')
    expect(sb.rpc).toHaveBeenCalledWith('sluit_potje', { p_potje_id: 'p1' })
  })
  it('PS-02: gooit een databasefout door', async () => {
    const fout = { message: 'NIET_ACTIEF: alleen een actieve deelnemer kan het potje sluiten' }
    await expect(sluitPotjeInDatabase(nepSupabase({ error: fout }), 'p1')).rejects.toBe(fout)
  })
})

describe('meldAfInDatabase', () => {
  it('PS-03: roept meld_af aan met alleen het deelnemer-ID', async () => {
    const sb = nepSupabase({ data: { id: 'd1' }, error: null })
    await meldAfInDatabase(sb, 'd1')
    expect(MELD_AF_RPC).toBe('meld_af')
    expect(sb.rpc).toHaveBeenCalledWith('meld_af', { p_deelnemer_id: 'd1' })
    expect(sb.keten.maybeSingle).toHaveBeenCalled()
  })
  it('PS-04: geeft het record terug, of null bij leeg resultaat', async () => {
    expect(await meldAfInDatabase(nepSupabase({ data: { id: 'd1', actief: false }, error: null }), 'd1'))
      .toEqual({ id: 'd1', actief: false })
    expect(await meldAfInDatabase(nepSupabase({ data: null, error: null }), 'd1')).toBeNull()
  })
  it('PS-05: gooit een databasefout door', async () => {
    const fout = { message: 'NIET_GESTORT: afmelden kan pas na een storting' }
    await expect(meldAfInDatabase(nepSupabase({ error: fout }), 'd1')).rejects.toBe(fout)
  })
})

describe('PS-06: de client bepaalt geen tijdstippen', () => {
  it('stuurt geen gesloten_op of afgemeld_op mee', async () => {
    const sb = nepSupabase()
    await sluitPotjeInDatabase(sb, 'p1')
    await meldAfInDatabase(sb, 'd1')
    for (const [, args] of sb.rpc.mock.calls) {
      expect(Object.keys(args)).not.toContain('gesloten_op')
      expect(Object.keys(args)).not.toContain('afgemeld_op')
    }
  })
})
