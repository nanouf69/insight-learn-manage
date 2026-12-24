-- 24/12/2026 — Regroupement MANUEL de fiches existantes en double (même personne) sous un seul compte.
-- Réutilise dossier_principal_id : les dossiers de la fiche rattachée pointent vers la fiche principale.
-- Aucune fiche ni donnée supprimée, déplacée ou fusionnée : chaque dossier garde son identifiant et tout
-- ce qui lui est rattaché. Aucun compte créé, modifié ni supprimé. Aucun e-mail. Réversible (déliaison).
-- Additif et rejouable.

CREATE TABLE IF NOT EXISTS public.rattachements_dossiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL UNIQUE,
  racine_principale uuid NOT NULL REFERENCES public.apprenants(id),
  racine_rattachee uuid NOT NULL REFERENCES public.apprenants(id),
  dossiers jsonb NOT NULL,
  inscriptions jsonb NOT NULL DEFAULT '[]'::jsonb,
  compte_uid uuid NULL,
  compte_cote text NULL,
  constat jsonb NOT NULL DEFAULT '{}'::jsonb,
  actif boolean NOT NULL DEFAULT true,
  cree_par uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  delie_par uuid NULL,
  delie_le timestamptz NULL,
  motif_deliaison text NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS rattachements_dossiers_un_actif
  ON public.rattachements_dossiers (racine_rattachee) WHERE actif;
CREATE INDEX IF NOT EXISTS rattachements_dossiers_principale_idx
  ON public.rattachements_dossiers (racine_principale);
GRANT SELECT ON public.rattachements_dossiers TO authenticated;
GRANT ALL ON public.rattachements_dossiers TO service_role;
ALTER TABLE public.rattachements_dossiers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins lisent les regroupements" ON public.rattachements_dossiers;
CREATE POLICY "Admins lisent les regroupements" ON public.rattachements_dossiers
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::app_role)));

-- Le regroupement ne déclenche jamais l'envoi automatique des accès : garde ajoutée au déclencheur
-- existant (corps conservé à l'identique, relu depuis le catalogue).
DO $do$
DECLARE v_def text; v_new text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def FROM pg_proc p
   WHERE p.proname = 'verifier_acces_apres_modification_apprenant' AND p.pronamespace = 'public'::regnamespace;
  IF v_def IS NULL OR position('app.regroupement_sans_envoi' in v_def) > 0 THEN RETURN; END IF;
  v_new := regexp_replace(v_def, E'\nBEGIN\n',
    E'\nBEGIN\n  IF coalesce(current_setting(''app.regroupement_sans_envoi'', true), '''') = ''on'' THEN RETURN NEW; END IF;\n');
  IF v_new = v_def THEN
    RAISE EXCEPTION 'Garde d''envoi non posée : le regroupement n''est pas installé.';
  END IF;
  EXECUTE v_new;
END $do$;

CREATE OR REPLACE FUNCTION public.regroupement_norm_tel(t text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE WHEN length(d) >= 9 THEN right(d, 9) ELSE NULL END
  FROM (SELECT regexp_replace(COALESCE(t, ''), '\D', '', 'g') AS d) x
$$;
CREATE OR REPLACE FUNCTION public.regroupement_norm_nom(t text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT regexp_replace(lower(translate(COALESCE(t, ''),
    'àâäáãåçéèêëíìîïñóòôöõúùûüýÿÀÂÄÁÃÅÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝŸ',
    'aaaaaaceeeeiiiinooooouuuuyyaaaaaaceeeeiiiinooooouuuuyy')), '[^a-z0-9]', '', 'g')
$$;
REVOKE ALL ON FUNCTION public.regroupement_norm_tel(text), public.regroupement_norm_nom(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.regroupement_norm_tel(text), public.regroupement_norm_nom(text) TO authenticated, service_role;

-- Volume de données rattachées à un dossier (lecture seule, pour la comparaison).
CREATE OR REPLACE FUNCTION public.regroupement_donnees_dossier(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t text; n bigint; r jsonb := '{}'::jsonb;
BEGIN
  FOREACH t IN ARRAY ARRAY['session_apprenants','factures','devis_envois','apprenant_paiements','documents_inscription',
    'documents','emargements_fc','apprenant_quiz_results','apprenant_module_completion','apprenant_connexions'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL AND EXISTS (
      SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('public.' || t) AND attname = 'apprenant_id'
        AND NOT attisdropped AND atttypid = 'uuid'::regtype) THEN
      EXECUTE format('SELECT count(*) FROM public.%I WHERE apprenant_id = $1', t) INTO n USING p_id;
      r := r || jsonb_build_object(t, n);
    END IF;
  END LOOP;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.regroupement_donnees_dossier(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.regroupement_donnees_dossier(uuid) TO service_role;

-- Constat complet d'un regroupement envisagé : identités, comptes, dossiers, doublons, blocages.
-- Utilisé à l'identique par l'aperçu et par l'opération (mêmes contrôles des deux côtés).
CREATE OR REPLACE FUNCTION public.regroupement_apercu_interne(p_principal uuid, p_rattache uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_ra uuid; v_rb uuid;
  v_nom boolean; v_email boolean; v_tel boolean; v_naiss boolean; v_email_conflit boolean;
  v_blocages jsonb := '[]'::jsonb; v_avert jsonb := '[]'::jsonb;
  v_comptes jsonb; v_doublons jsonb; v_fiches jsonb;
BEGIN
  SELECT COALESCE(dossier_principal_id, id) INTO v_ra FROM public.apprenants WHERE id = p_principal AND deleted_at IS NULL;
  SELECT COALESCE(dossier_principal_id, id) INTO v_rb FROM public.apprenants WHERE id = p_rattache AND deleted_at IS NULL;
  IF v_ra IS NULL OR v_rb IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0650', MESSAGE = 'Fiche introuvable ou à la corbeille. Rien n''a été modifié.';
  END IF;
  IF v_ra = v_rb THEN
    RETURN jsonb_build_object('deja_regroupes', true, 'racine_principale', v_ra, 'racine_rattachee', v_rb,
      'blocages', '[]'::jsonb, 'avertissements', '[]'::jsonb, 'comptes', '[]'::jsonb, 'doublons', '[]'::jsonb, 'fiches', '[]'::jsonb);
  END IF;

  WITH a AS (SELECT * FROM public.apprenants WHERE COALESCE(dossier_principal_id, id) = v_ra AND deleted_at IS NULL),
       b AS (SELECT * FROM public.apprenants WHERE COALESCE(dossier_principal_id, id) = v_rb AND deleted_at IS NULL),
       p AS (SELECT
           public.regroupement_norm_nom(a.nom) AS an, public.regroupement_norm_nom(a.prenom) AS ap,
           public.regroupement_norm_nom(b.nom) AS bn, public.regroupement_norm_nom(b.prenom) AS bp,
           lower(btrim(COALESCE(a.email, ''))) AS ae, lower(btrim(COALESCE(b.email, ''))) AS be,
           public.regroupement_norm_tel(a.telephone) AS at, public.regroupement_norm_tel(b.telephone) AS bt,
           a.date_naissance AS ad, b.date_naissance AS bd
         FROM a CROSS JOIN b)
  SELECT
    COALESCE(bool_or((an || ap) <> '' AND ((an || ap) = (bn || bp) OR (an || ap) = (bp || bn))), false),
    COALESCE(bool_or(ae <> '' AND ae = be), false),
    COALESCE(bool_or(at IS NOT NULL AND at = bt), false),
    CASE WHEN bool_or(ad IS NOT NULL AND bd IS NOT NULL) THEN bool_or(ad = bd) ELSE NULL END,
    COALESCE(bool_or(ae <> '' AND be <> '' AND ae <> be), false)
  INTO v_nom, v_email, v_tel, v_naiss, v_email_conflit FROM p;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('uid', d.auth_user_id, 'apprenant_id', d.id,
           'cote', CASE WHEN COALESCE(d.dossier_principal_id, d.id) = v_ra THEN 'principal' ELSE 'rattache' END,
           'email', d.email, 'ferme_le', d.compte_cours_archive_at) ORDER BY d.id), '[]'::jsonb)
    INTO v_comptes FROM public.apprenants d
   WHERE COALESCE(d.dossier_principal_id, d.id) IN (v_ra, v_rb) AND d.auth_user_id IS NOT NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('principal_id', a.id, 'rattache_id', b.id, 'formation', a.formation_choisie,
           'meme_session', EXISTS (SELECT 1 FROM public.session_apprenants sa JOIN public.session_apprenants sb
                                    ON sb.session_id = sa.session_id WHERE sa.apprenant_id = a.id AND sb.apprenant_id = b.id))
         ORDER BY a.id, b.id), '[]'::jsonb)
    INTO v_doublons
    FROM public.apprenants a JOIN public.apprenants b
      ON lower(btrim(COALESCE(a.formation_choisie, ''))) = lower(btrim(COALESCE(b.formation_choisie, '')))
   WHERE COALESCE(a.dossier_principal_id, a.id) = v_ra AND COALESCE(b.dossier_principal_id, b.id) = v_rb
     AND a.deleted_at IS NULL AND b.deleted_at IS NULL
     AND COALESCE(a.abandonnee, false) = false AND COALESCE(b.abandonnee, false) = false
     AND btrim(COALESCE(a.formation_choisie, '')) <> ''
     AND (EXISTS (SELECT 1 FROM public.session_apprenants sa JOIN public.session_apprenants sb
                   ON sb.session_id = sa.session_id WHERE sa.apprenant_id = a.id AND sb.apprenant_id = b.id)
          OR (a.date_debut_formation IS NOT DISTINCT FROM b.date_debut_formation
              AND a.date_fin_formation IS NOT DISTINCT FROM b.date_fin_formation));

  SELECT jsonb_agg(f ORDER BY ordre) INTO v_fiches FROM (
    SELECT CASE WHEN COALESCE(d.dossier_principal_id, d.id) = v_ra THEN 0 ELSE 1 END AS ordre,
      jsonb_build_object(
        'cote', CASE WHEN COALESCE(d.dossier_principal_id, d.id) = v_ra THEN 'principal' ELSE 'rattache' END,
        'racine', COALESCE(d.dossier_principal_id, d.id),
        'dossiers', jsonb_agg(jsonb_build_object(
          'id', d.id, 'civilite', d.civilite, 'nom', d.nom, 'prenom', d.prenom, 'email', d.email, 'telephone', d.telephone,
          'date_naissance', d.date_naissance, 'formation_choisie', d.formation_choisie, 'type_apprenant', d.type_apprenant,
          'statut', d.statut, 'abandonnee', COALESCE(d.abandonnee, false),
          'date_debut_formation', d.date_debut_formation, 'date_fin_formation', d.date_fin_formation,
          'date_debut_cours_en_ligne', d.date_debut_cours_en_ligne, 'date_fin_cours_en_ligne', d.date_fin_cours_en_ligne,
          'auth_user_id', d.auth_user_id, 'compte_ferme_le', d.compte_cours_archive_at, 'created_at', d.created_at,
          'sessions', (SELECT COALESCE(jsonb_agg(s.nom ORDER BY s.date_debut), '[]'::jsonb)
                         FROM public.session_apprenants sa JOIN public.sessions s ON s.id = sa.session_id
                        WHERE sa.apprenant_id = d.id),
          'donnees', public.regroupement_donnees_dossier(d.id)) ORDER BY d.created_at, d.id)) AS f
    FROM public.apprenants d
    WHERE COALESCE(d.dossier_principal_id, d.id) IN (v_ra, v_rb) AND d.deleted_at IS NULL
    GROUP BY COALESCE(d.dossier_principal_id, d.id)) x;

  IF NOT ((v_nom AND (v_email OR v_tel OR v_naiss IS TRUE)) OR (v_email AND v_tel)) THEN
    v_blocages := v_blocages || jsonb_build_object('code', 'P0651', 'message',
      'Identité non prouvée : pour regrouper deux fiches il faut le même nom avec la même adresse e-mail, le même téléphone ou la même date de naissance. Un simple homonyme ne peut pas être regroupé.');
  END IF;
  IF v_naiss IS FALSE THEN
    v_blocages := v_blocages || jsonb_build_object('code', 'P0651', 'message',
      'Les dates de naissance des deux fiches sont différentes : il peut s''agir de deux personnes. Corrigez la date erronée avant de regrouper.');
  END IF;
  IF v_email_conflit THEN
    v_blocages := v_blocages || jsonb_build_object('code', 'P0652', 'message',
      'Les deux fiches ont des adresses e-mail différentes. Une personne regroupée a une seule adresse : alignez d''abord l''adresse sur l''une des fiches.');
  END IF;
  IF jsonb_array_length(v_comptes) > 1 THEN
    v_blocages := v_blocages || jsonb_build_object('code', 'P0653', 'message',
      'Les deux fiches ont chacune un compte de connexion. Le regroupement est bloqué : aucun compte n''est désactivé ni supprimé automatiquement, car chaque compte peut porter ses propres traces de connexion et un retrait ne serait pas vérifiable ni réversible à coup sûr.');
  END IF;
  IF NOT v_nom THEN
    v_avert := v_avert || jsonb_build_object('code', 'nom_different', 'a_confirmer', true, 'message',
      'Les noms ne sont pas écrits de la même façon sur les deux fiches (même e-mail et même téléphone). Confirmez qu''il s''agit bien de la même personne.');
  END IF;
  IF jsonb_array_length(v_doublons) > 0 THEN
    v_avert := v_avert || jsonb_build_object('code', 'doublon_inscription', 'a_confirmer', true, 'message',
      'Les deux fiches contiennent la même formation pour la même session ou les mêmes dates. Les deux dossiers seront conservés séparément, rien n''est fusionné ni écrasé : confirmez ce choix.');
  END IF;
  RETURN jsonb_build_object('deja_regroupes', false, 'racine_principale', v_ra, 'racine_rattachee', v_rb,
    'preuves', jsonb_build_object('nom', v_nom, 'email', v_email, 'telephone', v_tel, 'naissance', v_naiss),
    'comptes', v_comptes, 'doublons', v_doublons, 'fiches', COALESCE(v_fiches, '[]'::jsonb),
    'blocages', v_blocages, 'avertissements', v_avert);
END $$;
REVOKE ALL ON FUNCTION public.regroupement_apercu_interne(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.regroupement_apercu_interne(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.apercu_regroupement_fiches(p_principal uuid, p_rattache uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Action réservée aux administrateurs.';
  END IF;
  RETURN public.regroupement_apercu_interne(p_principal, p_rattache);
END $$;
REVOKE ALL ON FUNCTION public.apercu_regroupement_fiches(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apercu_regroupement_fiches(uuid, uuid) TO authenticated, service_role;

-- Recherche de l'autre fiche : suggestions (même nom, e-mail ou téléphone) ou recherche libre.
CREATE OR REPLACE FUNCTION public.rechercher_fiches_a_regrouper(p_apprenant uuid, p_recherche text DEFAULT NULL)
RETURNS TABLE (id uuid, racine uuid, nom text, prenom text, email text, telephone text, date_naissance date,
               formation_choisie text, statut text, abandonnee boolean, a_compte boolean,
               meme_nom boolean, meme_email boolean, meme_telephone boolean, meme_naissance boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
#variable_conflict use_column
DECLARE v_mots text[];
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Action réservée aux administrateurs.';
  END IF;
  SELECT array_agg(w) INTO v_mots FROM (
    SELECT public.regroupement_norm_nom(m) AS w FROM regexp_split_to_table(COALESCE(p_recherche, ''), '\s+') m) x
   WHERE w <> '';
  RETURN QUERY
  WITH src AS (
    SELECT COALESCE(s.dossier_principal_id, s.id) AS r,
           public.regroupement_norm_nom(s.nom) || public.regroupement_norm_nom(s.prenom) AS np,
           public.regroupement_norm_nom(s.prenom) || public.regroupement_norm_nom(s.nom) AS pn,
           lower(btrim(COALESCE(s.email, ''))) AS e, public.regroupement_norm_tel(s.telephone) AS t, s.date_naissance AS dn
      FROM public.apprenants s WHERE s.id = p_apprenant AND s.deleted_at IS NULL),
  c AS (
    SELECT d.id, COALESCE(d.dossier_principal_id, d.id) AS racine, d.nom, d.prenom, d.email, d.telephone, d.date_naissance,
           d.formation_choisie, d.statut, COALESCE(d.abandonnee, false) AS abandonnee, d.auth_user_id IS NOT NULL AS a_compte,
           src.np <> '' AND (public.regroupement_norm_nom(d.nom) || public.regroupement_norm_nom(d.prenom)) IN (src.np, src.pn) AS meme_nom,
           src.e <> '' AND lower(btrim(COALESCE(d.email, ''))) = src.e AS meme_email,
           COALESCE(public.regroupement_norm_tel(d.telephone) = src.t, false) AS meme_telephone,
           COALESCE(d.date_naissance = src.dn, false) AS meme_naissance,
           public.regroupement_norm_nom(d.nom) || public.regroupement_norm_nom(d.prenom)
             || public.regroupement_norm_nom(d.email) || regexp_replace(COALESCE(d.telephone, ''), '\D', '', 'g') AS botte,
           d.created_at
      FROM public.apprenants d CROSS JOIN src
     WHERE d.deleted_at IS NULL AND COALESCE(d.dossier_principal_id, d.id) <> src.r)
  SELECT c.id, c.racine, c.nom, c.prenom, c.email, c.telephone, c.date_naissance, c.formation_choisie, c.statut,
         c.abandonnee, c.a_compte, c.meme_nom, c.meme_email, c.meme_telephone, c.meme_naissance
    FROM c
   WHERE CASE WHEN v_mots IS NULL THEN (c.meme_nom OR c.meme_email OR c.meme_telephone)
              ELSE NOT EXISTS (SELECT 1 FROM unnest(v_mots) w WHERE position(w in c.botte) = 0) END
   ORDER BY (c.meme_nom::int + c.meme_email::int + c.meme_telephone::int + c.meme_naissance::int) DESC, c.nom, c.prenom, c.created_at, c.id
   LIMIT 40;
END $$;
REVOKE ALL ON FUNCTION public.rechercher_fiches_a_regrouper(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rechercher_fiches_a_regrouper(uuid, text) TO authenticated, service_role;

-- Regroupement : les dossiers de la fiche rattachée rejoignent la fiche principale. Atomique, rejouable.
CREATE OR REPLACE FUNCTION public.rattacher_fiches_existantes(
  p_operation_id uuid, p_principal uuid, p_rattache uuid, p_compte_attendu uuid, p_confirmations text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_deja public.rattachements_dossiers%ROWTYPE;
  v_ra uuid; v_rb uuid; v_ap jsonb; v_compte uuid; v_cote text;
  v_dossiers jsonb; v_insc jsonb := '[]'::jsonb; v_conflit boolean; v_id uuid; r record;
BEGIN
  IF v_admin IS NULL OR NOT public.has_role(v_admin, 'admin'::app_role) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Action réservée aux administrateurs.';
  END IF;
  IF p_operation_id IS NULL OR p_principal IS NULL OR p_rattache IS NULL OR p_principal = p_rattache THEN
    RAISE EXCEPTION USING ERRCODE = 'P0650', MESSAGE = 'Demande incomplète : rien n''a été modifié.';
  END IF;
  SELECT * INTO v_deja FROM public.rattachements_dossiers WHERE operation_id = p_operation_id;
  IF FOUND THEN RETURN jsonb_build_object('etat', 'deja_regroupe', 'rattachement_id', v_deja.id, 'racine', v_deja.racine_principale); END IF;
  SELECT COALESCE(dossier_principal_id, id) INTO v_ra FROM public.apprenants WHERE id = p_principal;
  SELECT COALESCE(dossier_principal_id, id) INTO v_rb FROM public.apprenants WHERE id = p_rattache;
  IF v_ra IS NULL OR v_rb IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0650', MESSAGE = 'Fiche introuvable. Rien n''a été modifié.';
  END IF;
  -- Verrou des deux personnes, toujours dans le même ordre (double clic, deux administrateurs).
  PERFORM 1 FROM public.apprenants d WHERE COALESCE(d.dossier_principal_id, d.id) IN (v_ra, v_rb) ORDER BY d.id FOR UPDATE;
  SELECT * INTO v_deja FROM public.rattachements_dossiers WHERE operation_id = p_operation_id;
  IF FOUND THEN RETURN jsonb_build_object('etat', 'deja_regroupe', 'rattachement_id', v_deja.id, 'racine', v_deja.racine_principale); END IF;

  v_ap := public.regroupement_apercu_interne(p_principal, p_rattache);
  v_ra := (v_ap->>'racine_principale')::uuid; v_rb := (v_ap->>'racine_rattachee')::uuid;
  IF (v_ap->>'deja_regroupes')::boolean THEN
    RETURN jsonb_build_object('etat', 'deja_regroupe', 'racine', v_ra);
  END IF;
  IF jsonb_array_length(v_ap->'blocages') > 0 THEN
    RAISE EXCEPTION USING ERRCODE = v_ap->'blocages'->0->>'code', MESSAGE = (v_ap->'blocages'->0->>'message') || ' Rien n''a été modifié.';
  END IF;
  FOR r IN SELECT x->>'code' AS c FROM jsonb_array_elements(v_ap->'avertissements') x WHERE (x->>'a_confirmer')::boolean LOOP
    IF NOT (r.c = ANY (COALESCE(p_confirmations, ARRAY[]::text[]))) THEN
      RAISE EXCEPTION USING ERRCODE = 'P0654', MESSAGE = 'Une confirmation manque : relisez la comparaison et cochez chaque point signalé. Rien n''a été modifié.';
    END IF;
  END LOOP;
  v_compte := (v_ap->'comptes'->0->>'uid')::uuid; v_cote := v_ap->'comptes'->0->>'cote';
  IF v_compte IS DISTINCT FROM p_compte_attendu THEN
    RAISE EXCEPTION USING ERRCODE = 'P0655', MESSAGE = 'Les comptes de ces fiches ont changé depuis la comparaison : relancez la comparaison. Rien n''a été modifié.';
  END IF;

  PERFORM set_config('app.regroupement_sans_envoi', 'on', true);
  SELECT jsonb_agg(jsonb_build_object('id', d.id, 'ancien_principal', d.dossier_principal_id) ORDER BY d.id)
    INTO v_dossiers FROM public.apprenants d WHERE COALESCE(d.dossier_principal_id, d.id) = v_rb;
  UPDATE public.apprenants SET dossier_principal_id = v_ra WHERE COALESCE(dossier_principal_id, id) = v_rb;
  -- Les ajouts de formation déjà journalisés suivent la personne ; une clé déjà prise côté principal
  -- est seulement mise en veille (jamais supprimée) et rétablie à la déliaison.
  FOR r IN SELECT i.id, i.cle_doublon, i.active FROM public.inscriptions_formations i WHERE i.dossier_principal_id = v_rb ORDER BY i.id LOOP
    v_conflit := r.active AND EXISTS (SELECT 1 FROM public.inscriptions_formations i
                  WHERE i.dossier_principal_id = v_ra AND i.cle_doublon = r.cle_doublon AND i.active);
    UPDATE public.inscriptions_formations SET dossier_principal_id = v_ra, active = (active AND NOT v_conflit) WHERE id = r.id;
    v_insc := v_insc || jsonb_build_object('id', r.id, 'ancienne_active', r.active);
  END LOOP;
  PERFORM set_config('app.regroupement_sans_envoi', 'off', true);

  INSERT INTO public.rattachements_dossiers (operation_id, racine_principale, racine_rattachee, dossiers, inscriptions,
                                             compte_uid, compte_cote, constat, cree_par)
  VALUES (p_operation_id, v_ra, v_rb, v_dossiers, v_insc, v_compte, v_cote,
          jsonb_build_object('preuves', v_ap->'preuves', 'doublons', v_ap->'doublons', 'confirmations', to_jsonb(COALESCE(p_confirmations, ARRAY[]::text[]))),
          v_admin)
  RETURNING id INTO v_id;
  INSERT INTO public.audit_journal (operation, cible_type, cible_id, apprenant_id, auteur, avant, apres, origine)
  VALUES ('dossiers.regroupement', 'apprenants', v_rb::text, v_rb, v_admin,
          jsonb_build_object('dossiers', v_dossiers),
          jsonb_build_object('fiche_principale', v_ra, 'compte_conserve', v_compte, 'cote_compte', v_cote,
                             'preuves', v_ap->'preuves', 'doublons', v_ap->'doublons', 'rattachement_id', v_id),
          'rattacher_fiches_existantes');
  RETURN jsonb_build_object('etat', 'regroupe', 'rattachement_id', v_id, 'racine', v_ra,
                            'dossiers', jsonb_array_length(v_dossiers), 'compte_conserve', v_compte);
END $$;
REVOKE ALL ON FUNCTION public.rattacher_fiches_existantes(uuid, uuid, uuid, uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rattacher_fiches_existantes(uuid, uuid, uuid, uuid, text[]) TO authenticated, service_role;

-- Déliaison : remet les dossiers rattachés dans leur état d'avant le regroupement. Tracée, motif obligatoire.
CREATE OR REPLACE FUNCTION public.delier_fiches_regroupees(p_rattachement_id uuid, p_motif text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_r public.rattachements_dossiers%ROWTYPE;
  v_ids uuid[]; v_porteur uuid; v_uid uuid; v_cote text; x jsonb;
BEGIN
  IF v_admin IS NULL OR NOT public.has_role(v_admin, 'admin'::app_role) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Action réservée aux administrateurs.';
  END IF;
  IF p_rattachement_id IS NULL OR length(btrim(COALESCE(p_motif, ''))) < 3 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0650', MESSAGE = 'Indiquez le motif de la séparation. Rien n''a été modifié.';
  END IF;
  SELECT * INTO v_r FROM public.rattachements_dossiers WHERE id = p_rattachement_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0650', MESSAGE = 'Regroupement introuvable. Rien n''a été modifié.';
  END IF;
  IF NOT v_r.actif THEN RETURN jsonb_build_object('etat', 'deja_delie', 'rattachement_id', v_r.id); END IF;
  PERFORM 1 FROM public.apprenants d WHERE COALESCE(d.dossier_principal_id, d.id) = v_r.racine_principale ORDER BY d.id FOR UPDATE;
  SELECT array_agg((e->>'id')::uuid) INTO v_ids FROM jsonb_array_elements(v_r.dossiers) e;
  IF EXISTS (SELECT 1 FROM public.apprenants d WHERE d.id = ANY (v_ids) AND d.dossier_principal_id IS DISTINCT FROM v_r.racine_principale)
     OR EXISTS (SELECT 1 FROM public.apprenants d WHERE d.id = v_r.racine_principale AND d.dossier_principal_id IS NOT NULL) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0656', MESSAGE = 'Ces fiches ont été regroupées autrement depuis : séparation impossible en l''état. Rien n''a été modifié.';
  END IF;
  -- Le compte doit se trouver du côté où il était avant le regroupement.
  SELECT d.id, d.auth_user_id INTO v_porteur, v_uid FROM public.apprenants d
   WHERE COALESCE(d.dossier_principal_id, d.id) = v_r.racine_principale AND d.auth_user_id IS NOT NULL;
  v_cote := CASE WHEN v_porteur IS NULL THEN NULL WHEN v_porteur = ANY (v_ids) THEN 'rattache' ELSE 'principal' END;
  IF v_uid IS DISTINCT FROM v_r.compte_uid OR v_cote IS DISTINCT FROM v_r.compte_cote THEN
    RAISE EXCEPTION USING ERRCODE = 'P0656', MESSAGE = 'Le compte de connexion n''est plus sur la fiche où il se trouvait avant le regroupement : activez-le d''abord sur une formation de sa fiche d''origine, puis séparez. Rien n''a été modifié.';
  END IF;
  PERFORM set_config('app.regroupement_sans_envoi', 'on', true);
  BEGIN
    FOR x IN SELECT e FROM jsonb_array_elements(v_r.dossiers) e ORDER BY (e->>'ancien_principal') NULLS LAST LOOP
      UPDATE public.apprenants SET dossier_principal_id = NULLIF(x->>'ancien_principal', '')::uuid WHERE id = (x->>'id')::uuid;
    END LOOP;
    FOR x IN SELECT e FROM jsonb_array_elements(v_r.inscriptions) e LOOP
      UPDATE public.inscriptions_formations SET dossier_principal_id = v_r.racine_rattachee, active = (x->>'ancienne_active')::boolean
       WHERE id = (x->>'id')::uuid;
    END LOOP;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION USING ERRCODE = 'P0656', MESSAGE = 'Séparation impossible : une autre fiche indépendante porte maintenant exactement le même nom et le même prénom. Rien n''a été modifié.';
  END;
  PERFORM set_config('app.regroupement_sans_envoi', 'off', true);
  UPDATE public.rattachements_dossiers SET actif = false, delie_par = v_admin, delie_le = now(), motif_deliaison = btrim(p_motif)
   WHERE id = v_r.id;
  INSERT INTO public.audit_journal (operation, cible_type, cible_id, apprenant_id, auteur, avant, apres, origine)
  VALUES ('dossiers.separation', 'apprenants', v_r.racine_rattachee::text, v_r.racine_rattachee, v_admin,
          jsonb_build_object('fiche_principale', v_r.racine_principale, 'rattachement_id', v_r.id),
          jsonb_build_object('dossiers', v_r.dossiers, 'motif', btrim(p_motif)), 'delier_fiches_regroupees');
  RETURN jsonb_build_object('etat', 'delie', 'rattachement_id', v_r.id, 'dossiers', jsonb_array_length(v_r.dossiers));
END $$;
REVOKE ALL ON FUNCTION public.delier_fiches_regroupees(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delier_fiches_regroupees(uuid, text) TO authenticated, service_role;
