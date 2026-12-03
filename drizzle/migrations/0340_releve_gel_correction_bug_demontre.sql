ALTER TABLE public.releve_jalons_fin_acces DROP CONSTRAINT releve_jalons_fin_acces_nature_check;
ALTER TABLE public.releve_jalons_fin_acces ADD CONSTRAINT releve_jalons_fin_acces_nature_check CHECK (nature = ANY (ARRAY['fin_acces','protection_apres_fin','ajout_pratique_admin','correction_bug_demontre']));

CREATE TABLE public.releve_jalons_corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apprenant_id uuid NOT NULL,
  gel_original_id uuid NOT NULL REFERENCES public.releve_jalons_fin_acces(id),
  gel_nouveau_id uuid NOT NULL UNIQUE REFERENCES public.releve_jalons_fin_acces(id),
  modules_invalides integer[] NOT NULL,
  motif text NOT NULL CHECK (length(trim(motif)) > 20),
  preuves jsonb NOT NULL,
  taux_avant numeric NOT NULL,
  taux_apres numeric NOT NULL,
  approuve_par text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.releve_jalons_corrections TO authenticated;
GRANT ALL ON public.releve_jalons_corrections TO service_role;
ALTER TABLE public.releve_jalons_corrections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les corrections de releves" ON public.releve_jalons_corrections FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.releve_corrections_immuable() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Journal des corrections de relevés : append-only' USING ERRCODE = '42501'; END $$;
CREATE TRIGGER trg_releve_corrections_immuable BEFORE UPDATE OR DELETE ON public.releve_jalons_corrections FOR EACH ROW EXECUTE FUNCTION public.releve_corrections_immuable();

CREATE OR REPLACE FUNCTION public.corriger_releve_gel_bug(_apprenant_id uuid, _modules integer[], _motif text, _preuves jsonb, _approuve_par text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.releve_jalons_fin_acces; c public.releve_jalons_calcul_fige; m int; lignes jsonb; avant numeric; apres numeric; nid uuid; calc jsonb;
BEGIN
  IF _modules IS NULL OR cardinality(_modules) = 0 THEN RAISE EXCEPTION 'Aucun module à invalider'; END IF;
  IF _preuves IS NULL OR jsonb_typeof(_preuves) <> 'object' OR _preuves = '{}'::jsonb THEN RAISE EXCEPTION 'Preuves obligatoires'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('releve_gel_' || _apprenant_id::text));
  IF EXISTS (SELECT 1 FROM public.edof_fin_formation WHERE apprenant_id = _apprenant_id AND mis_fin_formation IS TRUE) THEN
    RAISE EXCEPTION 'Dossier déclaré EDOF : correction refusée' USING ERRCODE = 'P0550';
  END IF;
  SELECT * INTO g FROM public.releve_jalons_fin_acces WHERE apprenant_id = _apprenant_id ORDER BY version DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Aucun relevé gelé'; END IF;
  SELECT * INTO c FROM public.releve_jalons_calcul_fige WHERE gel_id = g.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Calcul figé absent pour le relevé actif'; END IF;
  FOREACH m IN ARRAY _modules LOOP
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(c.calcul->'resultat'->'lignes') l WHERE (l->>'moduleId')::int = m AND (l->>'valide')::boolean) THEN
      RAISE EXCEPTION 'Module % non validé dans le relevé actif', m;
    END IF;
  END LOOP;
  avant := (c.calcul->'resultat'->>'taux')::numeric;
  SELECT jsonb_agg(CASE WHEN (l->>'moduleId')::int = ANY(_modules)
           THEN l || jsonb_build_object('valide', false, 'progression', 0, 'contribution', 0, 'invalideParCorrection', true)
           ELSE l END ORDER BY o) INTO lignes
    FROM jsonb_array_elements(c.calcul->'resultat'->'lignes') WITH ORDINALITY t(l, o);
  -- Méthode habituelle : taux = somme des contributions (poids figés inchangés), arrondi au dixième.
  SELECT round(coalesce(sum((l->>'contribution')::numeric), 0), 1) INTO apres FROM jsonb_array_elements(lignes) l;
  INSERT INTO public.releve_jalons_fin_acces (apprenant_id, version, fin_acces, nature, historique_prouve, contenu, sources, remplace_id, methode_version, modules_modifies_apres_fin)
  VALUES (g.apprenant_id, g.version + 1, g.fin_acces, 'correction_bug_demontre', g.historique_prouve, g.contenu,
          g.sources || jsonb_build_object('correction', jsonb_build_object('modules_invalides', to_jsonb(_modules), 'motif', _motif)),
          g.id, g.methode_version, g.modules_modifies_apres_fin)
  RETURNING id INTO nid;
  calc := jsonb_set(jsonb_set(c.calcul, '{resultat,lignes}', lignes), '{resultat,taux}', to_jsonb(apres))
          || jsonb_build_object('gelId', nid, 'correction', jsonb_build_object('gel_original', g.id, 'modules_invalides', to_jsonb(_modules), 'motif', _motif, 'taux_avant', avant, 'taux_apres', apres));
  INSERT INTO public.releve_jalons_calcul_fige (gel_id, calcul, methode, code_ref, base_gel_id)
  VALUES (nid, calc, c.methode, 'correction-bug-demontre v1 (poids figés, contributions des modules invalidés à 0)', g.id);
  INSERT INTO public.releve_jalons_corrections (apprenant_id, gel_original_id, gel_nouveau_id, modules_invalides, motif, preuves, taux_avant, taux_apres, approuve_par)
  VALUES (_apprenant_id, g.id, nid, _modules, _motif, _preuves, avant, apres, _approuve_par);
  RETURN jsonb_build_object('gel_original', g.id, 'gel_nouveau', nid, 'version', g.version + 1, 'taux_avant', avant, 'taux_apres', apres);
END $$;
REVOKE EXECUTE ON FUNCTION public.corriger_releve_gel_bug(uuid, integer[], text, jsonb, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.corriger_releve_gel_bug(uuid, integer[], text, jsonb, text) TO service_role;