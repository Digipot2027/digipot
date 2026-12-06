-- Noodprocedure: traject 12 stap B terugdraaien (20261206000100).
-- Alleen gebruiken als web of app na stap B niet meer kan sluiten, afmelden,
-- deelnemen of storten. Herstelt de rechten en policies van vóór stap B
-- (stand 20261205000300). De RPC's uit stap A blijven bestaan.
-- Let op: dit opent de gaten I11–I13 weer. Zo kort mogelijk laten staan.

GRANT INSERT, UPDATE ON public.potjes TO anon, authenticated;
GRANT INSERT, UPDATE ON public.deelnemers TO anon, authenticated;
GRANT INSERT, DELETE ON public.transacties TO anon, authenticated;

DROP POLICY IF EXISTS potjes_update_sluiten ON public.potjes;
CREATE POLICY potjes_update_sluiten ON public.potjes
  FOR UPDATE TO anon, authenticated
  USING (
    status = 'open'
    AND EXISTS (
      SELECT 1 FROM public.deelnemers d
      WHERE d.potje_id = potjes.id
        AND d.actief = true
        AND is_mijn_deelnemer(d.user_id, d.device_id)
    )
  )
  WITH CHECK (status = 'gesloten');

DROP POLICY IF EXISTS deelnemers_update ON public.deelnemers;
CREATE POLICY deelnemers_update ON public.deelnemers
  FOR UPDATE TO anon, authenticated
  USING  (is_mijn_deelnemer(user_id, device_id))
  WITH CHECK (is_mijn_deelnemer(user_id, device_id));

DROP POLICY IF EXISTS transacties_delete ON public.transacties;
CREATE POLICY transacties_delete ON public.transacties
  FOR DELETE TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.deelnemers d
      WHERE d.id = transacties.deelnemer_id
        AND d.potje_id = transacties.potje_id
        AND is_mijn_deelnemer(d.user_id, d.device_id)
    )
    AND rls.potje_is_open(potje_id)
  );

-- De UNIQUE (potje_id, user_id) mag blijven staan: geen client maakt dubbele deelnemers.
