CREATE OR REPLACE FUNCTION public.releve_calcul_double_controle()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE s numeric := 0; nonval boolean := false; l jsonb; attendu numeric; t numeric;
BEGIN
  IF jsonb_typeof(NEW.calcul->'resultat'->'lignes') <> 'array' THEN
    RAISE EXCEPTION 'Double contrôle : lignes de calcul absentes' USING ERRCODE = 'P0560';
  END IF;
  FOR l IN SELECT x FROM jsonb_array_elements(NEW.calcul->'resultat'->'lignes') x LOOP
    IF (l->>'poids') IS NULL OR (l->>'progression') IS NULL OR (l->>'contribution') IS NULL THEN
      RAISE EXCEPTION 'Double contrôle : ligne % incomplète', l->>'moduleId' USING ERRCODE = 'P0560';
    END IF;
    IF (l->>'progression')::numeric < 0 OR (l->>'progression')::numeric > 100 THEN
      RAISE EXCEPTION 'Double contrôle : avancement hors bornes (module %)', l->>'moduleId' USING ERRCODE = 'P0560';
    END IF;
    IF coalesce((l->>'valide')::boolean, false) AND (l->>'progression')::numeric <> 100 THEN
      RAISE EXCEPTION 'Double contrôle : module % validé sans 100 %%', l->>'moduleId' USING ERRCODE = 'P0560';
    END IF;
    IF abs((l->>'contribution')::numeric - (l->>'poids')::numeric * (l->>'progression')::numeric / 100) > 0.000001 THEN
      RAISE EXCEPTION 'Double contrôle : contribution divergente (module %)', l->>'moduleId' USING ERRCODE = 'P0560';
    END IF;
    s := s + (l->>'contribution')::numeric;
    IF NOT coalesce((l->>'valide')::boolean, false) AND NOT coalesce((l->>'obligatoireSansPoids')::boolean, false) THEN nonval := true; END IF;
  END LOOP;
  attendu := CASE WHEN nonval THEN least(round(s, 1), 99.9) ELSE round(s, 1) END;
  t := (NEW.calcul->'resultat'->>'taux')::numeric;
  IF t IS NULL OR t <> attendu THEN
    RAISE EXCEPTION 'Double contrôle : taux enregistré % différent du recalcul %', t, attendu USING ERRCODE = 'P0560';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_releve_calcul_double_controle ON public.releve_jalons_calcul_fige;
CREATE TRIGGER trg_releve_calcul_double_controle BEFORE INSERT ON public.releve_jalons_calcul_fige
  FOR EACH ROW EXECUTE FUNCTION public.releve_calcul_double_controle();

CREATE OR REPLACE FUNCTION public.corriger_releve_gel_eb_v3(
  _apprenant_id uuid, _module_eb integer, _remises jsonb, _minutes_total numeric, _progression numeric,
  _motif text, _approuve_par text, _provisoire boolean, _limites jsonb DEFAULT '[]'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.releve_jalons_fin_acces; c public.releve_jalons_calcul_fige; ligne jsonb; r jsonb; q jsonb;
  gele timestamptz; remis numeric := 0; recalc numeric; lignes jsonb; avant numeric; apres numeric; nid uuid; calc jsonb; vus text[] := '{}'; cle text;
BEGIN
  IF _module_eb NOT IN (35, 36, 37, 38) THEN RAISE EXCEPTION 'Module examens blancs attendu' USING ERRCODE = 'P0561'; END IF;
  IF _motif IS NULL OR length(trim(_motif)) <= 20 OR _approuve_par IS NULL OR length(trim(_approuve_par)) = 0 THEN
    RAISE EXCEPTION 'Motif et approbation nominative obligatoires' USING ERRCODE = 'P0561'; END IF;
  IF jsonb_typeof(_remises) <> 'array' OR jsonb_array_length(_remises) = 0 OR _minutes_total IS NULL OR _minutes_total <= 0 THEN
    RAISE EXCEPTION 'Preuves de remise et durée totale obligatoires' USING ERRCODE = 'P0561'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('releve_gel_' || _apprenant_id::text));
  IF COALESCE((SELECT e.mis_fin_formation FROM public.edof_fin_formation e WHERE e.apprenant_id = _apprenant_id ORDER BY e.created_at DESC, e.id DESC LIMIT 1), false) THEN
    RAISE EXCEPTION 'Dossier déclaré EDOF : correction refusée' USING ERRCODE = 'P0550'; END IF;
  IF EXISTS (SELECT 1 FROM public.comptes_test_techniques t WHERE t.apprenant_id = _apprenant_id) THEN
    RAISE EXCEPTION 'Compte de test : correction refusée' USING ERRCODE = 'P0561'; END IF;
  SELECT * INTO g FROM public.releve_jalons_fin_acces WHERE apprenant_id = _apprenant_id ORDER BY version DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Aucun relevé gelé'; END IF;
  SELECT * INTO c FROM public.releve_jalons_calcul_fige WHERE gel_id = g.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Calcul figé absent'; END IF;
  SELECT l INTO ligne FROM jsonb_array_elements(c.calcul->'resultat'->'lignes') l WHERE (l->>'moduleId')::int = _module_eb;
  IF ligne IS NULL THEN RAISE EXCEPTION 'Jalon % absent du relevé', _module_eb USING ERRCODE = 'P0561'; END IF;
  IF (ligne->>'valide')::boolean THEN RAISE EXCEPTION 'Jalon déjà validé : aucune correction' USING ERRCODE = 'P0561'; END IF;
  gele := (g.sources->>'gele_le')::timestamptz;
  IF gele IS NULL THEN RAISE EXCEPTION 'Date de gel absente' USING ERRCODE = 'P0561'; END IF;
  -- Contrôle serveur indépendant : chaque remise doit exister dans les copies archivées avant le gel.
  FOR r IN SELECT x FROM jsonb_array_elements(_remises) x LOOP
    IF (r->>'duree') IS NULL OR (r->>'duree')::numeric <= 0 THEN RAISE EXCEPTION 'Durée de matière absente' USING ERRCODE = 'P0561'; END IF;
    cle := lower(r->>'examen') || '::' || lower(split_part(r->>'matiere', '__', 1));
    IF cle = ANY (vus) THEN RAISE EXCEPTION 'Matière comptée deux fois : %', cle USING ERRCODE = 'P0561'; END IF;
    vus := vus || cle;
    SELECT x INTO q FROM jsonb_array_elements(g.sources->'quiz') x
      WHERE x->>'id' = r->>'remise_id' AND x->>'quiz_type' = 'examen_blanc' AND (x->>'completed_at') IS NOT NULL
        AND (x->>'completed_at')::timestamptz <= gele
        AND lower(x->>'quiz_id') = lower(r->>'examen') AND lower(trim(split_part(x->>'matiere_id', '__', 1))) = lower(trim(split_part(r->>'matiere', '__', 1)));
    IF q IS NULL THEN RAISE EXCEPTION 'Remise % non prouvée dans les archives du gel', r->>'remise_id' USING ERRCODE = 'P0561'; END IF;
    remis := remis + (r->>'duree')::numeric;
  END LOOP;
  IF remis > _minutes_total THEN RAISE EXCEPTION 'Minutes remises supérieures au total' USING ERRCODE = 'P0561'; END IF;
  recalc := least(99.9, remis / _minutes_total * 100);
  IF abs(recalc - _progression) > 0.000001 THEN
    RAISE EXCEPTION 'Divergence : avancement proposé % ≠ recalcul serveur %', _progression, recalc USING ERRCODE = 'P0561'; END IF;
  IF recalc <= (ligne->>'progression')::numeric THEN
    RAISE EXCEPTION 'Correction à la baisse ou nulle refusée (accord nominatif requis)' USING ERRCODE = 'P0561'; END IF;
  avant := (c.calcul->'resultat'->>'taux')::numeric;
  SELECT jsonb_agg(CASE WHEN (l->>'moduleId')::int = _module_eb
           THEN l || jsonb_build_object('progression', recalc, 'contribution', (l->>'poids')::numeric * recalc / 100,
                 'progressionProuvee', true, 'provisoire', _provisoire, 'matieresRemises', _remises)
           ELSE l END ORDER BY o) INTO lignes
    FROM jsonb_array_elements(c.calcul->'resultat'->'lignes') WITH ORDINALITY t(l, o);
  SELECT least(round(coalesce(sum((l->>'contribution')::numeric), 0), 1), 99.9) INTO apres FROM jsonb_array_elements(lignes) l;
  INSERT INTO public.releve_jalons_fin_acces (apprenant_id, version, fin_acces, nature, historique_prouve, contenu, sources, remplace_id, methode_version, modules_modifies_apres_fin)
  VALUES (g.apprenant_id, g.version + 1, g.fin_acces, 'correction_bug_demontre', g.historique_prouve, g.contenu,
          g.sources || jsonb_build_object('correction', jsonb_build_object('type', 'examens-blancs-matieres-remises-v3', 'module', _module_eb,
            'remises', _remises, 'minutes_total', _minutes_total, 'progression', recalc, 'provisoire', _provisoire, 'limites', _limites, 'motif', _motif)),
          g.id, g.methode_version, g.modules_modifies_apres_fin)
  RETURNING id INTO nid;
  calc := jsonb_set(jsonb_set(c.calcul, '{resultat,lignes}', lignes), '{resultat,taux}', to_jsonb(apres))
          || jsonb_build_object('gelId', nid, 'correction', jsonb_build_object('gel_original', g.id, 'type', 'examens-blancs-matieres-remises-v3',
             'module', _module_eb, 'progression', recalc, 'taux_avant', avant, 'taux_apres', apres, 'provisoire', _provisoire));
  INSERT INTO public.releve_jalons_calcul_fige (gel_id, calcul, methode, code_ref, base_gel_id)
  VALUES (nid, calc, c.methode, 'correction EB v3 (poids figés, matières remises archivées au gel, durées prévisionnelles figées, double contrôle serveur)', g.id);
  INSERT INTO public.releve_jalons_corrections (apprenant_id, gel_original_id, gel_nouveau_id, modules_invalides, motif, preuves, taux_avant, taux_apres, approuve_par)
  VALUES (_apprenant_id, g.id, nid, ARRAY[_module_eb], _motif,
          jsonb_build_object('type', 'examens-blancs-matieres-remises-v3', 'remises', _remises, 'minutes_remises', remis, 'minutes_total', _minutes_total,
                             'progression', recalc, 'provisoire', _provisoire, 'limites', _limites), avant, apres, _approuve_par);
  RETURN jsonb_build_object('gel_original', g.id, 'gel_nouveau', nid, 'version', g.version + 1, 'taux_avant', avant, 'taux_apres', apres, 'progression', recalc);
END $$;
REVOKE EXECUTE ON FUNCTION public.corriger_releve_gel_eb_v3(uuid, integer, jsonb, numeric, numeric, text, text, boolean, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.corriger_releve_gel_eb_v3(uuid, integer, jsonb, numeric, numeric, text, text, boolean, jsonb) TO service_role;