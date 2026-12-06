-- 20261205203839_anonieme_gebruikers_opruimen.sql
-- SCHULD I10 — bewaartermijn anonieme gebruikers.
--
-- Toegepast in productie op 2026-12-05 via apply_migration, maar dit bestand
-- ontbrak in de repo (gevonden in de review van 2026-12-05). Teruggezet in
-- traject 12, letterlijk zoals in supabase_migrations.schema_migrations.
--
-- Elke bezoeker krijgt een anonieme Supabase-gebruiker. Wie nergens deelnemer
-- is (meer) — bijv. omdat zijn potjes na 7 dagen zijn opgeruimd — wordt na
-- 30 dagen verwijderd. Max. 500 per run.

CREATE SCHEMA IF NOT EXISTS internal;

CREATE OR REPLACE FUNCTION internal.verwijder_oude_anonieme_gebruikers()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  aantal integer;
BEGIN
  WITH kandidaten AS (
    SELECT u.id
    FROM auth.users u
    WHERE u.is_anonymous
      AND u.created_at < NOW() - INTERVAL '30 days'
      AND NOT EXISTS (SELECT 1 FROM public.deelnemers d WHERE d.user_id = u.id)
    ORDER BY u.created_at
    LIMIT 500
  )
  DELETE FROM auth.users WHERE id IN (SELECT id FROM kandidaten);
  GET DIAGNOSTICS aantal = ROW_COUNT;
  RETURN aantal;
END;
$$;

REVOKE ALL ON FUNCTION internal.verwijder_oude_anonieme_gebruikers() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION internal.verwijder_oude_anonieme_gebruikers() TO postgres;

SELECT cron.unschedule('digipot-anonieme-gebruikers-opschonen')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'digipot-anonieme-gebruikers-opschonen');

SELECT cron.schedule(
  'digipot-anonieme-gebruikers-opschonen',
  '50 3 * * *',
  $$ SELECT internal.verwijder_oude_anonieme_gebruikers(); $$
);

COMMENT ON FUNCTION internal.verwijder_oude_anonieme_gebruikers() IS
  'Bewaartermijn anonieme gebruikers: verwijdert er dagelijks max. 500 die ouder zijn dan 30 dagen '
  'en nergens deelnemer zijn. pg_cron 03:50 UTC. SCHULD I10.';
