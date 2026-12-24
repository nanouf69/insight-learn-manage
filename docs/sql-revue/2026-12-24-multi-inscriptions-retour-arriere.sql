-- Retour arrière de 0384 (plusieurs formations pour un même compte). À n'exécuter que sur décision.
-- Refuse de s'exécuter tant qu'un dossier supplémentaire existe : aucune donnée n'est jamais supprimée.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.apprenants WHERE dossier_principal_id IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.inscriptions_formations) THEN
    RAISE EXCEPTION 'Des formations ont déjà été ajoutées : retour arrière refusé (les dossiers créés doivent être conservés).';
  END IF;
END $$;
DROP FUNCTION IF EXISTS public.admin_activer_dossier_compte(uuid);
DROP FUNCTION IF EXISTS public.basculer_dossier_formation(uuid);
DROP FUNCTION IF EXISTS public.deplacer_compte_vers_dossier(uuid, uuid, uuid, text);
DROP FUNCTION IF EXISTS public.mes_formations();
DROP FUNCTION IF EXISTS public.ajouter_inscription_formation(uuid, uuid, jsonb);
-- Version précédente (0379) des deux fonctions d'adresse e-mail.
CREATE OR REPLACE FUNCTION public.garde_email_apprenant_compte()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF OLD.auth_user_id IS NOT NULL AND NEW.auth_user_id IS NOT DISTINCT FROM OLD.auth_user_id
     AND lower(btrim(coalesce(NEW.email, ''))) IS DISTINCT FROM lower(btrim(coalesce(OLD.email, '')))
     AND coalesce(current_setting('app.changement_email_autorise', true), '') <> 'on' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0570',
      MESSAGE = 'Cet élève a un compte de connexion : son adresse e-mail se modifie uniquement par le changement d''adresse sécurisé (compte et fiche ensemble). Rien n''a été enregistré.';
  END IF;
  RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION public.appliquer_email_apprenant(p_apprenant uuid, p_attendu text, p_nouveau text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid; v_n integer;
BEGIN
  IF p_nouveau IS NULL OR p_nouveau <> lower(btrim(p_nouveau)) OR length(p_nouveau) > 254
     OR p_nouveau !~ '^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0572', MESSAGE = 'Adresse e-mail invalide ou non normalisée.';
  END IF;
  PERFORM set_config('app.changement_email_autorise', 'on', true);
  UPDATE public.apprenants SET email = p_nouveau
   WHERE id = p_apprenant AND email IS NOT DISTINCT FROM p_attendu AND deleted_at IS NULL
   RETURNING auth_user_id INTO v_uid;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  PERFORM set_config('app.changement_email_autorise', 'off', true);
  IF v_n <> 1 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0571', MESSAGE = 'La fiche a changé pendant l''opération : adresse non modifiée.';
  END IF;
  IF v_uid IS NOT NULL THEN
    UPDATE public.profiles SET email = p_nouveau WHERE user_id = v_uid;
  END IF;
  RETURN jsonb_build_object('auth_user_id', v_uid);
END $function$;
DROP FUNCTION IF EXISTS public.dossier_racine(uuid);
DROP INDEX IF EXISTS public.apprenants_nom_prenom_unique;
ALTER TABLE public.apprenants ADD CONSTRAINT apprenants_nom_prenom_unique UNIQUE (nom, prenom);
-- La colonne dossier_principal_id (vide) et la table inscriptions_formations (vide) restent en place,
-- marquées inutilisées : aucune suppression de structure.
COMMENT ON COLUMN public.apprenants.dossier_principal_id IS 'DEPRECATED: retour arrière du 0384, non utilisée';
COMMENT ON TABLE public.inscriptions_formations IS 'DEPRECATED: retour arrière du 0384, non utilisée';
