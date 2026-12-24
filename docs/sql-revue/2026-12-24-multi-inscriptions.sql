-- 24/12/2026 — Plusieurs formations pour un même compte apprenant.
-- Principe : chaque inscription reste un dossier `apprenants` (identifiant stable, données déjà
-- rattachées par apprenant_id). Les dossiers d'une même personne sont reliés par
-- `dossier_principal_id` ; le compte de connexion (auth_user_id, toujours unique) est porté par UN
-- seul dossier à la fois, le dossier actif, et se déplace par une opération atomique journalisée.
-- Additif : aucune ligne existante modifiée, aucun compte créé, fusionné ni supprimé.

ALTER TABLE public.apprenants
  ADD COLUMN IF NOT EXISTS dossier_principal_id uuid NULL REFERENCES public.apprenants(id);
COMMENT ON COLUMN public.apprenants.dossier_principal_id IS
  'Dossier principal de la même personne (NULL = dossier principal ou personne à une seule inscription).';
CREATE INDEX IF NOT EXISTS apprenants_dossier_principal_idx
  ON public.apprenants (dossier_principal_id) WHERE dossier_principal_id IS NOT NULL;

-- L'unicité nom + prénom continue de protéger les fiches indépendantes ; seuls les dossiers
-- supplémentaires créés par ajouter_inscription_formation (rattachés à un principal) en sont exemptés.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.apprenants'::regclass
             AND conname = 'apprenants_nom_prenom_unique') THEN
    ALTER TABLE public.apprenants DROP CONSTRAINT apprenants_nom_prenom_unique;
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS apprenants_nom_prenom_unique
  ON public.apprenants (nom, prenom) WHERE dossier_principal_id IS NULL;

CREATE TABLE IF NOT EXISTS public.inscriptions_formations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL UNIQUE,
  dossier_principal_id uuid NOT NULL REFERENCES public.apprenants(id),
  apprenant_id uuid NOT NULL UNIQUE REFERENCES public.apprenants(id),
  session_id uuid NULL REFERENCES public.sessions(id),
  cle_doublon text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  donnees jsonb NOT NULL DEFAULT '{}'::jsonb,
  cree_par uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS inscriptions_formations_sans_doublon
  ON public.inscriptions_formations (dossier_principal_id, cle_doublon) WHERE active;
CREATE INDEX IF NOT EXISTS inscriptions_formations_session_idx
  ON public.inscriptions_formations (session_id) WHERE session_id IS NOT NULL;
GRANT SELECT ON public.inscriptions_formations TO authenticated;
GRANT ALL ON public.inscriptions_formations TO service_role;
ALTER TABLE public.inscriptions_formations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins lisent les inscriptions ajoutées" ON public.inscriptions_formations;
CREATE POLICY "Admins lisent les inscriptions ajoutées" ON public.inscriptions_formations
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::app_role)));

-- Racine du groupe de dossiers d'une personne.
CREATE OR REPLACE FUNCTION public.dossier_racine(_apprenant_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(a.dossier_principal_id, a.id) FROM public.apprenants a WHERE a.id = _apprenant_id
$$;
REVOKE ALL ON FUNCTION public.dossier_racine(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dossier_racine(uuid) TO service_role;

-- Ajout d'une inscription : nouveau dossier pour la même personne, sans compte ni e-mail.
CREATE OR REPLACE FUNCTION public.ajouter_inscription_formation(p_operation_id uuid, p_source uuid, p_donnees jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_src public.apprenants%ROWTYPE;
  v_racine uuid;
  v_deja public.inscriptions_formations%ROWTYPE;
  v_formation text := NULLIF(btrim(p_donnees->>'formation_choisie'), '');
  v_type text := NULLIF(btrim(p_donnees->>'type_apprenant'), '');
  v_statut text := COALESCE(NULLIF(p_donnees->>'statut', ''), 'inscrit');
  v_fin_mode text := NULLIF(p_donnees->>'mode_financement', '');
  v_debut text := NULLIF(p_donnees->>'date_debut_formation', '');
  v_fin text := NULLIF(p_donnees->>'date_fin_formation', '');
  v_acces_debut text := NULLIF(p_donnees->>'date_debut_cours_en_ligne', '');
  v_acces_fin text := NULLIF(p_donnees->>'date_fin_cours_en_ligne', '');
  v_session uuid := NULLIF(p_donnees->>'session_id', '')::uuid;
  v_sess record;
  v_cle text;
  v_new uuid;
  v_modules integer[];
  v_attente boolean := false;
  v_inscrit_session boolean := false;
  v_d text;
BEGIN
  IF v_admin IS NULL OR NOT public.has_role(v_admin, 'admin'::app_role) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Action réservée aux administrateurs.';
  END IF;
  IF p_operation_id IS NULL OR p_source IS NULL OR p_donnees IS NULL OR jsonb_typeof(p_donnees) <> 'object' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0630', MESSAGE = 'Demande incomplète : rien n''a été enregistré.';
  END IF;
  -- Rejeu (double clic, nouvel essai) : même réponse, aucun second dossier.
  SELECT * INTO v_deja FROM public.inscriptions_formations WHERE operation_id = p_operation_id;
  IF FOUND THEN
    RETURN jsonb_build_object('etat', 'deja_cree', 'apprenant_id', v_deja.apprenant_id,
      'session_inscrite', v_deja.donnees->'session_inscrite', 'liste_attente', v_deja.donnees->'liste_attente');
  END IF;
  IF v_formation IS NULL OR length(v_formation) > 200 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0630', MESSAGE = 'Choisissez une formation.';
  END IF;
  IF v_statut NOT IN ('inscrit', 'prospect') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0630', MESSAGE = 'Statut inconnu.';
  END IF;
  IF v_fin_mode IS NOT NULL AND v_fin_mode NOT IN ('cpf', 'organisme', 'personnel') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0630', MESSAGE = 'Mode de financement inconnu.';
  END IF;
  FOREACH v_d IN ARRAY ARRAY[v_debut, v_fin, v_acces_debut, v_acces_fin] LOOP
    IF v_d IS NOT NULL AND v_d !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION USING ERRCODE = 'P0630', MESSAGE = 'Date invalide.';
    END IF;
  END LOOP;
  IF (v_debut IS NOT NULL AND v_fin IS NOT NULL AND v_fin < v_debut)
     OR (v_acces_debut IS NOT NULL AND v_acces_fin IS NOT NULL AND v_acces_fin < v_acces_debut) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0630', MESSAGE = 'La date de fin précède la date de début.';
  END IF;

  SELECT * INTO v_src FROM public.apprenants WHERE id = p_source AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0630', MESSAGE = 'Fiche introuvable ou à la corbeille.';
  END IF;
  v_racine := COALESCE(v_src.dossier_principal_id, v_src.id);
  -- Un seul ajout à la fois par personne (double clic, deux administrateurs).
  PERFORM 1 FROM public.apprenants WHERE id = v_racine FOR UPDATE;
  SELECT * INTO v_deja FROM public.inscriptions_formations WHERE operation_id = p_operation_id;
  IF FOUND THEN
    RETURN jsonb_build_object('etat', 'deja_cree', 'apprenant_id', v_deja.apprenant_id,
      'session_inscrite', v_deja.donnees->'session_inscrite', 'liste_attente', v_deja.donnees->'liste_attente');
  END IF;

  IF v_session IS NOT NULL THEN
    SELECT id, date_debut, date_fin INTO v_sess FROM public.sessions WHERE id = v_session;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE = 'P0630', MESSAGE = 'Session introuvable.';
    END IF;
  END IF;

  -- Doublon accidentel : même formation et même session (ou, sans session, mêmes dates) pour un
  -- dossier encore actif de la même personne. Une autre session de la même formation reste permise.
  IF EXISTS (
    SELECT 1 FROM public.apprenants d
    WHERE (d.id = v_racine OR d.dossier_principal_id = v_racine)
      AND d.deleted_at IS NULL AND COALESCE(d.abandonnee, false) = false
      AND lower(btrim(COALESCE(d.formation_choisie, ''))) = lower(v_formation)
      AND CASE WHEN v_session IS NOT NULL
            THEN EXISTS (SELECT 1 FROM public.session_apprenants sa WHERE sa.apprenant_id = d.id AND sa.session_id = v_session)
            ELSE d.date_debut_formation IS NOT DISTINCT FROM v_debut AND d.date_fin_formation IS NOT DISTINCT FROM v_fin
          END
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0631',
      MESSAGE = 'Cette personne est déjà inscrite à cette formation pour cette session ou ces dates. Rien n''a été ajouté.';
  END IF;
  v_cle := lower(v_formation) || '|' || COALESCE(v_session::text, 'dates:' || COALESCE(v_debut, '') || ':' || COALESCE(v_fin, ''));
  -- Une ancienne inscription mise à la corbeille ou annulée ne bloque plus sa clé.
  UPDATE public.inscriptions_formations i SET active = false
   WHERE i.dossier_principal_id = v_racine AND i.cle_doublon = v_cle AND i.active
     AND EXISTS (SELECT 1 FROM public.apprenants d WHERE d.id = i.apprenant_id
                 AND (d.deleted_at IS NOT NULL OR COALESCE(d.abandonnee, false)));

  IF jsonb_typeof(p_donnees->'modules_autorises') = 'array' THEN
    SELECT array_agg(x::integer) INTO v_modules FROM jsonb_array_elements_text(p_donnees->'modules_autorises') x;
  END IF;

  INSERT INTO public.apprenants (
    civilite, nom, prenom, email, telephone, adresse, code_postal, ville, date_naissance,
    statut, source_inscription, dossier_principal_id,
    formation_choisie, type_apprenant, mode_financement, organisme_financeur, montant_ttc,
    date_debut_formation, date_fin_formation, date_debut_cours_en_ligne, date_fin_cours_en_ligne,
    date_formation_catalogue, creneau_horaire, heures_totales, modules_autorises, notes)
  VALUES (
    v_src.civilite, v_src.nom, v_src.prenom, v_src.email, v_src.telephone, v_src.adresse, v_src.code_postal,
    v_src.ville, v_src.date_naissance,
    v_statut, 'ajout_formation', v_racine,
    v_formation, v_type, v_fin_mode, NULLIF(p_donnees->>'organisme_financeur', ''),
    NULLIF(p_donnees->>'montant_ttc', '')::numeric,
    v_debut, v_fin, v_acces_debut::date, v_acces_fin::date,
    NULLIF(p_donnees->>'date_formation_catalogue', ''), NULLIF(p_donnees->>'creneau_horaire', ''),
    NULLIF(p_donnees->>'heures_totales', '')::numeric, v_modules, NULLIF(p_donnees->>'notes', ''))
  RETURNING id INTO v_new;

  -- Un prospect ne prend jamais de place en session.
  IF v_session IS NOT NULL AND v_statut = 'inscrit' THEN
    INSERT INTO public.session_apprenants (session_id, apprenant_id, date_debut, date_fin, mode_financement)
    VALUES (v_session, v_new, v_sess.date_debut, v_sess.date_fin, v_fin_mode)
    RETURNING COALESCE(liste_attente, false) INTO v_attente;
    v_inscrit_session := true;
  END IF;

  INSERT INTO public.inscriptions_formations (operation_id, dossier_principal_id, apprenant_id, session_id, cle_doublon, donnees, cree_par)
  VALUES (p_operation_id, v_racine, v_new, v_session, v_cle,
          p_donnees || jsonb_build_object('session_inscrite', v_inscrit_session, 'liste_attente', v_attente), v_admin);
  INSERT INTO public.audit_journal (operation, cible_type, cible_id, apprenant_id, auteur, avant, apres, origine)
  VALUES ('inscription_formation.ajout', 'apprenants', v_new::text, v_new, v_admin,
          jsonb_build_object('dossier_source', p_source, 'dossier_principal', v_racine),
          jsonb_build_object('formation', v_formation, 'session_id', v_session, 'statut', v_statut,
                             'session_inscrite', v_inscrit_session, 'liste_attente', v_attente),
          'ajouter_inscription_formation');
  RETURN jsonb_build_object('etat', 'cree', 'apprenant_id', v_new,
    'session_inscrite', v_inscrit_session, 'liste_attente', v_attente);
END $$;
REVOKE ALL ON FUNCTION public.ajouter_inscription_formation(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ajouter_inscription_formation(uuid, uuid, jsonb) TO authenticated, service_role;

-- Formations de l'élève connecté (dossier actif et autres dossiers de la même personne).
CREATE OR REPLACE FUNCTION public.mes_formations()
RETURNS TABLE (apprenant_id uuid, formation_choisie text, type_apprenant text, date_debut text, date_fin text,
               acces_debut date, acces_fin date, sessions text, actif boolean, ouvrable boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH porteur AS (
    SELECT a.id, COALESCE(a.dossier_principal_id, a.id) AS racine
    FROM public.apprenants a WHERE a.auth_user_id = auth.uid() AND auth.uid() IS NOT NULL
  )
  SELECT d.id, d.formation_choisie, d.type_apprenant, d.date_debut_formation, d.date_fin_formation,
         d.date_debut_cours_en_ligne, d.date_fin_cours_en_ligne,
         (SELECT string_agg(s.nom, ' · ' ORDER BY s.date_debut)
            FROM public.session_apprenants sa JOIN public.sessions s ON s.id = sa.session_id
           WHERE sa.apprenant_id = d.id),
         d.id = p.id,
         COALESCE(d.abandonnee, false) = false AND d.statut IS DISTINCT FROM 'prospect'
  FROM porteur p JOIN public.apprenants d ON (d.id = p.racine OR d.dossier_principal_id = p.racine)
  WHERE d.deleted_at IS NULL
  ORDER BY (d.id = p.id) DESC, d.created_at DESC
$$;
REVOKE ALL ON FUNCTION public.mes_formations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mes_formations() TO authenticated, service_role;

-- Déplacement atomique du compte vers un autre dossier de la même personne.
CREATE OR REPLACE FUNCTION public.deplacer_compte_vers_dossier(p_uid uuid, p_cible uuid, p_auteur uuid, p_origine text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_porteur uuid; v_racine uuid; v_ok boolean;
BEGIN
  SELECT a.id, COALESCE(a.dossier_principal_id, a.id) INTO v_porteur, v_racine
    FROM public.apprenants a WHERE a.auth_user_id = p_uid;
  IF v_porteur IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0632', MESSAGE = 'Formation non disponible pour ce compte.';
  END IF;
  -- Verrou de tout le groupe, toujours dans le même ordre.
  PERFORM 1 FROM public.apprenants d WHERE d.id = v_racine OR d.dossier_principal_id = v_racine ORDER BY d.id FOR UPDATE;
  SELECT a.id INTO v_porteur FROM public.apprenants a WHERE a.auth_user_id = p_uid;
  IF v_porteur = p_cible THEN
    RETURN jsonb_build_object('etat', 'deja_actif', 'apprenant_id', p_cible);
  END IF;
  SELECT true INTO v_ok FROM public.apprenants d
   WHERE d.id = p_cible AND (d.id = v_racine OR d.dossier_principal_id = v_racine)
     AND d.deleted_at IS NULL AND COALESCE(d.abandonnee, false) = false
     AND d.statut IS DISTINCT FROM 'prospect' AND d.auth_user_id IS NULL;
  IF v_ok IS NOT TRUE THEN
    RAISE EXCEPTION USING ERRCODE = 'P0632', MESSAGE = 'Formation non disponible pour ce compte.';
  END IF;
  IF public.apprenant_examen_blanc_en_cours(v_porteur) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0633',
      MESSAGE = 'Un examen blanc est en cours : terminez-le avant de changer de formation.';
  END IF;
  -- Le temps de connexion du dossier quitté s'arrête ici ; il ne déborde pas sur l'autre formation.
  UPDATE public.apprenant_connexions c
     SET ended_at = GREATEST(now(), c.started_at), end_reason = 'changement_formation', updated_at = now()
   WHERE c.apprenant_id = v_porteur AND c.ended_at IS NULL;
  UPDATE public.apprenants SET auth_user_id = NULL WHERE id = v_porteur;
  UPDATE public.apprenants SET auth_user_id = p_uid WHERE id = p_cible;
  INSERT INTO public.audit_journal (operation, cible_type, cible_id, apprenant_id, auteur, avant, apres, origine)
  VALUES ('dossier_formation.bascule', 'apprenants', p_cible::text, p_cible, p_auteur,
          jsonb_build_object('dossier_actif', v_porteur), jsonb_build_object('dossier_actif', p_cible), p_origine);
  RETURN jsonb_build_object('etat', 'bascule', 'apprenant_id', p_cible, 'precedent', v_porteur);
END $$;
REVOKE ALL ON FUNCTION public.deplacer_compte_vers_dossier(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deplacer_compte_vers_dossier(uuid, uuid, uuid, text) TO service_role;

-- Élève : bascule explicite vers une autre de SES formations.
CREATE OR REPLACE FUNCTION public.basculer_dossier_formation(p_apprenant_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR p_apprenant_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Connexion requise.';
  END IF;
  RETURN public.deplacer_compte_vers_dossier(auth.uid(), p_apprenant_id, auth.uid(), 'basculer_dossier_formation');
END $$;
REVOKE ALL ON FUNCTION public.basculer_dossier_formation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.basculer_dossier_formation(uuid) TO authenticated, service_role;

-- Administrateur : choisir le dossier sur lequel le compte de la personne est actif.
CREATE OR REPLACE FUNCTION public.admin_activer_dossier_compte(p_apprenant_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_racine uuid; v_uid uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Action réservée aux administrateurs.';
  END IF;
  v_racine := public.dossier_racine(p_apprenant_id);
  SELECT d.auth_user_id INTO v_uid FROM public.apprenants d
   WHERE (d.id = v_racine OR d.dossier_principal_id = v_racine) AND d.auth_user_id IS NOT NULL;
  IF v_uid IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0634', MESSAGE = 'Aucun compte de connexion n''existe encore pour cette personne.';
  END IF;
  RETURN public.deplacer_compte_vers_dossier(v_uid, p_apprenant_id, auth.uid(), 'admin_activer_dossier_compte');
END $$;
REVOKE ALL ON FUNCTION public.admin_activer_dossier_compte(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_activer_dossier_compte(uuid) TO authenticated, service_role;

-- Une seule adresse par personne : l'adresse d'un dossier sans compte, relié à une personne qui a un
-- compte sur un autre dossier, ne se modifie pas isolément.
CREATE OR REPLACE FUNCTION public.garde_email_apprenant_compte()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF lower(btrim(coalesce(NEW.email, ''))) IS DISTINCT FROM lower(btrim(coalesce(OLD.email, '')))
     AND coalesce(current_setting('app.changement_email_autorise', true), '') <> 'on' THEN
    IF OLD.auth_user_id IS NOT NULL AND NEW.auth_user_id IS NOT DISTINCT FROM OLD.auth_user_id THEN
      RAISE EXCEPTION USING ERRCODE = 'P0570',
        MESSAGE = 'Cet élève a un compte de connexion : son adresse e-mail se modifie uniquement par le changement d''adresse sécurisé (compte et fiche ensemble). Rien n''a été enregistré.';
    END IF;
    IF OLD.auth_user_id IS NULL AND EXISTS (
      SELECT 1 FROM public.apprenants d
       WHERE d.id <> OLD.id AND d.auth_user_id IS NOT NULL
         AND COALESCE(d.dossier_principal_id, d.id) = COALESCE(OLD.dossier_principal_id, OLD.id)) THEN
      RAISE EXCEPTION USING ERRCODE = 'P0570',
        MESSAGE = 'Cette personne a un compte de connexion sur une autre de ses formations : modifiez l''adresse e-mail depuis le dossier où le compte est actif. Rien n''a été enregistré.';
    END IF;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.appliquer_email_apprenant(p_apprenant uuid, p_attendu text, p_nouveau text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid; v_n integer; v_racine uuid;
BEGIN
  IF p_nouveau IS NULL OR p_nouveau <> lower(btrim(p_nouveau)) OR length(p_nouveau) > 254
     OR p_nouveau !~ '^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0572', MESSAGE = 'Adresse e-mail invalide ou non normalisée.';
  END IF;
  -- Dossier sans compte d'une personne dont le compte est actif ailleurs : passer par le dossier actif.
  IF EXISTS (
    SELECT 1 FROM public.apprenants a JOIN public.apprenants d
      ON d.id <> a.id AND d.auth_user_id IS NOT NULL
     AND COALESCE(d.dossier_principal_id, d.id) = COALESCE(a.dossier_principal_id, a.id)
    WHERE a.id = p_apprenant AND a.auth_user_id IS NULL) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0573',
      MESSAGE = 'Le compte de cette personne est actif sur une autre de ses formations : changez l''adresse depuis ce dossier.';
  END IF;
  PERFORM set_config('app.changement_email_autorise', 'on', true);
  UPDATE public.apprenants SET email = p_nouveau
   WHERE id = p_apprenant AND email IS NOT DISTINCT FROM p_attendu AND deleted_at IS NULL
   RETURNING auth_user_id, COALESCE(dossier_principal_id, id) INTO v_uid, v_racine;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 THEN
    PERFORM set_config('app.changement_email_autorise', 'off', true);
    RAISE EXCEPTION USING ERRCODE = 'P0571', MESSAGE = 'La fiche a changé pendant l''opération : adresse non modifiée.';
  END IF;
  -- Même personne, même adresse : les autres dossiers reliés suivent dans la même transaction.
  UPDATE public.apprenants SET email = p_nouveau
   WHERE id <> p_apprenant AND deleted_at IS NULL
     AND (id = v_racine OR dossier_principal_id = v_racine);
  PERFORM set_config('app.changement_email_autorise', 'off', true);
  IF v_uid IS NOT NULL THEN
    UPDATE public.profiles SET email = p_nouveau WHERE user_id = v_uid;
  END IF;
  RETURN jsonb_build_object('auth_user_id', v_uid);
END $function$;
