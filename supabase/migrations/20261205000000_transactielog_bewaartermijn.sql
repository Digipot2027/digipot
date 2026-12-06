-- 20261205000000_transactielog_bewaartermijn.sql
-- Traject 10 / SCHULD I8: bewaartermijn voor transacties_log.
--
-- Probleem: transacties_log (B2, 2026-04-21) legt elke verwijderde transactie
-- vast, ook bij het automatisch opruimen van potjes na 7 dagen (CASCADE). De log
-- had geen bewaartermijn: bedragen en tijdstippen bleven onbeperkt bewaard.
-- Dat strookt niet met de privacyverklaring (gegevens na 7 dagen weg) en met
-- AVG art. 5 lid 1 onder e (opslagbeperking).
--
-- Oplossing: dagelijks (03:45 UTC) logregels ouder dan 30 dagen verwijderen.
-- 30 dagen is genoeg om een fout of misbruik na te gaan.
--
-- Toegepast in productie op 2026-12-05 (cron-job digipot-transactielog-opschonen actief).

CREATE SCHEMA IF NOT EXISTS internal;

CREATE OR REPLACE FUNCTION internal.verwijder_oude_transactielog()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM public.transacties_log
  WHERE verwijderd_op < NOW() - INTERVAL '30 days';
END;
$$;

REVOKE ALL ON FUNCTION internal.verwijder_oude_transactielog() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION internal.verwijder_oude_transactielog() TO postgres;

SELECT cron.unschedule('digipot-transactielog-opschonen')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'digipot-transactielog-opschonen');

SELECT cron.schedule(
  'digipot-transactielog-opschonen',
  '45 3 * * *',
  $$ SELECT internal.verwijder_oude_transactielog(); $$
);

COMMENT ON FUNCTION internal.verwijder_oude_transactielog() IS
  'Bewaartermijn transacties_log: verwijdert regels ouder dan 30 dagen. '
  'Aangeroepen via pg_cron (dagelijks 03:45 UTC). SCHULD I8, traject 10.';
