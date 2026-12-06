-- 20261206000000_schrijfrechten_a_rpcs.sql
-- Traject 12 / SCHULD I11 — stap A (additief, verandert geen bestaande rechten).
--
-- Probleem (review 2026-12-05): sluiten en afmelden liepen via een directe UPDATE
-- vanuit de client. De client bepaalde daarbij zelf de tijdstippen (gesloten_op,
-- afgemeld_op) en de grants stonden op alle kolommen open. Een deelnemer kon via
-- de API de eindafrekening sturen (afgemeld_op na sluiting, heractivatie,
-- gesloten_op terugzetten, potje_id verplaatsen).
--
-- Oplossing: twee RPC's die de regels in de database afdwingen en de tijd zelf
-- zetten (now()). Stap B (20261206000100) trekt daarna de directe UPDATE in.
-- Deze stap moet vóór de deploy van web en app: die roepen de RPC's aan.

-- ── Potje sluiten ────────────────────────────────────────────────────────────
-- Alleen een actieve deelnemer van dit potje (eigen anonieme sessie).
-- Idempotent: is het potje al gesloten, dan gebeurt er niets (geen fout),
-- net als de oude UPDATE ... WHERE status = 'open' met nul rijen.
CREATE OR REPLACE FUNCTION public.sluit_potje(p_potje_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deelnemer_id uuid;
BEGIN
  SELECT d.id INTO v_deelnemer_id
  FROM public.deelnemers d
  WHERE d.potje_id = p_potje_id
    AND auth.uid() IS NOT NULL
    AND d.user_id = auth.uid()
    AND d.actief = true;

  IF v_deelnemer_id IS NULL THEN
    RAISE EXCEPTION 'NIET_ACTIEF: alleen een actieve deelnemer kan het potje sluiten';
  END IF;

  UPDATE public.potjes
  SET status        = 'gesloten',
      gesloten_op   = now(),
      gesloten_door = v_deelnemer_id
  WHERE id = p_potje_id
    AND status = 'open';
END;
$$;

REVOKE ALL ON FUNCTION public.sluit_potje(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sluit_potje(uuid) TO anon, authenticated;

COMMENT ON FUNCTION public.sluit_potje(uuid) IS
  'Traject 12 (I11): sluit een open potje. Alleen een actieve deelnemer (auth.uid()); '
  'gesloten_op = now(), gesloten_door = eigen deelnemer. Idempotent.';

-- ── Afmelden ─────────────────────────────────────────────────────────────────
-- Alleen je eigen deelnemer, alleen in een open potje, alleen na een storting,
-- en maar één keer (geen heractivatie). afgemeld_op = now().
-- Geeft het bijgewerkte record terug; leeg als het record niet (meer) van jou is.
CREATE OR REPLACE FUNCTION public.meld_af(p_deelnemer_id uuid)
RETURNS SETOF public.deelnemers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v public.deelnemers%ROWTYPE;
BEGIN
  SELECT * INTO v
  FROM public.deelnemers
  WHERE id = p_deelnemer_id
    AND auth.uid() IS NOT NULL
    AND user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v.actief IS NOT TRUE THEN
    RAISE EXCEPTION 'NIET_ACTIEF: je bent al afgemeld';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.potjes WHERE id = v.potje_id AND status = 'open') THEN
    RAISE EXCEPTION 'POTJE_GESLOTEN: afmelden kan alleen in een open potje';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.transacties
    WHERE deelnemer_id = v.id AND type = 'storting'
  ) THEN
    RAISE EXCEPTION 'NIET_GESTORT: afmelden kan pas na een storting';
  END IF;

  -- trg_sluit_potje_bij_laatste_afmelding sluit het potje als dit de laatste
  -- actieve deelnemer was (gesloten_op = afgemeld_op).
  RETURN QUERY
  UPDATE public.deelnemers
  SET actief = false,
      afgemeld_op = now()
  WHERE id = v.id
  RETURNING *;
END;
$$;

REVOKE ALL ON FUNCTION public.meld_af(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.meld_af(uuid) TO anon, authenticated;

COMMENT ON FUNCTION public.meld_af(uuid) IS
  'Traject 12 (I11): meldt de eigen deelnemer af. Alleen open potje, na een storting, '
  'eenmalig; afgemeld_op = now(). Leeg resultaat als het record niet van de aanroeper is.';
