-- NIET automatisch toepassen. Noodprocedure: herstelt de policies van vóór stap B
-- (E7: lezen open) als na stap B iets onverwachts stukgaat.
DROP POLICY IF EXISTS potjes_select ON public.potjes;
CREATE POLICY potjes_select ON public.potjes FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS deelnemers_select ON public.deelnemers;
CREATE POLICY deelnemers_select ON public.deelnemers FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS transacties_select ON public.transacties;
CREATE POLICY transacties_select ON public.transacties FOR SELECT TO anon, authenticated USING (true);
-- De INSERT/DELETE-policies van stap B zijn functioneel gelijk aan de oude en kunnen blijven staan.
