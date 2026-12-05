-- 20261205000300_potjes_afschermen_c_eigen_deelnemer.sql
-- Traject 11 — correctie op stap B (gevonden door e2e SA2-E3, 2026-12-05).
--
-- Na stap B faalde INSERT ... RETURNING op deelnemers (PostgREST .select() na
-- insert) met 42501: de STABLE-hulpfunctie rls.is_deelnemer_van ziet de rij die
-- in dezelfde instructie wordt ingevoegd nog niet. De eigen deelnemer-rij is
-- daarom altijd zichtbaar via user_id = auth.uid().
DROP POLICY IF EXISTS deelnemers_select ON public.deelnemers;
CREATE POLICY deelnemers_select ON public.deelnemers
  FOR SELECT TO anon, authenticated
  USING ((user_id IS NOT NULL AND user_id = auth.uid()) OR rls.is_deelnemer_van(potje_id));
