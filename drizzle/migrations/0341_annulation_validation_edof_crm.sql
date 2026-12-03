ALTER TABLE public.edof_fin_formation ADD COLUMN ancien_etat boolean;
ALTER TABLE public.edof_fin_formation ADD COLUMN nature_action text;
ALTER TABLE public.edof_fin_formation ADD COLUMN confirmation_portail text;

ALTER TABLE public.edof_fin_formation ADD CONSTRAINT edof_confirmation_portail_check
  CHECK (confirmation_portail IS NULL OR confirmation_portail IN ('jamais_declaree', 'annulee_sur_edof'));
ALTER TABLE public.edof_fin_formation ADD CONSTRAINT edof_annulation_complete_check
  CHECK (
    nature_action IS NULL
    OR (
      nature_action = 'annulation_validation'
      AND mis_fin_formation IS FALSE
      AND ancien_etat IS TRUE
      AND confirmation_portail IS NOT NULL
      AND length(btrim(COALESCE(commentaire, ''))) > 0
    )
  );

CREATE OR REPLACE FUNCTION public.edof_fin_formation_append_only()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Historique EDOF append-only : modification et suppression refusées' USING ERRCODE = '42501';
END $$;
CREATE TRIGGER trg_edof_fin_formation_append_only
BEFORE UPDATE OR DELETE ON public.edof_fin_formation
FOR EACH ROW EXECUTE FUNCTION public.edof_fin_formation_append_only();

CREATE OR REPLACE FUNCTION public.edof_annulation_directe_refusee()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE etat_actuel boolean;
BEGIN
  SELECT e.mis_fin_formation INTO etat_actuel
  FROM public.edof_fin_formation e
  WHERE e.apprenant_id = NEW.apprenant_id
  ORDER BY e.created_at DESC, e.id DESC
  LIMIT 1;
  IF etat_actuel IS TRUE
     AND NEW.mis_fin_formation IS FALSE
     AND COALESCE(current_setting('app.edof_annulation_rpc', true), '') <> 'on' THEN
    RAISE EXCEPTION 'Annulation EDOF : confirmation du portail et motif obligatoires via la procédure dédiée' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_edof_annulation_directe_refusee
BEFORE INSERT ON public.edof_fin_formation
FOR EACH ROW EXECUTE FUNCTION public.edof_annulation_directe_refusee();

CREATE OR REPLACE FUNCTION public.annuler_validation_edof(
  _apprenant_id uuid,
  _motif text,
  _confirmation_portail text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  avant public.edof_fin_formation;
  nouveau_id uuid;
  cree_le timestamptz;
  auteur uuid := (select auth.uid());
BEGIN
  IF auteur IS NULL OR NOT (select public.has_role(auteur, 'admin')) THEN
    RAISE EXCEPTION 'Accès administrateur requis' USING ERRCODE = '42501';
  END IF;
  IF _motif IS NULL OR length(btrim(_motif)) = 0 THEN
    RAISE EXCEPTION 'Motif obligatoire' USING ERRCODE = '22023';
  END IF;
  IF _confirmation_portail NOT IN ('jamais_declaree', 'annulee_sur_edof') THEN
    RAISE EXCEPTION 'Confirmation explicite du portail EDOF obligatoire' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.apprenants a WHERE a.id = _apprenant_id) THEN
    RAISE EXCEPTION 'Dossier apprenant introuvable' USING ERRCODE = 'P0002';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('edof_annulation_' || _apprenant_id::text));
  SELECT * INTO avant
  FROM public.edof_fin_formation e
  WHERE e.apprenant_id = _apprenant_id
  ORDER BY e.created_at DESC, e.id DESC
  LIMIT 1;
  IF NOT FOUND OR avant.mis_fin_formation IS NOT TRUE THEN
    RAISE EXCEPTION 'Aucune validation EDOF active à annuler' USING ERRCODE = 'P0551';
  END IF;

  PERFORM set_config('app.edof_annulation_rpc', 'on', true);
  INSERT INTO public.edof_fin_formation (
    apprenant_id, mis_fin_formation, commentaire, created_by,
    ancien_etat, nature_action, confirmation_portail
  ) VALUES (
    _apprenant_id, false, btrim(_motif), auteur,
    true, 'annulation_validation', _confirmation_portail
  ) RETURNING id, created_at INTO nouveau_id, cree_le;

  RETURN jsonb_build_object(
    'id', nouveau_id,
    'apprenant_id', _apprenant_id,
    'mis_fin_formation', false,
    'ancien_etat', true,
    'nature_action', 'annulation_validation',
    'confirmation_portail', _confirmation_portail,
    'motif', btrim(_motif),
    'created_by', auteur,
    'created_at', cree_le
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.annuler_validation_edof(uuid, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.annuler_validation_edof(uuid, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.corriger_releve_gel_bug(_apprenant_id uuid, _modules integer[], _motif text, _preuves jsonb, _approuve_par text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.releve_jalons_fin_acces; c public.releve_jalons_calcul_fige; m int; lignes jsonb; avant numeric; apres numeric; nid uuid; calc jsonb;
BEGIN
  IF _modules IS NULL OR cardinality(_modules) = 0 THEN RAISE EXCEPTION 'Aucun module à invalider'; END IF;
  IF _preuves IS NULL OR jsonb_typeof(_preuves) <> 'object' OR _preuves = '{}'::jsonb THEN RAISE EXCEPTION 'Preuves obligatoires'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('releve_gel_' || _apprenant_id::text));
  IF COALESCE((
    SELECT e.mis_fin_formation FROM public.edof_fin_formation e
    WHERE e.apprenant_id = _apprenant_id
    ORDER BY e.created_at DESC, e.id DESC LIMIT 1
  ), false) THEN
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