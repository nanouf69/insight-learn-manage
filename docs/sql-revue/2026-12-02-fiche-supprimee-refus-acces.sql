-- CANDIDAT (non appliqué) — incident 3 du 02/12/2026.
-- Constat lu en base : core_est_proprietaire, est_proprietaire_apprenant et is_current_user_apprenant
-- ne vérifient pas apprenants.deleted_at ; une fiche supprimée (masquée) garde donc la lecture/écriture
-- de son propre état (3 fiches supprimées liées à un compte, 1 connexion après suppression).
-- Effet : refus pour la seule fiche supprimée ; aucune ligne lue, modifiée ou effacée ;
-- admin (has_role) et service_role inchangés ; aucun droit élargi.
-- Restant : politiques à EXISTS direct (apprenant_quiz_results, apprenant_connexions,
-- apprenant_module_completion DELETE) à aligner dans un second lot après revue.
CREATE OR REPLACE FUNCTION public.core_est_proprietaire(p_apprenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.apprenants a WHERE a.id = p_apprenant_id AND a.auth_user_id = auth.uid() AND a.deleted_at IS NULL); $$;
CREATE OR REPLACE FUNCTION public.est_proprietaire_apprenant(_apprenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.apprenants a WHERE a.id = _apprenant_id AND a.auth_user_id = auth.uid() AND a.deleted_at IS NULL); $$;
CREATE OR REPLACE FUNCTION public.is_current_user_apprenant(_apprenant_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH target_apprenant AS (
    SELECT a.id FROM public.apprenants a
    WHERE a.id = _apprenant_id AND (a.id = auth.uid() OR a.auth_user_id = auth.uid()) AND a.deleted_at IS NULL LIMIT 1
  ),
  active_connexion AS (
    SELECT c.started_at, c.last_seen_at, c.last_action_at
    FROM public.apprenant_connexions c JOIN target_apprenant ta ON ta.id = c.apprenant_id
    WHERE c.user_id = auth.uid() AND c.ended_at IS NULL
    ORDER BY c.started_at DESC LIMIT 1
  )
  SELECT EXISTS (SELECT 1 FROM active_connexion c
    WHERE now() < c.started_at + interval '12 hours'
      AND now() < COALESCE(c.last_action_at, c.started_at) + interval '35 minutes');
$$;
