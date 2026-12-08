CREATE OR REPLACE FUNCTION public.emargement_pratique_matin_signe(p_apprenant_id uuid, p_date date)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
SELECT EXISTS(SELECT 1 FROM emargements_fc e WHERE e.apprenant_id=p_apprenant_id AND e.date_emargement=p_date AND e.demi_journee='matin' AND NOT coalesce(e.absent,false) AND NOT coalesce(e.masque,false) AND public.presentiel_signature_valide(e.signature_data_url))
$function$;

CREATE OR REPLACE FUNCTION public.attestation_fc_controle(p_apprenant uuid)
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