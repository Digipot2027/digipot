-- 20261206000100_schrijfrechten_b_rechten.sql
-- Traject 12 / SCHULD I11–I13 — stap B: schrijfrechten intrekken.
--
-- PAS TOEPASSEN NA de deploy van web en app die sluit_potje en meld_af gebruiken
-- (stap A + code). Terugdraaien: supabase/noodprocedures/schrijfrechten_b_terugdraaien.sql.
--
-- Wat dit dicht (review 2026-12-05):
--   I11  UPDATE op potjes/deelnemers stond op alle kolommen open. Wie sloot,
--        koos zelf gesloten_op; een deelnemer kon ook ná sluiting actief,
--        afgemeld_op, aangemaakt_op en potje_id van zijn eigen record wijzigen
--        en zo de eindafrekening sturen. → Geen directe UPDATE meer; alleen de
--        RPC's sluit_potje en meld_af (stap A).
--   I12  DELETE op transacties bestond nog voor de in april verwijderde undo.
--        V2 (saldotrigger) werkt alleen bij INSERT: een eigen storting
--        verwijderen ná een betaling liet het potje negatief achter.
--        → DELETE ingetrokken.
--   I13  INSERT stond op alle kolommen open: aangemaakt_op meegeven omzeilde
--        de rate-limit (telt alleen de laatste minuut) en sturde wasActiefOp();
--        bij deelnemers ook actief/afgemeld_op. → Kolomrechten.
--        Plus: één deelnemer per sessie per potje (UNIQUE potje_id, user_id);
--        de oude UNIQUE (potje_id, device_id) beschermt niet meer nu device_id
--        NULL is.

-- ── potjes ───────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS potjes_update_sluiten ON public.potjes;
REVOKE UPDATE ON public.potjes FROM anon, authenticated;

REVOKE INSERT ON public.potjes FROM anon, authenticated;
GRANT INSERT (id, naam, status, valuta) ON public.potjes TO anon, authenticated;
-- status blijft insertbaar (health check stuurt 'open' mee); potjes_insert
-- dwingt status = 'open' af.

-- ── deelnemers ───────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS deelnemers_update ON public.deelnemers;
REVOKE UPDATE ON public.deelnemers FROM anon, authenticated;

REVOKE INSERT ON public.deelnemers FROM anon, authenticated;
GRANT INSERT (id, potje_id, naam, user_id) ON public.deelnemers TO anon, authenticated;

ALTER TABLE public.deelnemers
  DROP CONSTRAINT IF EXISTS deelnemers_potje_id_user_id_key;
ALTER TABLE public.deelnemers
  ADD CONSTRAINT deelnemers_potje_id_user_id_key UNIQUE (potje_id, user_id);

-- ── transacties ──────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS transacties_delete ON public.transacties;
REVOKE DELETE ON public.transacties FROM anon, authenticated;

REVOKE INSERT ON public.transacties FROM anon, authenticated;
GRANT INSERT (potje_id, deelnemer_id, type, bedrag, idempotency_key)
  ON public.transacties TO anon, authenticated;

COMMENT ON TABLE public.potjes IS
  'GRANT (traject 12, 2026-12-06): SELECT; INSERT op (id, naam, status, valuta). '
  'Geen UPDATE/DELETE: sluiten via RPC sluit_potje.';
COMMENT ON TABLE public.deelnemers IS
  'GRANT (traject 12, 2026-12-06): SELECT; INSERT op (id, potje_id, naam, user_id). '
  'Geen UPDATE/DELETE: afmelden via RPC meld_af. UNIQUE (potje_id, user_id).';
COMMENT ON TABLE public.transacties IS
  'GRANT (traject 12, 2026-12-06): SELECT; INSERT op (potje_id, deelnemer_id, type, bedrag, idempotency_key). '
  'Immutable: geen UPDATE, geen DELETE.';
