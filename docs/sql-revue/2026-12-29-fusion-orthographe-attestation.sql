-- 29/12/2026 — Après une fusion : orthographe choisie appliquée partout, attestation FC débloquée par les signatures de la personne.
-- Aucune signature, fiche ni facture modifiée à l'installation. Rejouable.

CREATE OR REPLACE FUNCTION public.attestation_fc_controle_dossier(p_apprenant uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s record; d date; c text; attendu numeric; manquants jsonb := '[]'::jsonb; requis int := 0; signes int := 0;
BEGIN
  IF p_apprenant IS NULL THEN RETURN jsonb_build_object('autorise', false, 'motif', 'Apprenant inconnu', 'manquants', '[]'::jsonb); END IF;
  SELECT se.id, se.nom, se.heure_debut, se.heure_fin, se.date_debut::date AS dd, coalesce(se.date_fin, se.date_debut)::date AS df INTO s
  FROM session_apprenants sa JOIN sessions se ON se.id = sa.session_id
  WHERE sa.apprenant_id = p_apprenant AND coalesce(sa.liste_attente, false) = false
    AND se.nom ILIKE '%formation continue%' AND se.date_debut IS NOT NULL
  ORDER BY se.date_debut DESC LIMIT 1;
  IF s.id IS NULL THEN
    RETURN jsonb_build_object('autorise', false, 'motif', 'Aucune session de formation continue trouvée', 'manquants', '[]'::jsonb);
  END IF;
  FOR d IN SELECT g::date FROM generate_series(s.dd, s.df, interval '1 day') g WHERE extract(isodow FROM g) < 6 LOOP
    FOREACH c IN ARRAY ARRAY['matin','apres_midi'] LOOP
      requis := requis + 1;
      attendu := CASE WHEN c='matin' THEN 3 ELSE 4 END;
      IF EXISTS (SELECT 1 FROM emargements_fc e WHERE e.apprenant_id = p_apprenant AND e.date_emargement = d AND e.demi_journee = c
                 AND coalesce(e.masque, false) = false AND coalesce(e.absent, false) = false AND e.signed_at IS NOT NULL
                 AND e.signature_data_url ~* '^data:image/(png|jpeg|jpg);base64,[a-z0-9+/=[:space:]]+$'
                 AND length(e.signature_data_url) > 200
                 AND public.presentiel_signature_valide(e.signature_data_url)) OR EXISTS (SELECT 1 FROM fc_signatures_papier p JOIN documents_inscription doc ON doc.id=p.document_id WHERE p.apprenant_id=p_apprenant AND p.session_id=s.id AND p.date_presence=d AND p.creneau=c AND p.heures=attendu AND coalesce(doc.url,'')<>'' AND coalesce(doc.statut,'') NOT IN ('refuse','refusee')) THEN
        signes := signes + 1;
      ELSE
        manquants := manquants || jsonb_build_object('date', d, 'creneau', c);
      END IF;
    END LOOP;
  END LOOP;
  RETURN jsonb_build_object('autorise', requis > 0 AND signes = requis, 'requis', requis, 'signes', signes,
    'session_id', s.id, 'session', s.nom, 'manquants', manquants,
    'motif', CASE WHEN requis = 0 THEN 'Aucun jour de formation dans la session' WHEN signes = requis THEN NULL ELSE 'Émargements manquants' END);
END $function$;
REVOKE ALL ON FUNCTION public.attestation_fc_controle_dossier(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attestation_fc_controle_dossier(uuid) TO service_role;

-- Contrôle de la personne : la session du dossier d'abord (inchangé), sinon les signatures de toutes ses sessions
-- de formation continue de même filière, sur ses fiches fusionnées, à un an au plus de la dernière.
-- Une signature faite un jour d'une AUTRE session de la personne n'est datée de ce jour qu'après confirmation d'un administrateur.
CREATE OR REPLACE FUNCTION public.attestation_fc_controle(p_apprenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  r jsonb; v_racine uuid; v_session record; v_filiere text; v_conf jsonb; v_besoin int;
  v_douteux boolean; v_confirme boolean; v_m int; v_a int; v_dates jsonb;
BEGIN
  r := public.attestation_fc_controle_dossier(p_apprenant);
  IF r->>'session_id' IS NULL OR COALESCE((r->>'requis')::int, 0) = 0 THEN RETURN r; END IF;
  SELECT COALESCE(dossier_principal_id, id) INTO v_racine FROM apprenants WHERE id = p_apprenant;
  SELECT s.id, s.nom, s.date_debut::date AS dd INTO v_session FROM sessions s WHERE s.id = (r->>'session_id')::uuid;
  v_filiere := CASE WHEN v_session.nom ILIKE '%taxi%' THEN 'TAXI' ELSE 'VTC' END;
  v_besoin := (r->>'requis')::int / 2;
  SELECT COALESCE(j.apres->'dates', '[]'::jsonb) INTO v_conf FROM audit_journal j
   WHERE j.operation = 'attestation_fc.dates_confirmees' AND j.apres->>'filiere' = v_filiere
     AND j.apprenant_id IN (SELECT a.id FROM apprenants a WHERE COALESCE(a.dossier_principal_id, a.id) = v_racine)
   ORDER BY j.event_id DESC LIMIT 1;
  v_conf := COALESCE(v_conf, '[]'::jsonb);

  WITH ses AS (
    SELECT sa.apprenant_id, se.id, se.date_debut::date AS dd, COALESCE(se.date_fin, se.date_debut)::date AS df
      FROM session_apprenants sa JOIN sessions se ON se.id = sa.session_id JOIN apprenants a ON a.id = sa.apprenant_id
     WHERE COALESCE(a.dossier_principal_id, a.id) = v_racine AND a.deleted_at IS NULL AND COALESCE(a.abandonnee, false) = false
       AND COALESCE(sa.liste_attente, false) = false AND se.nom ILIKE '%formation continue%' AND se.date_debut IS NOT NULL
       AND (se.nom ILIKE '%taxi%') = (v_filiere = 'TAXI')
       AND se.date_debut::date BETWEEN (v_session.dd - interval '1 year')::date AND (v_session.dd + interval '1 year')::date
  ), prevu AS (
    SELECT ses.*, g::date AS d, c FROM ses, generate_series(ses.dd, ses.df, interval '1 day') g, unnest(ARRAY['matin','apres_midi']) c
     WHERE extract(isodow FROM g) < 6
  ), signe AS (
    SELECT p.d, p.c, p.dd, p.df, (e.signed_at AT TIME ZONE 'Europe/Paris')::date AS fait
      FROM prevu p JOIN emargements_fc e ON e.apprenant_id = p.apprenant_id AND e.date_emargement = p.d AND e.demi_journee = p.c
     WHERE COALESCE(e.masque, false) = false AND COALESCE(e.absent, false) = false AND e.signed_at IS NOT NULL
       AND e.signature_data_url ~* '^data:image/(png|jpeg|jpg);base64,[a-z0-9+/=[:space:]]+$'
       AND length(e.signature_data_url) > 200 AND public.presentiel_signature_valide(e.signature_data_url)
    UNION ALL
    SELECT p.d, p.c, p.dd, p.df, p.d FROM prevu p
      JOIN fc_signatures_papier f ON f.apprenant_id = p.apprenant_id AND f.session_id = p.id AND f.date_presence = p.d AND f.creneau = p.c
       AND f.heures = CASE WHEN p.c = 'matin' THEN 3 ELSE 4 END
      JOIN documents_inscription doc ON doc.id = f.document_id
     WHERE COALESCE(doc.url, '') <> '' AND COALESCE(doc.statut, '') NOT IN ('refuse', 'refusee')
  ), date_signe AS (
    SELECT s.d, s.c, s.fait,
      (s.fait <> s.d AND s.fait NOT BETWEEN s.dd AND s.df AND EXISTS (SELECT 1 FROM prevu p WHERE p.d = s.fait)) AS autre_session
      FROM signe s
  ), effectif AS (
    SELECT DISTINCT CASE WHEN autre_session THEN fait ELSE d END AS d, c FROM date_signe
  ), retenu AS (
    SELECT d, c, row_number() OVER (PARTITION BY c ORDER BY d DESC) AS n FROM effectif
  )
  SELECT (SELECT COALESCE(bool_or(autre_session), false) FROM date_signe),
         (SELECT COALESCE(bool_and(v_conf ? fait::text), true) FROM date_signe WHERE autre_session),
         count(*) FILTER (WHERE c = 'matin'), count(*) FILTER (WHERE c = 'apres_midi'),
         (SELECT COALESCE(jsonb_agg(x.d ORDER BY x.d), '[]'::jsonb) FROM (SELECT DISTINCT d::text AS d FROM retenu WHERE n <= v_besoin) x)
    INTO v_douteux, v_confirme, v_m, v_a, v_dates FROM effectif;

  IF (r->>'autorise')::boolean AND NOT v_douteux THEN RETURN r; END IF;
  IF v_m < v_besoin OR v_a < v_besoin THEN
    IF (r->>'autorise')::boolean THEN RETURN r; END IF;
    RETURN r || jsonb_build_object('signes_personne', v_m + v_a);
  END IF;
  r := r || jsonb_build_object('signes', v_besoin * 2, 'manquants', '[]'::jsonb, 'plusieurs_sessions', true);
  IF v_douteux AND NOT v_confirme THEN
    RETURN r || jsonb_build_object('autorise', false, 'dates_a_confirmer', v_dates,
      'motif', 'signatures faites un jour d''une autre session, dates de présence à confirmer');
  END IF;
  RETURN r || jsonb_build_object('autorise', true, 'motif', NULL, 'dates', v_dates);
END $$;
REVOKE ALL ON FUNCTION public.attestation_fc_controle(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attestation_fc_controle(uuid) TO service_role;

-- L'administrateur confirme les jours de présence proposés ; les signatures ne sont jamais modifiées.
CREATE OR REPLACE FUNCTION public.attestation_fc_confirmer_dates(p_apprenant uuid, p_dates text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Action réservée aux administrateurs.';
  END IF;
  r := public.attestation_fc_controle(p_apprenant);
  IF (r->>'autorise')::boolean THEN RETURN r; END IF;
  IF r->'dates_a_confirmer' IS NULL OR r->'dates_a_confirmer' IS DISTINCT FROM to_jsonb(p_dates) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0540', MESSAGE = 'Les signatures ont changé : actualisez avant de confirmer les dates. Rien n''a été enregistré.';
  END IF;
  INSERT INTO audit_journal (operation, cible_type, cible_id, apprenant_id, auteur, avant, apres, origine)
  VALUES ('attestation_fc.dates_confirmees', 'apprenants', p_apprenant::text, p_apprenant, auth.uid(), NULL,
          jsonb_build_object('dates', to_jsonb(p_dates), 'filiere', CASE WHEN r->>'session' ILIKE '%taxi%' THEN 'TAXI' ELSE 'VTC' END),
          'attestation_fc_confirmer_dates');
  RETURN public.attestation_fc_controle(p_apprenant);
END $$;
REVOKE ALL ON FUNCTION public.attestation_fc_confirmer_dates(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attestation_fc_confirmer_dates(uuid, text[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.rattacher_fiches_existantes(
  p_operation_id uuid, p_principal uuid, p_rattache uuid, p_compte_attendu uuid, p_confirmations text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_deja public.rattachements_dossiers%ROWTYPE;
  v_ra uuid; v_rb uuid; v_ap jsonb; v_compte uuid; v_cote text;
  v_dossiers jsonb; v_insc jsonb := '[]'::jsonb; v_conflit boolean; v_id uuid; r record;
  v_retire jsonb; v_email text; v_emails jsonb := '[]'::jsonb; v_identite jsonb;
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
  -- Deux comptes : l'administrateur désigne celui qu'il conserve ; un seul compte : il doit être celui de la comparaison.
  SELECT (c->>'uid')::uuid, c->>'cote', c->>'email' INTO v_compte, v_cote, v_email FROM jsonb_array_elements(v_ap->'comptes') c
   ORDER BY ((c->>'uid')::uuid IS NOT DISTINCT FROM p_compte_attendu) DESC LIMIT 1;
  IF v_compte IS DISTINCT FROM p_compte_attendu THEN
    RAISE EXCEPTION USING ERRCODE = 'P0655', MESSAGE = 'Les comptes de ces fiches ont changé depuis la comparaison : relancez la comparaison. Rien n''a été modifié.';
  END IF;

  PERFORM set_config('app.regroupement_sans_envoi', 'on', true);
  SELECT jsonb_agg(jsonb_build_object('id', d.id, 'ancien_principal', d.dossier_principal_id, 'nom', d.nom, 'prenom', d.prenom, 'civilite', d.civilite) ORDER BY d.id)
    INTO v_dossiers FROM public.apprenants d WHERE COALESCE(d.dossier_principal_id, d.id) = v_rb;
  -- Compte non conservé : seulement détaché de sa fiche (jamais supprimé ni désactivé), gardé au journal.
  SELECT jsonb_build_object('uid', c->>'uid', 'apprenant_id', c->>'apprenant_id', 'email', c->>'email') INTO v_retire
    FROM jsonb_array_elements(v_ap->'comptes') c WHERE (c->>'uid')::uuid IS DISTINCT FROM v_compte LIMIT 1;
  IF v_retire IS NOT NULL THEN
    UPDATE public.apprenants SET auth_user_id = NULL WHERE id = (v_retire->>'apprenant_id')::uuid;
  END IF;
  -- Une personne, une adresse : celle du compte conservé, sinon celle de la fiche principale.
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_ap->'avertissements') x WHERE x->>'code' = 'email_different') THEN
    v_email := COALESCE(NULLIF(btrim(v_email), ''),
      (SELECT NULLIF(btrim(a.email), '') FROM public.apprenants a WHERE a.id = v_ra),
      (SELECT min(btrim(a.email)) FROM public.apprenants a WHERE a.dossier_principal_id = v_ra AND btrim(a.email) <> ''));
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', d.id, 'email', d.email) ORDER BY d.id), '[]'::jsonb) INTO v_emails
      FROM public.apprenants d WHERE COALESCE(d.dossier_principal_id, d.id) IN (v_ra, v_rb)
       AND lower(btrim(COALESCE(d.email, ''))) <> lower(v_email);
    PERFORM set_config('app.changement_email_autorise', 'on', true);
    UPDATE public.apprenants SET email = v_email WHERE id IN (SELECT (e->>'id')::uuid FROM jsonb_array_elements(v_emails) e);
    PERFORM set_config('app.changement_email_autorise', 'off', true);
  END IF;
  UPDATE public.apprenants SET dossier_principal_id = v_ra WHERE COALESCE(dossier_principal_id, id) = v_rb;
  -- Les ajouts de formation déjà journalisés suivent la personne ; une clé déjà prise côté principal
  -- est seulement mise en veille (jamais supprimée) et rétablie à la déliaison.
  FOR r IN SELECT i.id, i.cle_doublon, i.active FROM public.inscriptions_formations i WHERE i.dossier_principal_id = v_rb ORDER BY i.id LOOP
    v_conflit := r.active AND EXISTS (SELECT 1 FROM public.inscriptions_formations i
                  WHERE i.dossier_principal_id = v_ra AND i.cle_doublon = r.cle_doublon AND i.active);
    UPDATE public.inscriptions_formations SET dossier_principal_id = v_ra, active = (active AND NOT v_conflit) WHERE id = r.id;
    v_insc := v_insc || jsonb_build_object('id', r.id, 'ancienne_active', r.active);
  END LOOP;
  -- Orthographe de l'autre fiche choisie par l'administrateur : portée par la fiche principale, l'ancienne gardée au journal.
  IF 'orthographe_rattachee' = ANY (COALESCE(p_confirmations, ARRAY[]::text[])) THEN
    SELECT jsonb_build_object('nom', p.nom, 'prenom', p.prenom, 'civilite', p.civilite,
                              'nouveau_nom', x.nom, 'nouveau_prenom', x.prenom) INTO v_identite
      FROM public.apprenants p, public.apprenants x
     WHERE p.id = v_ra AND x.id = v_rb AND btrim(COALESCE(x.nom, '')) <> '' AND btrim(COALESCE(x.prenom, '')) <> ''
       AND (p.nom IS DISTINCT FROM x.nom OR p.prenom IS DISTINCT FROM x.prenom);
    IF v_identite IS NOT NULL THEN
      UPDATE public.apprenants SET nom = v_identite->>'nouveau_nom', prenom = v_identite->>'nouveau_prenom' WHERE id = v_ra;
      PERFORM set_config('app.regroupement_sans_envoi', 'on', true);
    END IF;
  END IF;
  -- L'identité de la fiche principale choisie devient celle de tous ses dossiers (originaux gardés au journal).
  PERFORM public.aligner_identite_groupe(v_ra, v_admin, 'rattacher_fiches_existantes');
  PERFORM set_config('app.regroupement_sans_envoi', 'off', true);

  INSERT INTO public.rattachements_dossiers (operation_id, racine_principale, racine_rattachee, dossiers, inscriptions,
                                             compte_uid, compte_cote, constat, cree_par)
  VALUES (p_operation_id, v_ra, v_rb, v_dossiers, v_insc, v_compte, v_cote,
          jsonb_build_object('preuves', v_ap->'preuves', 'doublons', v_ap->'doublons', 'confirmations', to_jsonb(COALESCE(p_confirmations, ARRAY[]::text[])),
                             'compte_retire', v_retire, 'emails', v_emails, 'identite_principale', v_identite),
          v_admin)
  RETURNING id INTO v_id;
  INSERT INTO public.audit_journal (operation, cible_type, cible_id, apprenant_id, auteur, avant, apres, origine)
  VALUES ('dossiers.regroupement', 'apprenants', v_rb::text, v_rb, v_admin,
          jsonb_build_object('dossiers', v_dossiers, 'compte_retire', v_retire, 'emails', v_emails, 'identite_principale', v_identite),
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
    -- Orthographe de la fiche principale : remise comme avant, sauf si elle a été corrigée depuis.
    IF jsonb_typeof(v_r.constat->'identite_principale') = 'object' THEN
      UPDATE public.apprenants SET nom = v_r.constat->'identite_principale'->>'nom', prenom = v_r.constat->'identite_principale'->>'prenom'
       WHERE id = v_r.racine_principale AND nom = v_r.constat->'identite_principale'->>'nouveau_nom'
         AND prenom = v_r.constat->'identite_principale'->>'nouveau_prenom';
    END IF;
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
    -- Adresses et compte détaché : remis comme avant la fusion.
    PERFORM set_config('app.changement_email_autorise', 'on', true);
    FOR x IN SELECT e FROM jsonb_array_elements(COALESCE(v_r.constat->'emails', '[]'::jsonb)) e LOOP
      UPDATE public.apprenants SET email = x->>'email' WHERE id = (x->>'id')::uuid;
    END LOOP;
    PERFORM set_config('app.changement_email_autorise', 'off', true);
    IF jsonb_typeof(v_r.constat->'compte_retire') = 'object' THEN
      IF EXISTS (SELECT 1 FROM public.apprenants d WHERE d.auth_user_id = (v_r.constat->'compte_retire'->>'uid')::uuid) THEN
        RAISE EXCEPTION USING ERRCODE = 'P0656', MESSAGE = 'Le compte détaché lors de la fusion est maintenant utilisé par une autre fiche : séparation impossible en l''état. Rien n''a été modifié.';
      END IF;
      UPDATE public.apprenants SET auth_user_id = (v_r.constat->'compte_retire'->>'uid')::uuid
       WHERE id = (v_r.constat->'compte_retire'->>'apprenant_id')::uuid AND auth_user_id IS NULL;
      IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = 'P0656', MESSAGE = 'Le compte détaché ne peut pas être remis sur sa fiche d''origine : séparation impossible en l''état. Rien n''a été modifié.';
      END IF;
    END IF;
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
