CREATE OR REPLACE FUNCTION public.prerequis_administratifs_etat(p_apprenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE a record; modalite text; types text[]; t text; res jsonb := '[]'::jsonb; src uuid; tous boolean := true;
BEGIN
  SELECT id, auth_user_id, email, nom, prenom, type_apprenant, formation_choisie, parcours_version INTO a
    FROM public.apprenants WHERE id = p_apprenant AND deleted_at IS NULL;
  IF a.id IS NULL THEN RAISE EXCEPTION 'Dossier introuvable' USING ERRCODE = 'P0002'; END IF;
  IF NOT (a.auth_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin') OR auth.uid() IS NULL AND session_user IN ('postgres','service_role','supabase_admin')) THEN
    RAISE EXCEPTION 'Non autorisé' USING ERRCODE = '42501';
  END IF;
  modalite := public.parcours_modalite(a.type_apprenant, a.formation_choisie);
  IF a.parcours_version IS NULL OR modalite NOT IN ('elearning','presentiel') THEN
    RETURN jsonb_build_object('version', a.parcours_version, 'modalite', modalite, 'concerne', false, 'debloque', true, 'documents', '[]'::jsonb);
  END IF;
  types := ARRAY['test-competences','analyse-besoin','projet-professionnel','cgv-ri-acceptation']::text[];
  IF modalite = 'elearning' THEN types := array_append(types, 'dossier-bienvenue'::text); END IF;
  FOREACH t IN ARRAY types LOOP
    SELECT d.apprenant_id INTO src FROM public.apprenant_documents_completes d
      JOIN public.apprenants o ON o.id = d.apprenant_id AND o.deleted_at IS NULL
      WHERE d.type_document = t AND public.document_admin_valide(t, d.donnees)
        AND (o.id = a.id OR (nullif(lower(trim(o.email)),'') = lower(trim(a.email))
             AND lower(public.unaccent_safe(o.nom)) = lower(public.unaccent_safe(a.nom)) AND lower(public.unaccent_safe(o.prenom)) = lower(public.unaccent_safe(a.prenom))))
      ORDER BY (o.id = a.id) DESC, d.updated_at DESC NULLS LAST LIMIT 1;
    res := res || jsonb_build_object('type', t, 'complet', src IS NOT NULL, 'source_apprenant_id', src, 'autre_fiche', src IS NOT NULL AND src <> a.id);
    IF src IS NULL THEN tous := false; END IF;
    src := NULL;
  END LOOP;
  RETURN jsonb_build_object('version', a.parcours_version, 'modalite', modalite, 'concerne', true, 'debloque', tous, 'documents', res);
END $$;