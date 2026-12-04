CREATE TABLE public.prerequis_signatures_verifiees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL,
  apprenant_id uuid NOT NULL,
  type_document text NOT NULL,
  empreinte text NOT NULL,
  largeur int NOT NULL,
  hauteur int NOT NULL,
  verifie_le timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, empreinte)
);
GRANT SELECT ON public.prerequis_signatures_verifiees TO authenticated;
GRANT ALL ON public.prerequis_signatures_verifiees TO service_role;
ALTER TABLE public.prerequis_signatures_verifiees ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les signatures vérifiées" ON public.prerequis_signatures_verifiees
  FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.prerequis_sig_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Preuve de signature non modifiable' USING ERRCODE = '42501'; END $$;
CREATE TRIGGER trg_prerequis_sig_append_only BEFORE UPDATE OR DELETE ON public.prerequis_signatures_verifiees
  FOR EACH ROW EXECUTE FUNCTION public.prerequis_sig_append_only();

-- Signature propre au document (jamais celle d'un autre document).
CREATE OR REPLACE FUNCTION public.signature_document_extraite(d jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT v FROM (SELECT k, ord, d->>k AS v FROM unnest(ARRAY['signature','_signature_image','signature_apprenant','signatureDataUrl','signature_data_url','onboarding_signature','signature_stagiaire']) WITH ORDINALITY AS u(k, ord)) s
  WHERE coalesce(v,'') ~ '^data:image/png;base64,[A-Za-z0-9+/]+=*$' ORDER BY ord LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.signature_empreinte(s text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT encode(extensions.digest(convert_to(s, 'UTF8'), 'sha256'), 'hex')
$$;

-- Rempli = toutes les conditions de contenu, sans la signature.
CREATE OR REPLACE FUNCTION public.document_prerequis_rempli(p_type text, d jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT d IS NOT NULL
    AND coalesce(d->>'_status', 'completed') = 'completed'
    AND (p_type <> 'cgv-ri-acceptation' OR ((d->>'cgv_accepted') = 'true' AND (d->>'ri_accepted') = 'true'))
    AND (p_type <> 'dossier-bienvenue' OR (
      jsonb_typeof(d->'instantane_validation'->'cases') = 'array'
      AND jsonb_array_length(d->'instantane_validation'->'cases') > 0
      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(d->'instantane_validation'->'cases') c
                      WHERE coalesce(c->>'cle','') NOT LIKE 'etape\_%' AND (c->>'coche') IS DISTINCT FROM 'true')))
$$;

CREATE OR REPLACE FUNCTION public.document_prerequis_signe(p_doc uuid, p_type text, d jsonb) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.signature_document_extraite(d) IS NOT NULL
    AND (p_type <> 'dossier-bienvenue' OR (d->'instantane_validation'->'signature'->>'presente') = 'true')
    AND EXISTS (SELECT 1 FROM public.prerequis_signatures_verifiees v
                WHERE v.document_id = p_doc AND v.empreinte = public.signature_empreinte(public.signature_document_extraite(d)))
$$;
REVOKE EXECUTE ON FUNCTION public.document_prerequis_signe(uuid, text, jsonb) FROM public, anon;

-- Documents candidats de la fiche et des fiches du même stagiaire (même e-mail + nom + prénom).
CREATE OR REPLACE FUNCTION public.prerequis_documents_candidats(p_apprenant uuid)
RETURNS TABLE(document_id uuid, apprenant_id uuid, type_document text, rempli boolean, signature text, signe boolean, propre boolean, updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH a AS (SELECT * FROM public.apprenants WHERE id = p_apprenant AND deleted_at IS NULL)
  SELECT d.id, d.apprenant_id, d.type_document, public.document_prerequis_rempli(d.type_document, d.donnees),
         public.signature_document_extraite(d.donnees), public.document_prerequis_signe(d.id, d.type_document, d.donnees),
         d.apprenant_id = a.id, d.updated_at
  FROM a JOIN public.apprenant_documents_completes d ON true
  JOIN public.apprenants o ON o.id = d.apprenant_id AND o.deleted_at IS NULL
  WHERE d.type_document IN ('test-competences','analyse-besoin','projet-professionnel','cgv-ri-acceptation','dossier-bienvenue')
    AND (o.id = a.id OR (nullif(lower(trim(o.email)),'') = lower(trim(a.email))
         AND lower(public.unaccent_safe(o.nom)) = lower(public.unaccent_safe(a.nom)) AND lower(public.unaccent_safe(o.prenom)) = lower(public.unaccent_safe(a.prenom))))
$$;
REVOKE EXECUTE ON FUNCTION public.prerequis_documents_candidats(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prerequis_documents_candidats(uuid) TO service_role;

-- Enregistre la preuve serveur (appelée par la fonction après décodage du tracé).
CREATE OR REPLACE FUNCTION public.prerequis_attester_signature(p_doc uuid, p_signature text, p_largeur int, p_hauteur int)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d record;
BEGIN
  SELECT * INTO d FROM public.apprenant_documents_completes WHERE id = p_doc;
  IF d.id IS NULL OR public.signature_document_extraite(d.donnees) IS DISTINCT FROM p_signature THEN RETURN false; END IF;
  INSERT INTO public.prerequis_signatures_verifiees(document_id, apprenant_id, type_document, empreinte, largeur, hauteur)
  VALUES (p_doc, d.apprenant_id, d.type_document, public.signature_empreinte(p_signature), p_largeur, p_hauteur)
  ON CONFLICT (document_id, empreinte) DO NOTHING;
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.prerequis_attester_signature(uuid, text, int, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prerequis_attester_signature(uuid, text, int, int) TO service_role;

-- Signature seule d'un document déjà rempli (nouveaux comptes uniquement).
CREATE OR REPLACE FUNCTION public.prerequis_signer_document(p_apprenant uuid, p_type text, p_signature text, p_largeur int, p_hauteur int)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a record; c record; nouveau uuid; maintenant text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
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
                    'signature_precedente_non_valable', donnees->'signature'),
          updated_at = now()
      WHERE id = c.document_id;
    nouveau := c.document_id;
  ELSE
    INSERT INTO public.apprenant_documents_completes(apprenant_id, type_document, titre, donnees, completed_at)
      SELECT p_apprenant, d.type_document, d.titre,
             d.donnees || jsonb_build_object('signature', p_signature, 'signed_at', maintenant, 'signature_ajoutee_seule', true,
                                             'source_document_id', d.id, 'source_apprenant_id', d.apprenant_id),
             now()
      FROM public.apprenant_documents_completes d WHERE d.id = c.document_id
    RETURNING id INTO nouveau;
  END IF;
  PERFORM public.prerequis_attester_signature(nouveau, p_signature, p_largeur, p_hauteur);
  RETURN jsonb_build_object('statut', 'signe', 'document_id', nouveau, 'copie_depuis_autre_fiche', NOT c.propre);
END $$;
REVOKE EXECUTE ON FUNCTION public.prerequis_signer_document(uuid, text, text, int, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prerequis_signer_document(uuid, text, text, int, int) TO service_role;

CREATE OR REPLACE FUNCTION public.prerequis_administratifs_etat(p_apprenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE a record; modalite text; types text[]; t text; res jsonb := '[]'::jsonb; s record; r record; tous boolean := true;
BEGIN
  SELECT id, auth_user_id, type_apprenant, formation_choisie, parcours_version INTO a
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