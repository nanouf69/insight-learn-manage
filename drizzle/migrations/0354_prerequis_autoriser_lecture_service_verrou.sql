CREATE OR REPLACE FUNCTION public.prerequis_administratifs_etat(p_apprenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE a record; modalite text; types text[]; t text; res jsonb := '[]'::jsonb; s record; r record; tous boolean := true;
BEGIN
  SELECT id, auth_user_id, type_apprenant, formation_choisie, parcours_version INTO a
    FROM public.apprenants WHERE id = p_apprenant AND deleted_at IS NULL;
  IF a.id IS NULL THEN RAISE EXCEPTION 'Dossier introuvable' USING ERRCODE = 'P0002'; END IF;
  IF NOT (a.auth_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin') OR current_setting('role', true) = 'service_role' OR auth.uid() IS NULL AND session_user IN ('postgres','service_role','supabase_admin')) THEN
    RAISE EXCEPTION 'Non autorisé' USING ERRCODE = '42501';
  END IF;
  modalite := public.parcours_modalite(a.type_apprenant, a.formation_choisie);
  IF a.parcours_version IS NULL OR modalite NOT IN ('elearning','presentiel') THEN
    RETURN jsonb_build_object('version', a.parcours_version, 'modalite', modalite, 'concerne', false, 'debloque', true, 'documents', '[]'::jsonb);
  END IF;
  types := ARRAY['test-competences','analyse-besoin','projet-professionnel','cgv-ri-acceptation']::text[];
  IF modalite = 'elearning' THEN types := array_append(types, 'dossier-bienvenue'::text); END IF;
  FOREACH t IN ARRAY types LOOP
    SELECT * INTO s FROM public.prerequis_documents_candidats(p_apprenant) x WHERE x.type_document = t AND x.rempli AND x.signe
      ORDER BY x.propre DESC, x.updated_at DESC NULLS LAST LIMIT 1;
    SELECT * INTO r FROM public.prerequis_documents_candidats(p_apprenant) x WHERE x.type_document = t AND x.rempli
      ORDER BY x.propre DESC, x.updated_at DESC NULLS LAST LIMIT 1;
    res := res || jsonb_build_object('type', t,
      'complet', s.document_id IS NOT NULL,
      'rempli', r.document_id IS NOT NULL,
      'a_signer', s.document_id IS NULL AND r.document_id IS NOT NULL,
      'source_apprenant_id', coalesce(s.apprenant_id, r.apprenant_id),
      'autre_fiche', coalesce(s.apprenant_id, r.apprenant_id) IS NOT NULL AND coalesce(s.apprenant_id, r.apprenant_id) <> a.id);
    IF s.document_id IS NULL THEN tous := false; END IF;
    s := NULL; r := NULL;
  END LOOP;
  RETURN jsonb_build_object('version', a.parcours_version, 'modalite', modalite, 'concerne', true, 'debloque', tous, 'documents', res);
END $$;
REVOKE EXECUTE ON FUNCTION public.prerequis_administratifs_etat(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.prerequis_administratifs_etat(uuid) TO authenticated, service_role;