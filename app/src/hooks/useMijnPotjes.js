import { useState, useCallback } from 'react'
import { useFocusEffect } from 'expo-router'
import { metTimeout } from '@digipot/shared/requestTimeout'
import { verrijkMijnPotjes } from '@digipot/shared/mijnPotjes'
import { supabase, sessieKlaar } from '../supabaseClient'
import { logFout } from '../utils/logFout'

/**
 * useMijnPotjes (app) — potjes waaraan deze gebruiker deelneemt (S2/S3).
 *
 * Verschil met web: "mijn" potjes worden bepaald via deelnemers.user_id =
 * auth.uid() — dezelfde sleutel waarmee RLS en het Overzicht de eigen
 * deelnemer herkennen. Web zoekt (nog) op device_id en profielnaam; zoeken op
 * naam vindt ook potjes van naamgenoten (SCHULD I7).
 *
 * Laadt opnieuw zodra het scherm in beeld komt (useFocusEffect) en via
 * pull-to-refresh; geen realtime nodig voor een lijstoverzicht.
 *
 * @param {'open'|'gesloten'} status
 */
export function useMijnPotjes(status) {
  const [potjes, setPotjes] = useState([])
  const [laden, setLaden] = useState(true)
  const [verversen, setVerversen] = useState(false)
  const [fout, setFout] = useState('')

  const laad = useCallback(async () => {
    try {
      await sessieKlaar
      const { data: { user } } = await supabase.auth.getUser()
      const userId = user?.id
      if (!userId) { setPotjes([]); return }

      const { data: mijn, error: me } = await metTimeout(
        supabase.from('deelnemers').select('id, potje_id').eq('user_id', userId))
      if (me) throw me
      const potjeIds = [...new Set((mijn ?? []).map(d => d.potje_id))]
      if (potjeIds.length === 0) { setPotjes([]); setFout(''); return }

      const kolom = status === 'open' ? 'aangemaakt_op' : 'gesloten_op'
      const { data: gevonden, error: pe } = await metTimeout(
        supabase.from('potjes').select('*').in('id', potjeIds).eq('status', status).order(kolom, { ascending: false }))
      if (pe) throw pe
      if (!gevonden?.length) { setPotjes([]); setFout(''); return }

      const ids = gevonden.map(p => p.id)
      const [{ data: deelnemers, error: de }, { data: transacties, error: te }] = await Promise.all([
        metTimeout(supabase.from('deelnemers').select('*').in('potje_id', ids)),
        metTimeout(supabase.from('transacties').select('*').in('potje_id', ids)),
      ])
      if (de) throw de
      if (te) throw te

      setPotjes(verrijkMijnPotjes(gevonden, deelnemers, transacties, status, d => d.user_id === userId))
      setFout('')
    } catch (e) {
      setFout(logFout(e, { component: 'useMijnPotjes', actie: `laad_${status}` }))
    } finally {
      setLaden(false)
    }
  }, [status])

  useFocusEffect(useCallback(() => { laad() }, [laad]))

  const herlaad = useCallback(async () => {
    setVerversen(true)
    await laad()
    setVerversen(false)
  }, [laad])

  return { potjes, laden, verversen, fout, herlaad }
}
