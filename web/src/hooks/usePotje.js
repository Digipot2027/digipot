import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabaseClient'
import { logFout } from '../utils/logFout'
import { metTimeout } from '@digipot/shared/requestTimeout'
import { GAST_RPC, naarGastWeergave, isNietGevonden } from '@digipot/shared/gastToegang'
import { uniekeKanaalNaam, maakKanaalStatusHandler, maakDatabaseKlaarHandler, maakLaadVolgorde } from '@digipot/shared/realtimeKanaal'
import {
  voegDeelnemerToe, werkDeelnemerBij, voegTransactieToe, verwijderTransactie,
} from '@digipot/shared/realtimeReducers'

/**
 * usePotje — laadt en synchroniseert alle data voor één potje.
 *
 * Realtime-abonnementen (vijf events):
 *   potjes     UPDATE  — potjestatus, gesloten_op, enz.
 *   potjes     DELETE  — potje verwijderd door lifecycle-cron
 *   deelnemers INSERT  — nieuwe deelnemer
 *   deelnemers UPDATE  — bijv. actief → false bij afmelden
 *   transacties INSERT — nieuwe storting of betaling
 *   transacties DELETE — undo van eigen transactie (SEC-L2)
 *
 * Issue 8 fix (2026-04-12): aparte abonnementen voor UPDATE en DELETE op
 * potjes zodat payload.new nooit undefined is bij setPotje().
 *
 * SEC-L2: DELETE-abonnement op transacties geeft bij actieve RLS alleen
 * payload.old.id terug. De reducer filtert op dat id.
 *
 * Fase 4 (2026-04-25): device_id-herkenning volledig verwijderd.
 * Deelnemer-herkenning uitsluitend via auth.uid() → user_id match.
 *
 * Traject 11 (2026-12-05): niet-deelnemers krijgen het potje via de RPC
 * potje_voor_deelname (namen, geen bedragen) — zie @digipot/shared/gastToegang.
 *
 * Gemiste updates (2026-12-11, e2e PW-12): bij elke SUBSCRIBED (eerste keer
 * én na herverbinden) wordt de data opnieuw geladen, zodat wijzigingen tussen
 * de eerste load en het abonnement niet verloren gaan. Een ouder resultaat
 * overschrijft nooit een nieuwer; de eerste toegepaste load beëindigt het
 * laden (maakLaadVolgorde, TO 9.28).
 *
 * Databasekoppeling klaar (2026-12-12, e2e PW-13b): SUBSCRIBED komt binnen
 * vóór de server de databasekoppeling heeft opgezet. Een wijziging in dat
 * tussenstuk gaf geen event en kon ook de herlaadbeurt bij SUBSCRIBED missen.
 * Daarom ook opnieuw laden op het system-bericht 'postgres_changes ok'
 * (maakDatabaseKlaarHandler, TO 9.41).
 *
 * Traject 7 (2026-12-05): reducers verplaatst naar @digipot/shared/realtimeReducers
 * (gedeeld met de native app).
 *
 * @param {string} potjeId - UUID van het potje (uit useParams)
 */
export function usePotje(potjeId) {
  const [potje, setPotje] = useState(null)
  const [deelnemers, setDeelnemers] = useState([])
  const [transacties, setTransacties] = useState([])
  const [deelnemer, setDeelnemer] = useState(null)
  const [laden, setLaden] = useState(true)
  const [fout, setFout] = useState('')
  const [online, setOnline] = useState(true)
  const [volgorde] = useState(maakLaadVolgorde)

  // ── Initiële datalaad ────────────────────────────────────────────────────────
  const laadData = useCallback(async () => {
    const nr = volgorde.start()
    let toegepast = false
    try {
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

      // Traject 11 (I9): alleen deelnemers mogen een potje lezen. Geen rij
      // (PGRST116) = bestaat niet óf je doet nog niet mee → gast-route via RPC.
      if (pe && isNietGevonden(pe)) {
        const { data: info, error: ie } = await metTimeout(supabase.rpc(GAST_RPC, { p_id: potjeId }))
        if (ie) throw ie
        const gast = naarGastWeergave(info)
        if (!gast) throw pe
        if (!volgorde.magToepassen(nr)) return
        toegepast = true
        setPotje(gast.potje)
        setDeelnemers(gast.deelnemers)
        setTransacties(gast.transacties)
        setFout('')
        return
      }
      if (pe) throw pe
      if (de) throw de
      if (te) throw te
      if (!volgorde.magToepassen(nr)) return
      toegepast = true

      setPotje(p)
      setDeelnemers(d)
      setTransacties(t)
      setFout('')

      // Deelnemer-herkenning via auth.uid()
      const userId = authData?.user?.id ?? null
      const bekende = userId ? (d.find(x => x.user_id === userId) ?? null) : null
      if (bekende) setDeelnemer(bekende)
    } catch (e) {
      if (!volgorde.magToepassen(nr)) return
      toegepast = true
      const vertaald = logFout(e, { component: 'usePotje', actie: 'laadData' })
      setFout(vertaald || 'Dit potje bestaat niet. Controleer de link.')
    } finally {
      // Alleen een toegepaste load beëindigt het laden: anders staat laden=false
      // terwijl potje/deelnemer nog leeg zijn (e2e PW-1b). De eerste die klaar
      // is telt; een latere herlaadbeurt houdt het laadscherm niet vast.
      if (toegepast) setLaden(false)
    }
  }, [potjeId, volgorde])

  // ── Realtime abonnementen + online/offline ───────────────────────────────────
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    laadData()

    const kanaal = supabase
      .channel(uniekeKanaalNaam(`potje-${potjeId}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'potjes', filter: `id=eq.${potjeId}` },
        payload => setPotje(payload.new)
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'potjes', filter: `id=eq.${potjeId}` },
        () => {
          setPotje(null)
          setFout('Dit potje is verwijderd. Na 7 dagen worden potjes automatisch opgeruimd.')
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'deelnemers', filter: `potje_id=eq.${potjeId}` },
        payload => setDeelnemers(prev => voegDeelnemerToe(prev, payload.new))
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'deelnemers', filter: `potje_id=eq.${potjeId}` },
        payload => {
          setDeelnemers(prev => werkDeelnemerBij(prev, payload.new))
          setDeelnemer(prev => (payload.new && prev?.id === payload.new.id) ? payload.new : prev)
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'transacties', filter: `potje_id=eq.${potjeId}` },
        payload => setTransacties(prev => voegTransactieToe(prev, payload.new))
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'transacties', filter: `potje_id=eq.${potjeId}` },
        payload => setTransacties(prev => verwijderTransactie(prev, payload.old))
      )
      // SUBSCRIBED komt vóór de databasekoppeling klaar is: pas het system-bericht
      // 'postgres_changes ok' garandeert dat er geen events meer gemist worden (PW-13b).
      .on('system', {}, maakDatabaseKlaarHandler({ herlaad: laadData }))
      .subscribe(maakKanaalStatusHandler({ herlaad: laadData, setOnline }))

    function handleOnline()  { setOnline(true)  }
    function handleOffline() { setOnline(false) }
    window.addEventListener('online',  handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      supabase.removeChannel(kanaal)
      window.removeEventListener('online',  handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [potjeId, laadData])

  return {
    potje,
    deelnemers,
    transacties,
    deelnemer,
    setDeelnemer,
    setDeelnemers,
    setTransacties,
    laden,
    fout,
    online,
  }
}
