import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../supabaseClient'
import { logFout } from '../utils/logFout'
import { metTimeout } from '@digipot/shared/requestTimeout'
import { verrijkMijnPotjes } from '@digipot/shared/mijnPotjes'

/**
 * useMijnPotjes (web) — potjes waaraan deze gebruiker deelneemt, voor de
 * schermen Open potjes (S2) en Gesloten potjes (S3).
 *
 * "Mijn" potjes = potjes met een deelnemer waarvan user_id = auth.uid(): de
 * anonieme sessie van deze browser. Dat is dezelfde sleutel waarmee RLS en het
 * Overzicht de eigen deelnemer herkennen, en hetzelfde als de app (TO 9.31).
 *
 * Tot TO 9.31 zocht web op device_id (sinds D21 altijd leeg) en op profielnaam.
 * Gevolg: zonder profielnaam bleef de lijst leeg, en "mijn verrekening" kon bij
 * een naamgenoot horen (SCHULD I7). De profielnaam speelt hier geen rol meer.
 *
 * Verrijking (aantal deelnemers, potsaldo, mijn verrekening) via de gedeelde
 * `verrijkMijnPotjes`, zodat web en app hetzelfde rekenen.
 *
 * @param {'open'|'gesloten'} status
 */
export function useMijnPotjes(status) {
  const [potjes, setPotjes] = useState([])
  const [laden, setLaden] = useState(true)
  const [fout, setFout] = useState('')
  const [teller, setTeller] = useState(0)

  const potjeIdsRef = useRef([])

  const herlaad = useCallback(() => {
    setFout('')
    setLaden(true)
    setTeller(t => t + 1)
  }, [])

  // ── Datalaad ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    let actief = true

    function zetLeeg() {
      potjeIdsRef.current = []
      if (actief) setPotjes([])
    }

    async function laadPotjes() {
      try {
        const { data: { user } = {} } = await supabase.auth.getUser()
        const userId = user?.id
        if (!userId) { zetLeeg(); return }

        const { data: mijn, error: mError } = await metTimeout(supabase
          .from('deelnemers')
          .select('id, potje_id')
          .eq('user_id', userId))
        if (mError) throw mError

        const potjeIds = [...new Set((mijn ?? []).map(d => d.potje_id))]
        if (potjeIds.length === 0) { zetLeeg(); return }
        potjeIdsRef.current = potjeIds

        const orderKolom = status === 'open' ? 'aangemaakt_op' : 'gesloten_op'
        const { data: gevondenPotjes, error: pError } = await metTimeout(supabase
          .from('potjes')
          .select('*')
          .in('id', potjeIds)
          .eq('status', status)
          .order(orderKolom, { ascending: false }))
        if (pError) throw pError
        if (!gevondenPotjes?.length) { if (actief) setPotjes([]); return }

        const gevondenIds = gevondenPotjes.map(p => p.id)
        const [
          { data: deelnemers, error: dError },
          { data: transacties, error: tError },
        ] = await Promise.all([
          metTimeout(supabase.from('deelnemers').select('*').in('potje_id', gevondenIds)),
          metTimeout(supabase.from('transacties').select('*').in('potje_id', gevondenIds)),
        ])
        if (dError) throw dError
        if (tError) throw tError

        if (actief) {
          setPotjes(verrijkMijnPotjes(gevondenPotjes, deelnemers, transacties, status, d => d.user_id === userId))
        }
      } catch (e) {
        if (actief) setFout(logFout(e, { component: 'useMijnPotjes', actie: 'laadPotjes' }))
      } finally {
        if (actief) setLaden(false)
      }
    }

    laadPotjes()
    return () => { actief = false }
  }, [status, teller])

  // ── Realtime abonnement ───────────────────────────────────────────────────────
  // RLS laat alleen wijzigingen door van potjes waarin je deelnemer bent; het
  // filter op potjeIdsRef beperkt herladen tot de potjes in deze lijst.
  useEffect(() => {
    const kanaal = supabase
      .channel(`mijn-potjes-${status}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'potjes' },
        payload => {
          if (potjeIdsRef.current.includes(payload.new?.id)) herlaad()
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'potjes' },
        payload => {
          const verwijderdId = payload.old?.id
          if (verwijderdId && potjeIdsRef.current.includes(verwijderdId)) {
            setPotjes(prev => prev.filter(p => p.id !== verwijderdId))
            potjeIdsRef.current = potjeIdsRef.current.filter(id => id !== verwijderdId)
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'deelnemers' },
        payload => {
          if (potjeIdsRef.current.includes(payload.new?.potje_id)) herlaad()
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(kanaal) }
  }, [status, herlaad])

  return { potjes, laden, fout, herlaad }
}
