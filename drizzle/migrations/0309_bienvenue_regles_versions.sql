CREATE TABLE public.bienvenue_regles_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version integer NOT NULL UNIQUE,
  regles jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
GRANT SELECT ON public.bienvenue_regles_versions TO anon, authenticated;
GRANT ALL ON public.bienvenue_regles_versions TO service_role;
ALTER TABLE public.bienvenue_regles_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lecture publique des règles de bienvenue" ON public.bienvenue_regles_versions
  FOR SELECT TO anon, authenticated USING (true);

CREATE OR REPLACE FUNCTION public.bienvenue_regles_immuable()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'bienvenue_regles_versions est append-only' USING ERRCODE = '42501';
END $$;
CREATE TRIGGER trg_bienvenue_regles_immuable BEFORE UPDATE OR DELETE ON public.bienvenue_regles_versions
  FOR EACH ROW EXECUTE FUNCTION public.bienvenue_regles_immuable();

CREATE OR REPLACE FUNCTION public.bienvenue_regles_publier(_regles jsonb, _version_attendue integer)
RETURNS public.bienvenue_regles_versions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _courante integer;
  _r jsonb;
  _ids text[] := '{}';
  _row public.bienvenue_regles_versions;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'admin_required' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(_regles) <> 'array' OR jsonb_array_length(_regles) > 100 THEN
    RAISE EXCEPTION 'regles_invalides' USING ERRCODE = '22023';
  END IF;
  FOR _r IN SELECT * FROM jsonb_array_elements(_regles) LOOP
    IF jsonb_typeof(_r->'id') <> 'string' OR length(_r->>'id') NOT BETWEEN 1 AND 64
       OR jsonb_typeof(_r->'texte') <> 'string' OR length(btrim(_r->>'texte')) NOT BETWEEN 1 AND 2000
       OR jsonb_typeof(_r->'actif') <> 'boolean' OR (_r->>'id') = ANY(_ids) THEN
      RAISE EXCEPTION 'regle_invalide' USING ERRCODE = '22023';
    END IF;
    _ids := _ids || (_r->>'id');
  END LOOP;
  PERFORM pg_advisory_xact_lock(hashtext('bienvenue_regles_versions'));
  SELECT coalesce(max(version), 0) INTO _courante FROM public.bienvenue_regles_versions;
  IF _courante <> coalesce(_version_attendue, 0) THEN
    RAISE EXCEPTION 'version_perimee' USING ERRCODE = '40001';
  END IF;
  INSERT INTO public.bienvenue_regles_versions (version, regles, created_by)
  VALUES (_courante + 1, _regles, auth.uid()) RETURNING * INTO _row;
  RETURN _row;
END $$;
REVOKE EXECUTE ON FUNCTION public.bienvenue_regles_publier(jsonb, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.bienvenue_regles_publier(jsonb, integer) TO authenticated, service_role;

CREATE TABLE public.bienvenue_regles_reponses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apprenant_id uuid NOT NULL,
  version_id uuid NOT NULL REFERENCES public.bienvenue_regles_versions(id),
  regle_id text NOT NULL,
  coche boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (apprenant_id, version_id, regle_id)
);
CREATE INDEX bienvenue_regles_reponses_version_idx ON public.bienvenue_regles_reponses (version_id);
GRANT SELECT ON public.bienvenue_regles_reponses TO authenticated;
GRANT ALL ON public.bienvenue_regles_reponses TO service_role;
ALTER TABLE public.bienvenue_regles_reponses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les cases de bienvenue" ON public.bienvenue_regles_reponses
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

ALTER PUBLICATION supabase_realtime ADD TABLE public.bienvenue_regles_versions;