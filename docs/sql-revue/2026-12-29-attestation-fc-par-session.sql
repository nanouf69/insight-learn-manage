-- 29/12/2026 — Attestation FC contrôlée sur la session ouverte (TAXI et VTC d'une même personne séparées). Aucune donnée modifiée. Rejouable.

CREATE OR REPLACE FUNCTION public.attestation_fc_controle_dossier_session(p_apprenant uuid, p_session uuid)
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
    AND se.nom ILIKE '%formation continue%' AND se.date_debut IS NOT NULL AND (p_session IS NULL OR se.id = p_session)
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
REVOKE ALL ON FUNCTION public.attestation_fc_controle_dossier_session(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attestation_fc_controle_dossier_session(uuid, uuid) TO service_role;

-- Contrôle de la personne : la session du dossier d'abord (inchangé), sinon les signatures de toutes ses sessions
-- de formation continue de même filière, sur ses fiches fusionnées, à un an au plus de la dernière.
-- Une signature faite un jour d'une AUTRE session de la personne n'est datée de ce jour qu'après confirmation d'un administrateur.
CREATE OR REPLACE FUNCTION public.attestation_fc_controle_session(p_apprenant uuid, p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  r jsonb; v_racine uuid; v_session record; v_filiere text; v_conf jsonb; v_besoin int;
  v_douteux boolean; v_confirme boolean; v_m int; v_a int; v_dates jsonb;
BEGIN
  r := public.attestation_fc_controle_dossier_session(p_apprenant, p_session);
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
REVOKE ALL ON FUNCTION public.attestation_fc_controle_session(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attestation_fc_controle_session(uuid, uuid) TO service_role;

-- L'administrateur confirme les jours de présence proposés ; les signatures ne sont jamais modifiées.
CREATE OR REPLACE FUNCTION public.attestation_fc_confirmer_dates(p_apprenant uuid, p_dates text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Action réservée aux administrateurs.';
  END IF;
  SELECT c INTO r FROM session_apprenants sa JOIN sessions se ON se.id = sa.session_id,
    LATERAL public.attestation_fc_controle_session(p_apprenant, sa.session_id) c
   WHERE sa.apprenant_id = p_apprenant AND se.nom ILIKE '%formation continue%' AND COALESCE(sa.liste_attente, false) = false
     AND (c->'dates_a_confirmer' = to_jsonb(p_dates) OR c->'dates' = to_jsonb(p_dates))
   ORDER BY se.date_debut DESC LIMIT 1;
  IF (r->>'autorise')::boolean THEN RETURN r; END IF;
  IF r->'dates_a_confirmer' IS NULL OR r->'dates_a_confirmer' IS DISTINCT FROM to_jsonb(p_dates) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0540', MESSAGE = 'Les signatures ont changé : actualisez avant de confirmer les dates. Rien n''a été enregistré.';
  END IF;
  INSERT INTO audit_journal (operation, cible_type, cible_id, apprenant_id, auteur, avant, apres, origine)
  VALUES ('attestation_fc.dates_confirmees', 'apprenants', p_apprenant::text, p_apprenant, auth.uid(), NULL,
          jsonb_build_object('dates', to_jsonb(p_dates), 'filiere', CASE WHEN r->>'session' ILIKE '%taxi%' THEN 'TAXI' ELSE 'VTC' END),
          'attestation_fc_confirmer_dates');
  RETURN public.attestation_fc_controle_session(p_apprenant, (r->>'session_id')::uuid);
END $$;
REVOKE ALL ON FUNCTION public.attestation_fc_confirmer_dates(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attestation_fc_confirmer_dates(uuid, text[]) TO authenticated, service_role;


-- Sans session précisée : la plus récente (inchangé).
CREATE OR REPLACE FUNCTION public.attestation_fc_controle_dossier(p_apprenant uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.attestation_fc_controle_dossier_session(p_apprenant, NULL) $$;
CREATE OR REPLACE FUNCTION public.attestation_fc_controle(p_apprenant uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.attestation_fc_controle_session(p_apprenant, NULL) $$;

-- Document ou e-mail d'une filière (TAXI ou VTC, lue dans son titre) : dernière session de cette filière,
-- à défaut la session la plus récente.
CREATE OR REPLACE FUNCTION public.attestation_fc_controle_titre(p_apprenant uuid, p_titre text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.attestation_fc_controle_session(p_apprenant, (
    SELECT se.id FROM session_apprenants sa JOIN sessions se ON se.id = sa.session_id
     WHERE sa.apprenant_id = p_apprenant AND COALESCE(sa.liste_attente, false) = false
       AND se.nom ILIKE '%formation continue%' AND se.date_debut IS NOT NULL
       AND ((p_titre ~* 'taxi') <> (p_titre ~* 'vtc')) AND (se.nom ILIKE '%taxi%') = (p_titre ~* 'taxi')
     ORDER BY se.date_debut DESC LIMIT 1)) $$;
REVOKE ALL ON FUNCTION public.attestation_fc_controle_titre(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attestation_fc_controle_titre(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.attestation_fc_autorisee_session(p_apprenant uuid, p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT (COALESCE(public.has_role(auth.uid(), 'admin'), false) OR EXISTS (SELECT 1 FROM apprenants a WHERE a.id = p_apprenant AND a.auth_user_id = auth.uid())) THEN
    RETURN jsonb_build_object('autorise', false, 'motif', 'Accès refusé', 'manquants', '[]'::jsonb);
  END IF;
  RETURN public.attestation_fc_controle_session(p_apprenant, p_session);
END $$;
REVOKE ALL ON FUNCTION public.attestation_fc_autorisee_session(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attestation_fc_autorisee_session(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.garde_attestation_fc_emargements()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb;
BEGIN
  IF NEW.type_document IS DISTINCT FROM 'attestation-fc' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.type_document = 'attestation-fc' AND NEW.url IS NOT DISTINCT FROM OLD.url THEN RETURN NEW; END IF;
  r := public.attestation_fc_controle_titre(NEW.apprenant_id, to_jsonb(NEW)->>'titre');
  IF coalesce((r->>'autorise')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Attestation formation continue refusée : % (%/% signatures)', coalesce(r->>'motif','émargements manquants'), coalesce(r->>'signes','0'), coalesce(r->>'requis','?')
      USING ERRCODE = 'P0540';
  END IF;
  RETURN NEW;
END $$;
