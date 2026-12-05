import { describe, it, expect, vi, beforeEach } from 'vitest'
import { deelnemen, registreerTransactie, sluitPotje, meldAf } from '../src/acties/potjeActies'

/** Nep-Supabase: registreert de querybouw en geeft `resultaat` terug. */
function nepSupabase({ resultaat = { error: null }, userId = 'user-1' } = {}) {
  const log = []
  const keten = {
    insert: vi.fn(r => { log.push(['insert', r]); return keten }),
    update: vi.fn(r => { log.push(['update', r]); return keten }),
    eq: vi.fn((k, v) => { log.push(['eq', k, v]); return keten }),
    select: vi.fn(() => keten),
    maybeSingle: vi.fn(() => keten),
    then: (ok, nok) => Promise.resolve(resultaat).then(ok, nok),
  }
  return {
    log,
    keten,
    from: vi.fn(tabel => { log.push(['from', tabel]); return keten }),
    auth: { getUser: vi.fn(async () => ({ data: { user: userId ? { id: userId } : null } })) },
  }
}

const ik = { id: 'd1', actief: true }

describe('deelnemen', () => {
  it('voegt een deelnemer toe gekoppeld aan de eigen sessie (SEC-A2)', async () => {
    const sb = nepSupabase()
    const r = await deelnemen({ supabase: sb, potjeId: 'p1', naam: 'Jan', nieuwId: 'n1' })
    expect(sb.log).toContainEqual(['from', 'deelnemers'])
    expect(sb.log).toContainEqual(['insert', { id: 'n1', potje_id: 'p1', naam: 'Jan', user_id: 'user-1' }])
    expect(r).toMatchObject({ id: 'n1', naam: 'Jan', actief: true, afgemeld_op: null })
  })
  it('weigert zonder sessie, zonder insert', async () => {
    const sb = nepSupabase({ userId: null })
    await expect(deelnemen({ supabase: sb, potjeId: 'p1', naam: 'Jan', nieuwId: 'n1' })).rejects.toThrow(/JWT/)
    expect(sb.keten.insert).not.toHaveBeenCalled()
  })
  it('gooit de Supabase-fout door (bijv. naam bezet)', async () => {
    const fout = { message: 'duplicate key value violates unique constraint "deelnemers_potje_id_naam"' }
    await expect(deelnemen({ supabase: nepSupabase({ resultaat: { error: fout } }), potjeId: 'p1', naam: 'Jan', nieuwId: 'n1' }))
      .rejects.toBe(fout)
  })
})

describe('registreerTransactie', () => {
  const basis = { potjeId: 'p1', deelnemer: ik, type: 'storting', bedrag: 10, potSaldo: 0, potjeStatus: 'open', idempotencyKey: 'k1' }

  it('slaat een storting op met idempotency-sleutel', async () => {
    const sb = nepSupabase()
    expect(await registreerTransactie({ supabase: sb, ...basis })).toEqual({ dubbel: false })
    expect(sb.log).toContainEqual(['insert', { potje_id: 'p1', deelnemer_id: 'd1', type: 'storting', bedrag: 10, idempotency_key: 'k1' }])
  })
  it('weigert een betaling boven het saldo zonder insert', async () => {
    const sb = nepSupabase()
    await expect(registreerTransactie({ supabase: sb, ...basis, type: 'betaling', bedrag: 20, potSaldo: 15 }))
      .rejects.toThrow('SALDO_TE_LAAG:15')
    expect(sb.keten.insert).not.toHaveBeenCalled()
  })
  it.each([
    [{ potjeStatus: 'gesloten' }, 'POTJE_GESLOTEN'],
    [{ deelnemer: null }, 'DEELNEMER_ONTBREEKT'],
    [{ deelnemer: { id: 'd1', actief: false } }, 'NIET_ACTIEF'],
  ])('weigert %o met %s', async (extra, code) => {
    await expect(registreerTransactie({ supabase: nepSupabase(), ...basis, ...extra })).rejects.toThrow(code)
  })
  it('herhaalpoging die op de idempotentie-index stuit telt als gelukt', async () => {
    const sb = nepSupabase({ resultaat: { error: { message: 'duplicate key value violates unique constraint "transacties_idempotency_key_unique"' } } })
    expect(await registreerTransactie({ supabase: sb, ...basis })).toEqual({ dubbel: true })
  })
  it('gooit andere fouten door (bijv. V2-trigger)', async () => {
    const sb = nepSupabase({ resultaat: { error: { message: 'SALDO_TE_LAAG:3' } } })
    await expect(registreerTransactie({ supabase: sb, ...basis, type: 'betaling', bedrag: 2, potSaldo: 5 }))
      .rejects.toMatchObject({ message: 'SALDO_TE_LAAG:3' })
  })
})

describe('sluitPotje', () => {
  it('sluit alleen een open potje en legt vast wie sloot', async () => {
    const sb = nepSupabase()
    await sluitPotje({ supabase: sb, potjeId: 'p1', deelnemer: ik })
    const update = sb.log.find(r => r[0] === 'update')[1]
    expect(update).toMatchObject({ status: 'gesloten', gesloten_door: 'd1' })
    expect(sb.log).toContainEqual(['eq', 'id', 'p1'])
    expect(sb.log).toContainEqual(['eq', 'status', 'open'])
  })
  it('weigert een afgemelde deelnemer (FO 4.8)', async () => {
    await expect(sluitPotje({ supabase: nepSupabase(), potjeId: 'p1', deelnemer: { id: 'd1', actief: false } }))
      .rejects.toThrow('NIET_ACTIEF')
  })
  it('weigert zonder deelnemer', async () => {
    await expect(sluitPotje({ supabase: nepSupabase(), potjeId: 'p1', deelnemer: null })).rejects.toThrow('DEELNEMER_ONTBREEKT')
  })
})

describe('meldAf', () => {
  beforeEach(() => vi.useRealTimers())
  it('geeft het bijgewerkte record terug', async () => {
    const sb = nepSupabase({ resultaat: { data: { id: 'd1', actief: false }, error: null } })
    expect(await meldAf({ supabase: sb, deelnemer: ik })).toEqual({ id: 'd1', actief: false })
    expect(sb.log.find(r => r[0] === 'update')[1]).toMatchObject({ actief: false })
  })
  it('geeft null als het record niet meer bestaat', async () => {
    expect(await meldAf({ supabase: nepSupabase({ resultaat: { data: null, error: null } }), deelnemer: ik })).toBeNull()
  })
  it('gooit een Supabase-fout door', async () => {
    const fout = { message: 'x' }
    await expect(meldAf({ supabase: nepSupabase({ resultaat: { error: fout } }), deelnemer: ik })).rejects.toBe(fout)
  })
})
