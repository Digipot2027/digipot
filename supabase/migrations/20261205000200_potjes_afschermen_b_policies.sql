-- 20261205000200_potjes_afschermen_b_policies.sql
-- Traject 11 / SCHULD I9 — stap B: lezen alleen voor deelnemers.
--
-- Toegepast 2026-12-05 na de deploy. Aangevuld door 20261205000300 (eigen rij).
-- PAS TOEPASSEN NA de deploy van web en app die potje_voor_deelname gebruiken
-- (stap A + code). Terugdraaien: zie supabase/noodprocedures/potjes_afschermen_b_terugdraaien.sql.
--
-- Vóór: SELECT op potjes, deelnemers en transacties stond open (USING true, E7):
--   met de publieke anon key kon iedereen álle potjes met namen en bedragen opvragen.
-- Na:  alleen potjes waarvan je (met je anonieme sessie) deelnemer bent.
--   Niet-deelnemers met de link gebruiken public.potje_voor_deelname(id).

-- ── SELECT ───────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS potjes_select ON public.potjes;
CREATE POLICY potjes_select ON public.potjes
  FOR SELECT TO anon, authenticated
  USING (rls.is_deelnemer_van(id));

DROP POLICY IF EXISTS deelnemers_select ON public.deelnemers;
CREATE POLICY deelnemers_select ON public.deelnemers
  FOR SELECT TO anon, authenticated
  USING (rls.is_deelnemer_van(potje_id));

DROP POLICY IF EXISTS transacties_select ON public.transacties;
CREATE POLICY transacties_select ON public.transacties
  FOR SELECT TO anon, authenticated
  USING (rls.is_deelnemer_van(potje_id));

-- ── INSERT/DELETE: verwijzingen naar potjes via hulpfunctie ──────────────────
-- Anders ziet een niet-deelnemer het potje niet (RLS) en faalt zijn deelname.
DROP POLICY IF EXISTS deelnemers_insert ON public.deelnemers;
CREATE POLICY deelnemers_insert ON public.deelnemers
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    rls.potje_is_open(potje_id)
    AND auth.uid() IS NOT NULL
    AND user_id = auth.uid()
  );

DROP POLICY IF EXISTS transacties_insert ON public.transacties;
CREATE POLICY transacties_insert ON public.transacties
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.deelnemers d
      WHERE d.id = transacties.deelnemer_id
        AND d.potje_id = transacties.potje_id
        AND d.actief = true
        AND is_mijn_deelnemer(d.user_id, d.device_id)
    )
    AND rls.potje_is_open(potje_id)
    AND (
      SELECT count(*) FROM public.transacties t
      JOIN public.deelnemers d ON d.id = t.deelnemer_id
      WHERE d.user_id = auth.uid() AND t.aangemaakt_op > now() - interval '1 minute'
    ) < 10
  );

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
