-- 24/12/2026 — Identité unique d'une personne regroupée : la fiche principale fait foi.
-- Nom, prénom et civilité de la fiche principale sont portés par tous ses dossiers de formation, donc par
-- tous les écrans, listes, exports et nouveaux documents (qui lisent le dossier). L'identité d'origine de
-- chaque fiche rattachée est gardée au journal des regroupements et rétablie à la séparation. Les documents
-- déjà produits, signatures, factures émises et preuves ne sont pas touchés. Aucun e-mail. Rejouable.

-- Aligne les dossiers d'une personne sur l'identité de sa fiche principale ; chaque changement est tracé.
CREATE OR REPLACE FUNCTION public.aligner_identite_groupe(p_racine uuid, p_auteur uuid, p_origine text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.apprenants%ROWTYPE; d record; n integer := 0; v_civ text;
  v_g1 text := coalesce(current_setting('app.identite_groupe_autorisee', true), '');
  v_g2 text := coalesce(current_setting('app.regroupement_sans_envoi', true), '');
BEGIN
  SELECT * INTO r FROM public.apprenants WHERE id = p_racine AND dossier_principal_id IS NULL;
  IF NOT FOUND THEN RETURN 0; END IF;
  v_civ := NULLIF(btrim(COALESCE(r.civilite, '')), '');
  PERFORM set_config('app.identite_groupe_autorisee', 'on', true);
  PERFORM set_config('app.regroupement_sans_envoi', 'on', true);
  FOR d IN SELECT x.id, x.nom, x.prenom, x.civilite FROM public.apprenants x
            WHERE x.dossier_principal_id = p_racine
              AND (x.nom IS DISTINCT FROM r.nom OR x.prenom IS DISTINCT FROM r.prenom
                   OR (v_civ IS NOT NULL AND x.civilite IS DISTINCT FROM r.civilite))
            ORDER BY x.id FOR UPDATE LOOP
    UPDATE public.apprenants SET nom = r.nom, prenom = r.prenom, civilite = COALESCE(v_civ, civilite) WHERE id = d.id;
    INSERT INTO public.audit_journal (operation, cible_type, cible_id, apprenant_id, auteur, avant, apres, origine)
    VALUES ('identite.alignement_fiche_principale', 'apprenants', d.id::text, d.id, p_auteur,
            jsonb_build_object('nom', d.nom, 'prenom', d.prenom, 'civilite', d.civilite),
            jsonb_build_object('nom', r.nom, 'prenom', r.prenom, 'civilite', COALESCE(v_civ, d.civilite), 'fiche_principale', p_racine),
            p_origine);
    n := n + 1;
  END LOOP;
  -- Les réglages de l'appelant sont remis tels quels (une opération englobante reste silencieuse).
  PERFORM set_config('app.identite_groupe_autorisee', v_g1, true);
  PERFORM set_config('app.regroupement_sans_envoi', v_g2, true);
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.aligner_identite_groupe(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aligner_identite_groupe(uuid, uuid, text) TO service_role;

-- Un dossier rattaché ne change jamais l'identité : elle se modifie sur la fiche principale.
CREATE OR REPLACE FUNCTION public.garde_identite_dossier_rattache()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; v_civ text;
BEGIN
  IF NEW.dossier_principal_id IS NULL OR OLD.dossier_principal_id IS NULL
     OR coalesce(current_setting('app.identite_groupe_autorisee', true), '') = 'on'
     OR (NEW.nom IS NOT DISTINCT FROM OLD.nom AND NEW.prenom IS NOT DISTINCT FROM OLD.prenom
         AND NEW.civilite IS NOT DISTINCT FROM OLD.civilite) THEN
    RETURN NEW;
  END IF;
  SELECT a.nom, a.prenom, a.civilite INTO r FROM public.apprenants a WHERE a.id = NEW.dossier_principal_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  v_civ := NULLIF(btrim(COALESCE(r.civilite, '')), '');
  IF NEW.nom IS NOT DISTINCT FROM r.nom AND NEW.prenom IS NOT DISTINCT FROM r.prenom
     AND (v_civ IS NULL OR NEW.civilite IS NOT DISTINCT FROM r.civilite) THEN
    RETURN NEW;
  END IF;
  IF auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0657',
      MESSAGE = 'Ce dossier est rattaché à une fiche principale : le nom, le prénom et la civilité se modifient depuis la fiche principale et s''appliquent à toutes ses formations. Rien n''a été enregistré.';
  END IF;
  -- Écriture non interactive (formulaire élève, service) : l'identité principale est conservée, le reste est enregistré.
  INSERT INTO public.audit_journal (operation, cible_type, cible_id, apprenant_id, auteur, avant, apres, origine)
  VALUES ('identite.modification_ignoree', 'apprenants', OLD.id::text, OLD.id, auth.uid(),
          jsonb_build_object('nom', OLD.nom, 'prenom', OLD.prenom, 'civilite', OLD.civilite),
          jsonb_build_object('nom_recu', NEW.nom, 'prenom_recu', NEW.prenom, 'civilite_recue', NEW.civilite),
          'garde_identite_dossier_rattache');
  NEW.nom := r.nom; NEW.prenom := r.prenom; NEW.civilite := COALESCE(v_civ, OLD.civilite);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_01_garde_identite_rattache ON public.apprenants;
CREATE TRIGGER trg_01_garde_identite_rattache BEFORE UPDATE OF nom, prenom, civilite ON public.apprenants
  FOR EACH ROW EXECUTE FUNCTION public.garde_identite_dossier_rattache();

-- Une correction d'identité sur la fiche principale s'applique à toutes ses formations.
CREATE OR REPLACE FUNCTION public.propager_identite_fiche_principale()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.dossier_principal_id IS NULL
     AND (NEW.nom IS DISTINCT FROM OLD.nom OR NEW.prenom IS DISTINCT FROM OLD.prenom OR NEW.civilite IS DISTINCT FROM OLD.civilite)
     AND EXISTS (SELECT 1 FROM public.apprenants d WHERE d.dossier_principal_id = NEW.id) THEN
    PERFORM public.aligner_identite_groupe(NEW.id, auth.uid(), 'propager_identite_fiche_principale');
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_zy_propager_identite_principale ON public.apprenants;
CREATE TRIGGER trg_zy_propager_identite_principale AFTER UPDATE OF nom, prenom, civilite ON public.apprenants
  FOR EACH ROW EXECUTE FUNCTION public.propager_identite_fiche_principale();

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
  SELECT jsonb_agg(jsonb_build_object('id', d.id, 'ancien_principal', d.dossier_principal_id, 'nom', d.nom, 'prenom', d.prenom, 'civilite', d.civilite) ORDER BY d.id)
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
  -- L'identité de la fiche principale choisie devient celle de tous ses dossiers (originaux gardés au journal).
  PERFORM public.aligner_identite_groupe(v_ra, v_admin, 'rattacher_fiches_existantes');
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
    PERFORM set_config('app.identite_groupe_autorisee', 'on', true);
    FOR x IN SELECT e FROM jsonb_array_elements(v_r.dossiers) e ORDER BY (e->>'ancien_principal') NULLS LAST LOOP
      IF NULLIF(x->>'ancien_principal', '') IS NULL AND x ? 'nom' THEN
        -- La fiche redevient indépendante avec son identité d'avant, dans la même écriture.
        UPDATE public.apprenants SET dossier_principal_id = NULL, nom = x->>'nom', prenom = x->>'prenom', civilite = x->>'civilite'
         WHERE id = (x->>'id')::uuid;
      ELSIF x ? 'nom' THEN
        UPDATE public.apprenants SET dossier_principal_id = (x->>'ancien_principal')::uuid, nom = x->>'nom', prenom = x->>'prenom', civilite = x->>'civilite'
         WHERE id = (x->>'id')::uuid;
      ELSE
        UPDATE public.apprenants SET dossier_principal_id = NULLIF(x->>'ancien_principal', '')::uuid WHERE id = (x->>'id')::uuid;
      END IF;
    END LOOP;
    FOR x IN SELECT e FROM jsonb_array_elements(v_r.inscriptions) e LOOP
      UPDATE public.inscriptions_formations SET dossier_principal_id = v_r.racine_rattachee, active = (x->>'ancienne_active')::boolean
       WHERE id = (x->>'id')::uuid;
    END LOOP;
    -- Les dossiers propres à chaque fiche redevenue indépendante suivent son identité.
    FOR x IN SELECT e FROM jsonb_array_elements(v_r.dossiers) e WHERE NULLIF(e->>'ancien_principal', '') IS NULL LOOP
      PERFORM public.aligner_identite_groupe((x->>'id')::uuid, v_admin, 'delier_fiches_regroupees');
    END LOOP;
    PERFORM set_config('app.identite_groupe_autorisee', 'off', true);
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

-- Regroupements déjà faits : l'identité d'origine des fiches rattachées est d'abord gardée au journal,
-- puis les dossiers prennent l'identité de leur fiche principale.
UPDATE public.rattachements_dossiers r
   SET dossiers = (SELECT jsonb_agg(CASE WHEN e ? 'nom' THEN e ELSE e || jsonb_build_object('nom', a.nom, 'prenom', a.prenom, 'civilite', a.civilite) END ORDER BY ord)
                     FROM jsonb_array_elements(r.dossiers) WITH ORDINALITY AS t(e, ord)
                     JOIN public.apprenants a ON a.id = (e->>'id')::uuid)
 WHERE r.actif AND EXISTS (SELECT 1 FROM jsonb_array_elements(r.dossiers) e WHERE NOT (e ? 'nom'));
DO $do$
DECLARE v uuid;
BEGIN
  FOR v IN SELECT DISTINCT d.dossier_principal_id FROM public.apprenants d WHERE d.dossier_principal_id IS NOT NULL LOOP
    PERFORM public.aligner_identite_groupe(v, NULL, 'reprise_regroupements_existants');
  END LOOP;
END $do$;
