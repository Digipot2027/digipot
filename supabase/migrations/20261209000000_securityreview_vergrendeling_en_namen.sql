-- 20261209000000_securityreview_vergrendeling_en_namen.sql
-- Traject 13 / securityreview 2026-12-09 — bevindingen M2 en L1.
--
-- M2 (race condition): de triggers controleer_potsaldo (V2) en
-- controleer_max_deelnemers telden zonder vergrendeling. In READ COMMITTED zien
-- twee gelijktijdige INSERTs elkaars nog niet vastgelegde rij niet; beide
-- passeren de controle. Gevolg: potsaldo onder nul of meer dan 20 deelnemers.
-- Oplossing: per potje een transactie-advisory-lock vóór het tellen. Een tweede
-- INSERT in hetzelfde potje wacht tot de eerste is vastgelegd; de telling daarna
-- (nieuwe snapshot per instructie) ziet die rij wél. Een advisory lock vraagt
-- geen UPDATE-recht op potjes (anon/authenticated hebben dat sinds traject 12
-- niet meer), en raakt andere potjes niet. Twee aparte sleutelruimtes (1 en 2)
-- zodat transacties en deelnemers elkaar niet onnodig blokkeren.
--
-- L1 (naamvalidatie alleen in de client): de database controleerde alleen
-- lengte 1–30 op de niet-getrimde naam. Via de API kon een naam van alleen
-- spaties, met onzichtbare/bidi-tekens (SCHULD E8), of 'Anna ' naast 'Anna'
-- worden aangemaakt. Oplossing: CHECK op getrimde naam zonder controle- en
-- bidi-tekens, en uniek per potje ongeacht hoofdletters.
--
-- Voorwaarde (gecontroleerd 2026-12-09 op productie): geen bestaande namen die
-- deze regels schenden. De clients trimmen al vóór INSERT (ModalDeelnemen,
-- SchermDeelnemer, PaginaNieuwPotje, SchermAanmaken).
-- Terugdraaien: supabase/noodprocedures/securityreview_terugdraaien.sql.

-- ── M2: saldocontrole (V2) met vergrendeling ────────────────────────────────
CREATE OR REPLACE FUNCTION public.controleer_potsaldo()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  totaal_gestort NUMERIC;
  totaal_betaald NUMERIC;
BEGIN
  IF NEW.type != 'betaling' THEN
    RETURN NEW;
  END IF;

  -- Eén betaling tegelijk per potje; vrijgegeven bij einde transactie.
  PERFORM pg_advisory_xact_lock(1, hashtext(NEW.potje_id::text));

  SELECT COALESCE(SUM(bedrag), 0)
    INTO totaal_gestort
    FROM public.transacties
   WHERE potje_id = NEW.potje_id
     AND type = 'storting';

  SELECT COALESCE(SUM(bedrag), 0) + NEW.bedrag
    INTO totaal_betaald
    FROM public.transacties
   WHERE potje_id = NEW.potje_id
     AND type = 'betaling';

  IF totaal_betaald > totaal_gestort THEN
    RAISE EXCEPTION 'SALDO_TE_LAAG: betaling van % overschrijdt beschikbaar saldo van %',
      NEW.bedrag,
      (totaal_gestort - (totaal_betaald - NEW.bedrag));
  END IF;

  RETURN NEW;
END;
$$;

-- ── M2: maximum 20 deelnemers met vergrendeling ─────────────────────────────
CREATE OR REPLACE FUNCTION public.controleer_max_deelnemers()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  huidig_aantal INTEGER;
BEGIN
  PERFORM pg_advisory_xact_lock(2, hashtext(NEW.potje_id::text));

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

-- ── L1: namen in de database afdwingen ──────────────────────────────────────
-- Verboden: spaties aan begin/eind, controletekens, zero-width en
-- bidi-richtingstekens (U+200B–U+200F, U+202A–U+202E, U+2066–U+2069, U+FEFF).
ALTER TABLE public.deelnemers
  ADD CONSTRAINT deelnemers_naam_opgeschoond CHECK (
    naam = btrim(naam)
    AND naam !~ '[[:cntrl:]\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]'
  );

ALTER TABLE public.potjes
  ADD CONSTRAINT potjes_naam_opgeschoond CHECK (
    naam = btrim(naam)
    AND naam !~ '[[:cntrl:]\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]'
  );

-- Uniek per potje ongeacht hoofdletters. De naam begint bewust met
-- 'deelnemers_potje_id_naam' zodat vertaalFout() de bestaande melding
-- "Deze naam is al bezet" toont.
CREATE UNIQUE INDEX IF NOT EXISTS deelnemers_potje_id_naam_lower_key
  ON public.deelnemers (potje_id, lower(naam));

COMMENT ON CONSTRAINT deelnemers_naam_opgeschoond ON public.deelnemers IS
  'Traject 13 (L1/E8): naam getrimd, zonder controle-, zero-width- of bidi-tekens.';
COMMENT ON CONSTRAINT potjes_naam_opgeschoond ON public.potjes IS
  'Traject 13 (L1/E8): naam getrimd, zonder controle-, zero-width- of bidi-tekens.';
