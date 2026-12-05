import { useState, useEffect, useCallback, useRef } from 'react'
import { AppState } from 'react-native'
import { supabase, sessieKlaar } from '../supabaseClient'
import { logFout } from '../utils/logFout'
import { metTimeout } from '@digipot/shared/requestTimeout'
import { GAST_RPC, naarGastWeergave, isNietGevonden } from '@digipot/shared/gastToegang'
import {
  voegDeelnemerToe, werkDeelnemerBij, voegTransactieToe, verwijderTransactie,
} from '@digipot/shared/realtimeReducers'

/**
 * usePotje (app) — laadt één potje en houdt het live bij.
 *
 * Zelfde queries en realtime-abonnementen als web/src/hooks/usePotje.js; de
 * reducers komen uit @digipot/shared/realtimeReducers. Verschillen met web:
 *   - geen window online/offline-events: verbindingsstatus komt uit de
 *     status van het realtime-kanaal;
 *   - bij terugkeer naar de voorgrond (AppState 'active') wordt alles opnieuw
 *     geladen, omdat het OS de WebSocket op de achtergrond kan pauzeren en er
 *     dan events gemist zijn;
 *   - `herlaad()` voor pull-to-refresh.
 *
 * Schrijfacties staan in acties/potjeActies.js; na deelnemen en afmelden
 * werkt het scherm de lokale state bij via setDeelnemer/setDeelnemers.
 *
 * @param {string} potjeId - gevalideerde UUID
 */
export function usePotje(potjeId) {
  const [potje, setPotje] = useState(null)
  const [deelnemers, setDeelnemers] = useState([])
  const [transacties, setTransacties] = useState([])
  const [deelnemer, setDeelnemer] = useState(null)
  const [laden, setLaden] = useState(true)
  const [verversen, setVerversen] = useState(false)
  const [fout, setFout] = useState('')
  const [online, setOnline] = useState(true)
  const actief = useRef(true)

  const laadData = useCallback(async () => {
    try {
      await sessieKlaar
      const [
        { data: p, error: pe },
        { data: d, error: de },
        { data: t, error: te },
        { data: authData },
      ] = await Promise.all([
        metTimeout(supabase.from('potjes').select('*').eq('id', potjeId).single()),
        metTimeout(supabase.from('deelnemers').select('*').eq('potje_id', potjeId).order('aangemaakt_op')),
        metTimeout(supabase.from('transacties').select('*').eq('potje_id', potjeId).order('aangemaakt_op')),
        supabase.auth.getUser(),
      ])

      // Traject 11 (I9): niet-deelnemers lezen via de RPC (namen, geen bedragen)
      if (pe && isNietGevonden(pe)) {
        const { data: info, error: ie } = await metTimeout(supabase.rpc(GAST_RPC, { p_id: potjeId }))
        if (ie) throw ie
        const gast = naarGastWeergave(info)
        if (!gast) throw pe
        if (!actief.current) return
        setPotje(gast.potje)
        setDeelnemers(gast.deelnemers)
        setTransacties(gast.transacties)
        setDeelnemer(null)
        setFout('')
        return
      }
      if (pe) throw pe
      if (de) throw de
      if (te) throw te
      if (!actief.current) return

      setPotje(p)
      setDeelnemers(d)
      setTransacties(t)
      setFout('')

      const userId = authData?.user?.id ?? null
      setDeelnemer(userId ? (d.find(x => x.user_id === userId) ?? null) : null)
    } catch (e) {
      if (!actief.current) return
      const vertaald = logFout(e, { component: 'usePotje', actie: 'laadData' })
      setFout(vertaald || 'Dit potje bestaat niet. Controleer de link.')
    } finally {
      if (actief.current) setLaden(false)
    }
  }, [potjeId])

  const herlaad = useCallback(async () => {
    setVerversen(true)
    await laadData()
    if (actief.current) setVerversen(false)
  }, [laadData])

  useEffect(() => {
    actief.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    laadData()

    // Pas abonneren als de anonieme sessie er is: anders joint het kanaal als
    // 'anon' en filtert RLS de events weg.
    let kanaal = null
    sessieKlaar.then(() => {
      if (!actief.current) return
      kanaal = supabase
        .channel(`potje-${potjeId}`)
        .on('postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'potjes', filter: `id=eq.${potjeId}` },
          payload => { if (payload.new) setPotje(payload.new) })
        .on('postgres_changes',
          { event: 'DELETE', schema: 'public', table: 'potjes', filter: `id=eq.${potjeId}` },
          () => {
            setPotje(null)
            setFout('Dit potje is verwijderd. Na 7 dagen worden potjes automatisch opgeruimd.')
          })
        .on('postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'deelnemers', filter: `potje_id=eq.${potjeId}` },
          payload => setDeelnemers(prev => voegDeelnemerToe(prev, payload.new)))
        .on('postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'deelnemers', filter: `potje_id=eq.${potjeId}` },
          payload => {
            setDeelnemers(prev => werkDeelnemerBij(prev, payload.new))
            setDeelnemer(prev => (payload.new && prev?.id === payload.new.id) ? payload.new : prev)
          })
        .on('postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'transacties', filter: `potje_id=eq.${potjeId}` },
          payload => setTransacties(prev => voegTransactieToe(prev, payload.new)))
        .on('postgres_changes',
          { event: 'DELETE', schema: 'public', table: 'transacties', filter: `potje_id=eq.${potjeId}` },
          payload => setTransacties(prev => verwijderTransactie(prev, payload.old)))
        .subscribe(status => setOnline(status === 'SUBSCRIBED'))
    })

    const appStatus = AppState.addEventListener('change', status => {
      if (status === 'active') laadData()
    })

    return () => {
      actief.current = false
      appStatus.remove()
      if (kanaal) supabase.removeChannel(kanaal)
    }
  }, [potjeId, laadData])

  return {
    potje, deelnemers, transacties, deelnemer, laden, verversen, fout, online, herlaad,
    setDeelnemer, setDeelnemers,
  }
}
