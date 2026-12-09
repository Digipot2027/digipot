-- 20261209190000_lifecycle_edge_functions_opheffen.sql
-- Traject 14 / securityreview 2026-12-09 — L2 (SCHULD J5).
--
-- De Edge Functions lifecycle-sluiten, -verwijderen en -keepalive deden werk
-- dat pg_cron al direct in SQL doet:
--   digipot-sluit-verlopen-potjes  -> lifecycle_sluit_verlopen_potjes()
--   digipot-verwijder-oude-potjes  -> lifecycle_verwijder_oude_potjes()
-- De keepalive is overbodig: de dagelijkse health check (health.yml) en de
-- externe uptime-monitor houden het project actief.
--
-- De functies draaiden met verify_jwt uit, vergeleken het cron-secret niet in
-- constante tijd en gaven databasefoutteksten terug. Deze migratie haalt de
-- aanroepende kant weg: de drie cronjobs, de hulpfunctie die ze aanriep en de
-- twee Vault-secrets (waaronder de ingetrokken legacy service_role-JWT).
-- De Edge Functions zelf worden in het Supabase-dashboard verwijderd
-- (zie supabase/migrations/README.md).
--
-- Idempotent: veilig op een database waar (een deel van) dit niet bestaat,
-- zoals Digipot-test.

DO $$
DECLARE
  j text;
BEGIN
  FOREACH j IN ARRAY ARRAY[
    'digipot-lifecycle-sluiten',
    'digipot-lifecycle-verwijderen',
    'digipot-lifecycle-keepalive'
  ] LOOP
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = j) THEN
      PERFORM cron.unschedule(j);
    END IF;
  END LOOP;
END;
$$;

DROP FUNCTION IF EXISTS public.digipot_roep_lifecycle_aan(text);

DELETE FROM vault.secrets
 WHERE name IN ('digipot_service_role_jwt', 'digipot_cron_secret');
