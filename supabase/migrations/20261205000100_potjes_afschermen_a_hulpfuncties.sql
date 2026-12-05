-- 20261205000100_potjes_afschermen_a_hulpfuncties.sql
-- Traject 11 / SCHULD I9 — stap A (additief, verandert geen bestaande rechten).
--
-- Doel van traject 11: SELECT op potjes, deelnemers en transacties beperken tot
-- deelnemers van dat potje (stap B). Voordat dat kan, moeten:
--   1. niet-deelnemers een potje kunnen openen om mee te doen → RPC
--      potje_voor_deelname(id): alleen bij een bekend UUID, zonder bedragen;
--   2. policies die naar een andere tabel kijken dat via SECURITY DEFINER-
--      hulpfuncties doen, anders ziet een niet-deelnemer het potje niet en
--      faalt zijn deelname-INSERT;
--   3. de trigger op max. 20 deelnemers tellen zonder RLS (anders telt een
--      niet-deelnemer 0 en omzeilt hij het maximum).

-- ── Hulpfuncties voor policies (niet via de Data API bereikbaar) ────────────
CREATE SCHEMA IF NOT EXISTS rls;
REVOKE ALL ON SCHEMA rls FROM PUBLIC;
GRANT USAGE ON SCHEMA rls TO anon, authenticated;

CREATE OR REPLACE FUNCTION rls.is_deelnemer_van(p_potje_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.deelnemers
    WHERE potje_id = p_potje_id AND user_id IS NOT NULL AND user_id = auth.uid()
  )
$$;

CREATE OR REPLACE FUNCTION rls.potje_is_open(p_potje_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (SELECT 1 FROM public.potjes WHERE id = p_potje_id AND status = 'open')
$$;

REVOKE ALL ON FUNCTION rls.is_deelnemer_van(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION rls.potje_is_open(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rls.is_deelnemer_van(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION rls.potje_is_open(uuid) TO anon, authenticated;

-- ── Potje openen zonder deelnemer te zijn ───────────────────────────────────
-- Bewust in public (aanroepbaar via de Data API): zo werkt een gedeelde link.
-- Alleen met het exacte UUID (onraadbaar); geeft namen, geen bedragen.
CREATE OR REPLACE FUNCTION public.potje_voor_deelname(p_id uuid)
RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT json_build_object(
    'potje', json_build_object(
      'id', p.id, 'naam', p.naam, 'status', p.status, 'valuta', p.valuta,
      'aangemaakt_op', p.aangemaakt_op, 'gesloten_op', p.gesloten_op
    ),
    'deelnemers', COALESCE((
      SELECT json_agg(json_build_object(
        'id', d.id, 'potje_id', d.potje_id, 'naam', d.naam,
        'actief', d.actief, 'aangemaakt_op', d.aangemaakt_op
      ) ORDER BY d.aangemaakt_op)
      FROM public.deelnemers d WHERE d.potje_id = p.id
    ), '[]'::json)
  )
  FROM public.potjes p
  WHERE p.id = p_id
$$;

REVOKE ALL ON FUNCTION public.potje_voor_deelname(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.potje_voor_deelname(uuid) TO anon, authenticated;

COMMENT ON FUNCTION public.potje_voor_deelname(uuid) IS
  'Traject 11 (I9): potje + deelnemersnamen voor wie de link heeft maar nog geen deelnemer is. '
  'Geen bedragen. SECURITY DEFINER, alleen op exact UUID.';

-- ── Max. 20 deelnemers: tellen zonder RLS ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.controleer_max_deelnemers()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  huidig_aantal INTEGER;
BEGIN
  SELECT COUNT(*) INTO huidig_aantal
  FROM public.deelnemers
  WHERE potje_id = NEW.potje_id;

  IF huidig_aantal >= 20 THEN
    RAISE EXCEPTION 'MAX_DEELNEMERS: dit potje heeft het maximum van 20 deelnemers bereikt';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.controleer_max_deelnemers() FROM PUBLIC, anon, authenticated;
