CREATE OR REPLACE FUNCTION public.corriger_releve_gel_bug(_apprenant_id uuid, _modules integer[], _motif text, _preuves jsonb, _approuve_par text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Procédure retirée (forçait 0 %%) : utiliser corriger_releve_gel_bug_v2 avec avancement prouvé par module' USING ERRCODE = 'P0551';
END $$;
REVOKE EXECUTE ON FUNCTION public.corriger_releve_gel_bug(uuid, integer[], text, jsonb, text) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.corriger_releve_gel_bug_v2(_apprenant_id uuid, _progressions jsonb, _motif text, _preuves jsonb, _approuve_par text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.releve_jalons_fin_acces; c public.releve_jalons_calcul_fige; k text; p numeric; mods int[] := '{}'; lignes jsonb; avant numeric; apres numeric; nid uuid; calc jsonb;
BEGIN
  IF _progressions IS NULL OR jsonb_typeof(_progressions) <> 'object' OR _progressions = '{}'::jsonb THEN RAISE EXCEPTION 'Avancement prouvé par module obligatoire' USING ERRCODE = 'P0552'; END IF;
  IF _preuves IS NULL OR jsonb_typeof(_preuves->'modules') <> 'object' THEN RAISE EXCEPTION 'Preuves par module obligatoires' USING ERRCODE = 'P0552'; END IF;
  IF _motif IS NULL OR length(trim(_motif)) <= 20 THEN RAISE EXCEPTION 'Motif obligatoire'; END IF;
  IF _approuve_par IS NULL OR length(trim(_approuve_par)) = 0 THEN RAISE EXCEPTION 'Approbation nominative obligatoire'; END IF;
  FOR k, p IN SELECT key, CASE WHEN jsonb_typeof(value) = 'number' THEN value::text::numeric END FROM jsonb_each(_progressions) LOOP
    IF k !~ '^-?[0-9]{1,6}$' THEN RAISE EXCEPTION 'Module invalide %', k; END IF;
    IF p IS NULL OR p < 0 OR p >= 100 THEN RAISE EXCEPTION 'Avancement prouvé du module % absent ou hors [0;100[', k USING ERRCODE = 'P0552'; END IF;
    IF NOT (_preuves->'modules' ? k) OR coalesce(_preuves->'modules'->k, 'null'::jsonb) IN ('null'::jsonb, '{}'::jsonb, '""'::jsonb, '[]'::jsonb) THEN
      RAISE EXCEPTION 'Preuve absente pour le module %', k USING ERRCODE = 'P0552';
    END IF;
    mods := mods || k::int;
  END LOOP;
  PERFORM pg_advisory_xact_lock(hashtext('releve_gel_' || _apprenant_id::text));
  IF COALESCE((SELECT e.mis_fin_formation FROM public.edof_fin_formation e WHERE e.apprenant_id = _apprenant_id ORDER BY e.created_at DESC, e.id DESC LIMIT 1), false) THEN
    RAISE EXCEPTION 'Dossier déclaré EDOF : correction refusée' USING ERRCODE = 'P0550';
  END IF;
  SELECT * INTO g FROM public.releve_jalons_fin_acces WHERE apprenant_id = _apprenant_id ORDER BY version DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Aucun relevé gelé'; END IF;
  SELECT * INTO c FROM public.releve_jalons_calcul_fige WHERE gel_id = g.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Calcul figé absent pour le relevé actif'; END IF;
  FOREACH k IN ARRAY mods::text[] LOOP
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(c.calcul->'resultat'->'lignes') l WHERE l->>'moduleId' = k AND (l->>'valide')::boolean) THEN
      RAISE EXCEPTION 'Module % non validé dans le relevé actif', k;
    END IF;
  END LOOP;
  avant := (c.calcul->'resultat'->>'taux')::numeric;
  SELECT jsonb_agg(CASE WHEN _progressions ? (l->>'moduleId')
           THEN l || jsonb_build_object('valide', false, 'progression', (_progressions->>(l->>'moduleId'))::numeric,
                 'contribution', (l->>'poids')::numeric * (_progressions->>(l->>'moduleId'))::numeric / 100, 'invalideParCorrection', true, 'progressionProuvee', true)
           ELSE l END ORDER BY o) INTO lignes
    FROM jsonb_array_elements(c.calcul->'resultat'->'lignes') WITH ORDINALITY t(l, o);
  SELECT least(round(coalesce(sum((l->>'contribution')::numeric), 0), 1), 99.9) INTO apres FROM jsonb_array_elements(lignes) l;
  INSERT INTO public.releve_jalons_fin_acces (apprenant_id, version, fin_acces, nature, historique_prouve, contenu, sources, remplace_id, methode_version, modules_modifies_apres_fin)
  VALUES (g.apprenant_id, g.version + 1, g.fin_acces, 'correction_bug_demontre', g.historique_prouve, g.contenu,
          g.sources || jsonb_build_object('correction', jsonb_build_object('progressions_prouvees', _progressions, 'motif', _motif)),
          g.id, g.methode_version, g.modules_modifies_apres_fin)
  RETURNING id INTO nid;
  calc := jsonb_set(jsonb_set(c.calcul, '{resultat,lignes}', lignes), '{resultat,taux}', to_jsonb(apres))
          || jsonb_build_object('gelId', nid, 'correction', jsonb_build_object('gel_original', g.id, 'modules_invalides', to_jsonb(mods), 'progressions_prouvees', _progressions, 'motif', _motif, 'taux_avant', avant, 'taux_apres', apres));
  INSERT INTO public.releve_jalons_calcul_fige (gel_id, calcul, methode, code_ref, base_gel_id)
  VALUES (nid, calc, c.methode, 'correction-bug-demontre v2 (poids figés, avancement prouvé par module, jamais 0 forcé)', g.id);
  INSERT INTO public.releve_jalons_corrections (apprenant_id, gel_original_id, gel_nouveau_id, modules_invalides, motif, preuves, taux_avant, taux_apres, approuve_par)
  VALUES (_apprenant_id, g.id, nid, mods, _motif, _preuves || jsonb_build_object('progressions', _progressions), avant, apres, _approuve_par);
  RETURN jsonb_build_object('gel_original', g.id, 'gel_nouveau', nid, 'version', g.version + 1, 'taux_avant', avant, 'taux_apres', apres);
END $$;
REVOKE EXECUTE ON FUNCTION public.corriger_releve_gel_bug_v2(uuid, jsonb, text, jsonb, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.corriger_releve_gel_bug_v2(uuid, jsonb, text, jsonb, text) TO service_role;