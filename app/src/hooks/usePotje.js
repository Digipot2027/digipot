import { useState, useEffect, useCallback, useRef } from 'react'
import { AppState } from 'react-native'
import { supabase, sessieKlaar } from '../supabaseClient'
import { logFout } from '../utils/logFout'
import { metTimeout } from '@digipot/shared/requestTimeout'
import { GAST_RPC, naarGastWeergave, isNietGevonden } from '@digipot/shared/gastToegang'
import { uniekeKanaalNaam, maakKanaalStatusHandler, maakDatabaseKlaarHandler, maakLaadVolgorde } from '@digipot/shared/realtimeKanaal'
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
 * Realtime-kanaal: elke hook-instantie krijgt een eigen kanaalnaam
 * (uniekeKanaalNaam). In de app blijft SchermPotje in de navigatiestack staan
 * als SchermStorten erbovenop opent; beide gebruiken usePotje voor hetzelfde
 * potje. Met één gedeelde naam gaf supabase.channel() het al gesubscribede
 * kanaal terug en gooide .on() een fout (Sentry DIGIPOT-APP-1).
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
  // Een ouder resultaat overschrijft nooit een nieuwer (zie maakLaadVolgorde).
  const [volgorde] = useState(maakLaadVolgorde)

  const laadData = useCallback(async () => {
    const nr = volgorde.start()
    let toegepast = false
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
        if (!actief.current || !volgorde.magToepassen(nr)) return
        toegepast = true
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
      if (!actief.current || !volgorde.magToepassen(nr)) return
      toegepast = true

      setPotje(p)
      setDeelnemers(d)
      setTransacties(t)
      setFout('')

      const userId = authData?.user?.id ?? null
      setDeelnemer(userId ? (d.find(x => x.user_id === userId) ?? null) : null)
    } catch (e) {
      if (!actief.current || !volgorde.magToepassen(nr)) return
      toegepast = true
      const vertaald = logFout(e, { component: 'usePotje', actie: 'laadData' })
      setFout(vertaald || 'Dit potje bestaat niet. Controleer de link.')
    } finally {
      // Alleen een toegepaste load beëindigt het laden (zie web, e2e PW-1b);
      // de eerste die klaar is telt, latere herlaadbeurten houden niets vast.
      if (actief.current && toegepast) setLaden(false)
    }
  }, [potjeId, volgorde])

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
    // `gestopt` hoort bij déze effect-run. actief.current is gedeeld tussen
    // runs: na een cleanup + nieuwe run staat die weer op true, waardoor een
    // late then() van de oude run anders alsnog een kanaal zou openen dat
    // nooit wordt opgeruimd.
    let gestopt = false
    let kanaal = null
    sessieKlaar.then(() => {
      if (gestopt || !actief.current) return
      kanaal = supabase
        .channel(uniekeKanaalNaam(`potje-${potjeId}`))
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
        // Bij elke SUBSCRIBED opnieuw laden: vangt wijzigingen tussen de eerste
        // load en het abonnement, en tijdens een verbroken verbinding.
        // SUBSCRIBED komt vóór de databasekoppeling klaar is: pas het system-bericht
        // 'postgres_changes ok' garandeert dat er geen events meer gemist worden (PW-13b).
        .on('system', {}, maakDatabaseKlaarHandler({ herlaad: laadData }))
        .subscribe(maakKanaalStatusHandler({ herlaad: laadData, setOnline }))
    })

    const appStatus = AppState.addEventListener('change', status => {
      if (status === 'active') laadData()
    })

    return () => {
      gestopt = true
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
