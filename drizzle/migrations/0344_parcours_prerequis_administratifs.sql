ALTER TABLE public.apprenants ADD COLUMN IF NOT EXISTS parcours_version text;
COMMENT ON COLUMN public.apprenants.parcours_version IS 'NULL = parcours historique (comptes existants, jamais modifiés). Attribuée uniquement à la création (trigger) quand parcours_prerequis_config.actif ; immuable.';

CREATE TABLE IF NOT EXISTS public.parcours_prerequis_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  actif boolean NOT NULL DEFAULT false,
  version text NOT NULL DEFAULT 'prerequis_admin_2026_12',
  active_le timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.parcours_prerequis_config TO authenticated;
GRANT ALL ON public.parcours_prerequis_config TO service_role;
ALTER TABLE public.parcours_prerequis_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent et modifient la config parcours" ON public.parcours_prerequis_config
  FOR ALL TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
INSERT INTO public.parcours_prerequis_config (id) VALUES (true) ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.trg_parcours_version_attribution()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c record;
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Seul le serveur attribue la version : une valeur fournie par le client est ignorée.
    NEW.parcours_version := NULL;
    SELECT actif, version INTO c FROM public.parcours_prerequis_config WHERE id;
    IF c.actif IS TRUE THEN NEW.parcours_version := c.version; END IF;
    RETURN NEW;
  END IF;
  IF NEW.parcours_version IS DISTINCT FROM OLD.parcours_version THEN
    RAISE EXCEPTION 'La version de parcours est attribuée à la création et ne peut pas être modifiée.' USING ERRCODE = 'P0580';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_00_parcours_version ON public.apprenants;
CREATE TRIGGER trg_00_parcours_version BEFORE INSERT OR UPDATE OF parcours_version ON public.apprenants
  FOR EACH ROW EXECUTE FUNCTION public.trg_parcours_version_attribution();

CREATE OR REPLACE FUNCTION public.parcours_modalite(p_type text, p_formation text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN lower(coalesce(p_type,'') || ' ' || coalesce(p_formation,'')) ~ '(continu|\mfc\M)' THEN 'fc'
    WHEN lower(coalesce(p_type,'') || ' ' || coalesce(p_formation,'')) ~ '(e-learning|elearning)'
      OR lower(trim(coalesce(p_type,''))) ~ '^(vtc|taxi|ta|va)-e$' THEN 'elearning'
    WHEN lower(trim(coalesce(p_type,''))) IN ('vtc','taxi','ta','va') THEN 'presentiel'
    ELSE 'inconnue'
  END
$$;

CREATE OR REPLACE FUNCTION public.document_admin_valide(p_type text, d jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT d IS NOT NULL
    AND coalesce(d->>'_status', 'completed') = 'completed'
    AND EXISTS (SELECT 1 FROM unnest(ARRAY['signature','_signature_image','signature_apprenant','signatureDataUrl','signature_data_url','onboarding_signature']) k
                WHERE coalesce(d->>k, '') ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$')
    AND (p_type <> 'dossier-bienvenue' OR (
      jsonb_typeof(d->'instantane_validation'->'cases') = 'array'
      AND jsonb_array_length(d->'instantane_validation'->'cases') > 0
      AND (d->'instantane_validation'->'signature'->>'presente') = 'true'
      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(d->'instantane_validation'->'cases') c
                      WHERE coalesce(c->>'cle','') NOT LIKE 'etape\_%' AND (c->>'coche') IS DISTINCT FROM 'true')
    ))
$$;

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
  IF a.parcours_version IS NULL OR modalite = 'fc' THEN
    RETURN jsonb_build_object('version', a.parcours_version, 'modalite', modalite, 'concerne', false, 'debloque', true, 'documents', '[]'::jsonb);
  END IF;
  types := ARRAY['test-competences','analyse-besoin','projet-professionnel','cgv-ri-acceptation'];
  IF modalite = 'elearning' THEN types := types || 'dossier-bienvenue'; END IF;
  FOREACH t IN ARRAY types LOOP
    -- Preuve sur la fiche elle-même, sinon sur une fiche du même e-mail ET même nom/prénom (reconnaissance seule, aucune copie).
    SELECT d.apprenant_id INTO src FROM public.apprenant_documents_completes d
      JOIN public.apprenants o ON o.id = d.apprenant_id AND o.deleted_at IS NULL
      WHERE d.type_document = t AND public.document_admin_valide(t, d.donnees)
        AND (o.id = a.id OR (nullif(lower(trim(o.email)),'') = lower(trim(a.email))
             AND lower(unaccent_safe(o.nom)) = lower(unaccent_safe(a.nom)) AND lower(unaccent_safe(o.prenom)) = lower(unaccent_safe(a.prenom))))
      ORDER BY (o.id = a.id) DESC, d.updated_at DESC NULLS LAST LIMIT 1;
    res := res || jsonb_build_object('type', t, 'complet', src IS NOT NULL, 'source_apprenant_id', src, 'autre_fiche', src IS NOT NULL AND src <> a.id);
    IF src IS NULL THEN tous := false; END IF;
    src := NULL;
  END LOOP;
  RETURN jsonb_build_object('version', a.parcours_version, 'modalite', modalite, 'concerne', true, 'debloque', tous, 'documents', res);
END $$;

CREATE OR REPLACE FUNCTION public.unaccent_safe(v text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT regexp_replace(translate(coalesce(v,''), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿÀÂÄÁÃÅÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝ', 'aaaaaaceeeeiiiinooooouuuuyyAAAAAACEEEEIIIINOOOOOUUUUY'), '[\s''-]+', ' ', 'g')
$$;

REVOKE EXECUTE ON FUNCTION public.prerequis_administratifs_etat(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.prerequis_administratifs_etat(uuid) TO authenticated, service_role;