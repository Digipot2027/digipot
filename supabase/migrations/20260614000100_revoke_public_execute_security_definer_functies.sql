-- SEC: Revoke EXECUTE van PUBLIC op SECURITY DEFINER functies
-- PostgreSQL kent standaard EXECUTE toe aan PUBLIC bij CREATE FUNCTION (=X in ACL).
-- REVOKE op named roles alleen werkt niet als PUBLIC het al heeft.
-- is_mijn_deelnemer wordt NIET gerevoked — RLS-policies vereisen dat anon/authenticated dit kunnen aanroepen.

REVOKE EXECUTE ON FUNCTION public.digipot_roep_lifecycle_aan(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.log_verwijderde_transactie() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sluit_potje_bij_laatste_afmelding() FROM PUBLIC;
