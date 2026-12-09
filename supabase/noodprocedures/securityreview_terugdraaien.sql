-- Noodprocedure: terugdraaien van 20261209000000_securityreview_vergrendeling_en_namen.sql
-- Alleen gebruiken als de nieuwe naamregels legitieme invoer blokkeren.
-- De vergrendeling in de triggers (M2) NIET terugdraaien: zonder lock kan het
-- potsaldo weer onder nul komen.

ALTER TABLE public.deelnemers DROP CONSTRAINT IF EXISTS deelnemers_naam_opgeschoond;
ALTER TABLE public.potjes     DROP CONSTRAINT IF EXISTS potjes_naam_opgeschoond;
DROP INDEX IF EXISTS public.deelnemers_potje_id_naam_lower_key;
