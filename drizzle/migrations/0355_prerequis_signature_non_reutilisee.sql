CREATE OR REPLACE FUNCTION public.prerequis_attester_signature(p_doc uuid, p_signature text, p_largeur int, p_hauteur int)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d record; v_empreinte text;
BEGIN
  IF p_signature IS NULL THEN RETURN false; END IF;
  SELECT * INTO d FROM public.apprenant_documents_completes WHERE id = p_doc;
  IF d.id IS NULL OR public.signature_document_extraite(d.donnees) IS DISTINCT FROM p_signature THEN RETURN false; END IF;
  v_empreinte := public.signature_empreinte(p_signature);
  PERFORM pg_advisory_xact_lock(hashtext(v_empreinte));
  IF EXISTS (SELECT 1 FROM public.prerequis_signatures_verifiees v
             WHERE v.empreinte = v_empreinte AND v.type_document <> d.type_document) THEN
    RETURN false;
  END IF;
  INSERT INTO public.prerequis_signatures_verifiees(document_id, apprenant_id, type_document, empreinte, largeur, hauteur)
  VALUES (p_doc, d.apprenant_id, d.type_document, v_empreinte, p_largeur, p_hauteur)
  ON CONFLICT (document_id, empreinte) DO NOTHING;
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.prerequis_attester_signature(uuid, text, int, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prerequis_attester_signature(uuid, text, int, int) TO service_role;

CREATE OR REPLACE FUNCTION public.prerequis_signer_document(p_apprenant uuid, p_type text, p_signature text, p_largeur int, p_hauteur int)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a record; c record; nouveau uuid; atteste boolean; maintenant text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
BEGIN
  SELECT * INTO a FROM public.apprenants WHERE id = p_apprenant AND deleted_at IS NULL FOR UPDATE;
  IF a.id IS NULL OR a.parcours_version IS NULL THEN RAISE EXCEPTION 'Parcours non concerné' USING ERRCODE = '42501'; END IF;
  IF p_type NOT IN ('test-competences','analyse-besoin','projet-professionnel','cgv-ri-acceptation') THEN
    RAISE EXCEPTION 'Ce document doit être signé dans son formulaire' USING ERRCODE = '22023'; END IF;
  IF coalesce(p_signature,'') !~ '^data:image/png;base64,[A-Za-z0-9+/]+=*$' THEN RAISE EXCEPTION 'Signature invalide' USING ERRCODE = '22023'; END IF;
  IF EXISTS (SELECT 1 FROM public.prerequis_documents_candidats(p_apprenant) x WHERE x.type_document = p_type AND x.rempli AND x.signe) THEN
    RETURN jsonb_build_object('statut', 'deja_signe'); END IF;
  SELECT x.* INTO c FROM public.prerequis_documents_candidats(p_apprenant) x
    WHERE x.type_document = p_type AND x.rempli ORDER BY x.propre DESC, x.updated_at DESC NULLS LAST LIMIT 1;
  IF c.document_id IS NULL THEN RAISE EXCEPTION 'Document à remplir d''abord' USING ERRCODE = 'P0002'; END IF;
  IF c.propre THEN
    UPDATE public.apprenant_documents_completes
      SET donnees = donnees || jsonb_build_object('signature', p_signature, 'signed_at', maintenant, 'signature_ajoutee_seule', true,
                    'signature_precedente_non_valable', donnees->'signature'), updated_at = now()
      WHERE id = c.document_id;
    nouveau := c.document_id;
  ELSE
    INSERT INTO public.apprenant_documents_completes(apprenant_id, type_document, titre, donnees, completed_at)
      SELECT p_apprenant, d.type_document, d.titre,
              d.donnees || jsonb_build_object('signature', p_signature, 'signed_at', maintenant, 'signature_ajoutee_seule', true,
                                             'source_document_id', d.id, 'source_apprenant_id', d.apprenant_id), now()
      FROM public.apprenant_documents_completes d WHERE d.id = c.document_id
    RETURNING id INTO nouveau;
  END IF;
  SELECT public.prerequis_attester_signature(nouveau, p_signature, p_largeur, p_hauteur) INTO atteste;
  IF NOT atteste THEN RAISE EXCEPTION 'Cette image de signature est déjà utilisée pour un autre document.' USING ERRCODE = 'P0582'; END IF;
  RETURN jsonb_build_object('statut', 'signe', 'document_id', nouveau, 'copie_depuis_autre_fiche', NOT c.propre);
END $$;
REVOKE EXECUTE ON FUNCTION public.prerequis_signer_document(uuid, text, text, int, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prerequis_signer_document(uuid, text, text, int, int) TO service_role;