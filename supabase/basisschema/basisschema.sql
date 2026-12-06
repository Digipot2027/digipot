-- supabase/basisschema/basisschema.sql
-- Traject 13 — volledig Digipot-schema in één bestand, stand 2026-12-06
-- (na traject 12). Gegenereerd uit de catalogus van productie
-- (pg_get_functiondef, pg_get_constraintdef, pg_policies e.d.), alleen
-- structuur, geen data.
--
-- Waarom: de losse migraties in supabase/migrations/ kunnen een lege database
-- niet opbouwen (de basistabellen zijn destijds via het dashboard gemaakt).
-- Dit bestand doet dat wel. Gebruikt voor:
--   - het e2e-testproject (Digipot-test) — zie TO §18 "Testomgeving"
--   - herstel of een nieuwe omgeving
--
-- Bijhouden: na elke migratie op productie dezelfde migratie ook op het
-- testproject toepassen (eerst test, dan productie). Dit bestand wordt alleen
-- opnieuw gegenereerd als het schema ingrijpend verandert.
--
-- Niet opgenomen (alleen productie): edge-function-aanroepen via pg_net/Vault
-- (digipot_roep_lifecycle_aan + bijbehorende cron-jobs), health-check-opruimjob.

-- ── Extensies en schema's ────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE SCHEMA IF NOT EXISTS rls;
REVOKE ALL ON SCHEMA rls FROM PUBLIC;
GRANT USAGE ON SCHEMA rls TO anon, authenticated;

CREATE SCHEMA IF NOT EXISTS internal;
REVOKE ALL ON SCHEMA internal FROM PUBLIC;

-- ── Types ────────────────────────────────────────────────────────────────────
CREATE TYPE public.potje_status AS ENUM ('open', 'gesloten');
CREATE TYPE public.transactie_type AS ENUM ('storting', 'betaling');

-- ── Tabellen ─────────────────────────────────────────────────────────────────
CREATE TABLE public.potjes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  naam text NOT NULL,
  status potje_status DEFAULT 'open'::potje_status NOT NULL,
  aangemaakt_op timestamp with time zone DEFAULT now() NOT NULL,
  gesloten_op timestamp with time zone,
  gesloten_door uuid,
  valuta character varying(3) DEFAULT 'EUR'::character varying NOT NULL
);

CREATE TABLE public.deelnemers (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  potje_id uuid NOT NULL,
  naam text NOT NULL,
  device_id text,
  aangemaakt_op timestamp with time zone DEFAULT now() NOT NULL,
  actief boolean DEFAULT true,
  afgemeld_op timestamp with time zone,
  user_id uuid
);

CREATE TABLE public.transacties (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  potje_id uuid NOT NULL,
  deelnemer_id uuid NOT NULL,
  type transactie_type NOT NULL,
  bedrag numeric(10,2) NOT NULL,
  aangemaakt_op timestamp with time zone DEFAULT now() NOT NULL,
  idempotency_key uuid
);

CREATE TABLE public.transacties_log (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  transactie_id uuid NOT NULL,
  potje_id uuid NOT NULL,
  deelnemer_id uuid NOT NULL,
  type text NOT NULL,
  bedrag numeric(8,2) NOT NULL,
  aangemaakt_op timestamp with time zone NOT NULL,
  verwijderd_op timestamp with time zone DEFAULT now() NOT NULL,
  verwijderd_door text
);

-- ── Constraints ──────────────────────────────────────────────────────────────
ALTER TABLE public.potjes ADD CONSTRAINT potjes_pkey PRIMARY KEY (id);
ALTER TABLE public.potjes ADD CONSTRAINT potjes_naam_check CHECK (((char_length(naam) >= 1) AND (char_length(naam) <= 30)));
ALTER TABLE public.potjes ADD CONSTRAINT potjes_valuta_whitelist CHECK (((valuta)::text = ANY ((ARRAY['EUR'::character varying, 'USD'::character varying, 'GBP'::character varying, 'CHF'::character varying, 'DKK'::character varying, 'NOK'::character varying, 'SEK'::character varying])::text[])));

ALTER TABLE public.deelnemers ADD CONSTRAINT deelnemers_pkey PRIMARY KEY (id);
ALTER TABLE public.deelnemers ADD CONSTRAINT deelnemers_naam_check CHECK (((char_length(naam) >= 1) AND (char_length(naam) <= 30)));
ALTER TABLE public.deelnemers ADD CONSTRAINT deelnemers_potje_id_device_id_key UNIQUE (potje_id, device_id);
ALTER TABLE public.deelnemers ADD CONSTRAINT deelnemers_potje_id_naam_key UNIQUE (potje_id, naam);

ALTER TABLE public.transacties ADD CONSTRAINT transacties_pkey PRIMARY KEY (id);
ALTER TABLE public.transacties ADD CONSTRAINT transacties_bedrag_check CHECK (((bedrag >= 0.01) AND (bedrag <= 999.99)));

ALTER TABLE public.transacties_log ADD CONSTRAINT transacties_log_pkey PRIMARY KEY (id);
ALTER TABLE public.transacties_log ADD CONSTRAINT transacties_log_type_check CHECK ((type = ANY (ARRAY['storting'::text, 'betaling'::text])));

ALTER TABLE public.deelnemers ADD CONSTRAINT deelnemers_potje_id_fkey FOREIGN KEY (potje_id) REFERENCES potjes(id) ON DELETE CASCADE;
ALTER TABLE public.deelnemers ADD CONSTRAINT deelnemers_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.potjes ADD CONSTRAINT fk_gesloten_door FOREIGN KEY (gesloten_door) REFERENCES deelnemers(id) ON DELETE SET NULL;
ALTER TABLE public.transacties ADD CONSTRAINT transacties_deelnemer_id_fkey FOREIGN KEY (deelnemer_id) REFERENCES deelnemers(id) ON DELETE CASCADE;
ALTER TABLE public.transacties ADD CONSTRAINT transacties_potje_id_fkey FOREIGN KEY (potje_id) REFERENCES potjes(id) ON DELETE CASCADE;

-- ── Indexen ──────────────────────────────────────────────────────────────────
CREATE INDEX idx_deelnemers_potje_id ON public.deelnemers USING btree (potje_id);
CREATE INDEX idx_deelnemers_user_id ON public.deelnemers USING btree (user_id) WHERE (user_id IS NOT NULL);
CREATE INDEX idx_transacties_log_potje_id ON public.transacties_log USING btree (potje_id);
CREATE INDEX idx_transacties_potje_id ON public.transacties USING btree (potje_id);
CREATE UNIQUE INDEX deelnemers_potje_id_user_id_key ON public.deelnemers USING btree (potje_id, user_id) WHERE (user_id IS NOT NULL);
CREATE UNIQUE INDEX transacties_idempotency_key_unique ON public.transacties USING btree (deelnemer_id, idempotency_key) WHERE (idempotency_key IS NOT NULL);

-- ── Functies ─────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_mijn_deelnemer(d_user_id uuid, d_device_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT d_user_id IS NOT NULL AND d_user_id = auth.uid()
$function$;

CREATE OR REPLACE FUNCTION rls.is_deelnemer_van(p_potje_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.deelnemers
    WHERE potje_id = p_potje_id AND user_id IS NOT NULL AND user_id = auth.uid()
  )
$function$;

CREATE OR REPLACE FUNCTION rls.potje_is_open(p_potje_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.potjes WHERE id = p_potje_id AND status = 'open')
$function$;

CREATE OR REPLACE FUNCTION public.controleer_potsaldo()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  totaal_gestort NUMERIC;
  totaal_betaald NUMERIC;
BEGIN
  IF NEW.type != 'betaling' THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM(bedrag), 0)
    INTO totaal_gestort
    FROM transacties
   WHERE potje_id = NEW.potje_id
     AND type = 'storting';

  SELECT COALESCE(SUM(bedrag), 0) + NEW.bedrag
    INTO totaal_betaald
    FROM transacties
   WHERE potje_id = NEW.potje_id
     AND type = 'betaling';

  IF totaal_betaald > totaal_gestort THEN
    RAISE EXCEPTION 'SALDO_TE_LAAG: betaling van % overschrijdt beschikbaar saldo van %',
      NEW.bedrag,
      (totaal_gestort - (totaal_betaald - NEW.bedrag));
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.controleer_max_deelnemers()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.sluit_potje_bij_laatste_afmelding()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  aantal_actief integer;
BEGIN
  -- Guard 1: alleen reageren op overgang actief=TRUE → actief=FALSE.
  IF NOT (OLD.actief IS TRUE AND NEW.actief IS FALSE) THEN
    RETURN NEW;
  END IF;

  -- Guard 2: tel overige actieve deelnemers in dit potje.
  SELECT COUNT(*)::int INTO aantal_actief
  FROM public.deelnemers
  WHERE potje_id = NEW.potje_id
    AND id <> NEW.id
    AND actief = TRUE;

  IF aantal_actief > 0 THEN
    RETURN NEW;
  END IF;

  -- Sluit potje (idempotent: alleen als nog open).
  UPDATE public.potjes
  SET status        = 'gesloten',
      gesloten_op   = COALESCE(NEW.afgemeld_op, now()),
      gesloten_door = NEW.id
  WHERE id = NEW.potje_id
    AND status = 'open';

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_verwijderde_transactie()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO transacties_log (
    transactie_id,
    potje_id,
    deelnemer_id,
    type,
    bedrag,
    aangemaakt_op,
    verwijderd_door
  ) VALUES (
    OLD.id,
    OLD.potje_id,
    OLD.deelnemer_id,
    OLD.type,
    OLD.bedrag,
    OLD.aangemaakt_op,
    auth.uid()::text
  );
  RETURN OLD;
END;
$function$;

CREATE OR REPLACE FUNCTION public.potje_voor_deelname(p_id uuid)
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.sluit_potje(p_potje_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.meld_af(p_deelnemer_id uuid)
 RETURNS SETOF deelnemers
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

  RETURN QUERY
  UPDATE public.deelnemers
  SET actief = false,
      afgemeld_op = now()
  WHERE id = v.id
  RETURNING *;
END;
$function$;

CREATE OR REPLACE FUNCTION public.lifecycle_sluit_verlopen_potjes()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  aantal INTEGER;
BEGIN
  WITH gesloten AS (
    UPDATE potjes
    SET
      status        = 'gesloten',
      gesloten_op   = NOW(),
      gesloten_door = NULL
    WHERE
      status        = 'open'
      AND aangemaakt_op < NOW() - INTERVAL '24 hours'
    RETURNING id
  )
  SELECT COUNT(*) INTO aantal FROM gesloten;

  IF aantal > 0 THEN
    RAISE NOTICE '[lifecycle] % potje(s) automatisch gesloten na 24 uur', aantal;
  END IF;

  RETURN aantal;
END;
$function$;

CREATE OR REPLACE FUNCTION public.lifecycle_verwijder_oude_potjes()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  aantal INTEGER;
BEGIN
  WITH verwijderd AS (
    DELETE FROM potjes
    WHERE aangemaakt_op < NOW() - INTERVAL '7 days'
    RETURNING id
  )
  SELECT COUNT(*) INTO aantal FROM verwijderd;

  IF aantal > 0 THEN
    RAISE NOTICE '[lifecycle] % potje(s) verwijderd na 7 dagen (incl. deelnemers + transacties)', aantal;
  END IF;

  RETURN aantal;
END;
$function$;

CREATE OR REPLACE FUNCTION internal.verwijder_oude_transactielog()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  DELETE FROM public.transacties_log
  WHERE verwijderd_op < NOW() - INTERVAL '30 days';
END;
$function$;

CREATE OR REPLACE FUNCTION internal.verwijder_oude_anonieme_gebruikers()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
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
$function$;

-- Functierechten zoals in productie (Supabase geeft standaard EXECUTE aan
-- PUBLIC/anon/authenticated; eerst alles intrekken).
REVOKE ALL ON FUNCTION
  public.is_mijn_deelnemer(uuid, text), rls.is_deelnemer_van(uuid), rls.potje_is_open(uuid),
  public.controleer_potsaldo(), public.controleer_max_deelnemers(),
  public.sluit_potje_bij_laatste_afmelding(), public.log_verwijderde_transactie(),
  public.potje_voor_deelname(uuid), public.sluit_potje(uuid), public.meld_af(uuid),
  public.lifecycle_sluit_verlopen_potjes(), public.lifecycle_verwijder_oude_potjes(),
  internal.verwijder_oude_transactielog(), internal.verwijder_oude_anonieme_gebruikers()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_mijn_deelnemer(uuid, text) TO PUBLIC, anon, authenticated;   -- G3 (geaccepteerd)
GRANT EXECUTE ON FUNCTION public.controleer_potsaldo() TO PUBLIC, anon, authenticated;            -- triggerfunctie, zoals productie
GRANT EXECUTE ON FUNCTION rls.is_deelnemer_van(uuid), rls.potje_is_open(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.potje_voor_deelname(uuid), public.sluit_potje(uuid), public.meld_af(uuid) TO anon, authenticated;

-- ── Triggers ─────────────────────────────────────────────────────────────────
CREATE TRIGGER check_potsaldo_voor_betaling BEFORE INSERT ON public.transacties FOR EACH ROW EXECUTE FUNCTION controleer_potsaldo();
CREATE TRIGGER check_max_deelnemers_voor_insert BEFORE INSERT ON public.deelnemers FOR EACH ROW EXECUTE FUNCTION controleer_max_deelnemers();
CREATE TRIGGER trg_sluit_potje_bij_laatste_afmelding AFTER UPDATE OF actief ON public.deelnemers FOR EACH ROW EXECUTE FUNCTION sluit_potje_bij_laatste_afmelding();
CREATE TRIGGER trg_log_verwijderde_transactie AFTER DELETE ON public.transacties FOR EACH ROW EXECUTE FUNCTION log_verwijderde_transactie();

-- ── RLS en policies ──────────────────────────────────────────────────────────
ALTER TABLE public.potjes          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deelnemers      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transacties     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transacties_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY potjes_select ON public.potjes AS PERMISSIVE FOR SELECT TO anon, authenticated
  USING (rls.is_deelnemer_van(id));
CREATE POLICY potjes_insert ON public.potjes AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK ((status = 'open'::potje_status));

CREATE POLICY deelnemers_select ON public.deelnemers AS PERMISSIVE FOR SELECT TO anon, authenticated
  USING ((((user_id IS NOT NULL) AND (user_id = auth.uid())) OR rls.is_deelnemer_van(potje_id)));
CREATE POLICY deelnemers_insert ON public.deelnemers AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK ((rls.potje_is_open(potje_id) AND (auth.uid() IS NOT NULL) AND (user_id = auth.uid())));

CREATE POLICY transacties_select ON public.transacties AS PERMISSIVE FOR SELECT TO anon, authenticated
  USING (rls.is_deelnemer_van(potje_id));
CREATE POLICY transacties_insert ON public.transacties AS PERMISSIVE FOR INSERT TO anon, authenticated
  WITH CHECK (((EXISTS ( SELECT 1
   FROM deelnemers d
  WHERE ((d.id = transacties.deelnemer_id) AND (d.potje_id = transacties.potje_id) AND (d.actief = true) AND is_mijn_deelnemer(d.user_id, d.device_id)))) AND rls.potje_is_open(potje_id) AND (( SELECT count(*) AS count
   FROM (transacties t
     JOIN deelnemers d ON ((d.id = t.deelnemer_id)))
  WHERE ((d.user_id = auth.uid()) AND (t.aangemaakt_op > (now() - '00:01:00'::interval)))) < 10)));

-- ── Tabelrechten (traject 12) ────────────────────────────────────────────────
REVOKE ALL ON public.potjes, public.deelnemers, public.transacties, public.transacties_log FROM anon, authenticated;
GRANT SELECT ON public.potjes, public.deelnemers, public.transacties TO anon, authenticated;
GRANT INSERT (id, naam, status, valuta) ON public.potjes TO anon, authenticated;
GRANT INSERT (id, potje_id, naam, user_id) ON public.deelnemers TO anon, authenticated;
GRANT INSERT (potje_id, deelnemer_id, type, bedrag, idempotency_key) ON public.transacties TO anon, authenticated;
GRANT ALL ON public.potjes, public.deelnemers, public.transacties, public.transacties_log TO service_role;

-- ── Realtime ─────────────────────────────────────────────────────────────────
ALTER PUBLICATION supabase_realtime ADD TABLE public.potjes, public.deelnemers, public.transacties;

-- ── Opruimjobs (pg_cron) ─────────────────────────────────────────────────────
SELECT cron.schedule('digipot-sluit-verlopen-potjes', '*/15 * * * *', $$ SELECT lifecycle_sluit_verlopen_potjes() $$);
SELECT cron.schedule('digipot-verwijder-oude-potjes', '0 3 * * *', $$ SELECT lifecycle_verwijder_oude_potjes() $$);
SELECT cron.schedule('digipot-transactielog-opschonen', '45 3 * * *', $$ SELECT internal.verwijder_oude_transactielog(); $$);
SELECT cron.schedule('digipot-anonieme-gebruikers-opschonen', '50 3 * * *', $$ SELECT internal.verwijder_oude_anonieme_gebruikers(); $$);
