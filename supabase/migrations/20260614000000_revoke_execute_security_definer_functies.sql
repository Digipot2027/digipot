-- SEC: Revoke EXECUTE op named roles voor SECURITY DEFINER functies
-- Eerste stap: REVOKE op anon/authenticated (voor lifecycle functies die al geen PUBLIC grant hadden)
-- is_mijn_deelnemer wordt NIET gerevoked — wordt aangeroepen vanuit RLS-policies

REVOKE EXECUTE ON FUNCTION public.digipot_roep_lifecycle_aan(text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.lifecycle_sluit_verlopen_potjes() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.lifecycle_verwijder_oude_potjes() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sluit_potje_bij_laatste_afmelding() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_verwijderde_transactie() FROM anon, authenticated;
