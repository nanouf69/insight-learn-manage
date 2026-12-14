-- Report pratique explicite depuis la lettre CMA : journal, retrait de la source et contrôle admin.
CREATE TABLE public.pratique_deplacements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL,
  apprenant_id uuid NOT NULL REFERENCES public.apprenants(id),
  source_examen text NOT NULL,
  source_periode text NOT NULL,
  cible_examen text NOT NULL,
  auteur uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (operation_id, apprenant_id)
);
GRANT SELECT ON public.pratique_deplacements TO authenticated;
GRANT ALL ON public.pratique_deplacements TO service_role;
ALTER TABLE public.pratique_deplacements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les reports pratiques" ON public.pratique_deplacements
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.pratique_deplacements_append_only()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'REPORT_PRATIQUE_APPEND_ONLY' USING ERRCODE = 'P0585';
END $$;
CREATE TRIGGER trg_pratique_deplacements_append_only
  BEFORE UPDATE OR DELETE ON public.pratique_deplacements
  FOR EACH ROW EXECUTE FUNCTION public.pratique_deplacements_append_only();

CREATE OR REPLACE FUNCTION public.deplacer_candidats_pratique(
  p_operation_id uuid,
  p_apprenant_ids uuid[],
  p_source_examen text,
  p_source_periode text,
  p_cible_examen text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ids uuid[];
  v_id uuid;
  v_app record;
  v_config public.planning_pratique_config%ROWTYPE;
  v_list text[];
  v_existing_count integer;
  v_existing_ids uuid[];
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'REPORT_REFUSE: action réservée à un administrateur.' USING ERRCODE = '42501';
  END IF;
  IF p_operation_id IS NULL OR p_apprenant_ids IS NULL OR cardinality(p_apprenant_ids) = 0
     OR nullif(btrim(p_source_examen), '') IS NULL OR nullif(btrim(p_source_periode), '') IS NULL
     OR nullif(btrim(p_cible_examen), '') IS NULL OR p_cible_examen = p_source_examen THEN
    RAISE EXCEPTION 'REPORT_REFUSE: candidats, session source et session suivante obligatoires.' USING ERRCODE = 'P0586';
  END IF;
  SELECT array_agg(x ORDER BY x) INTO v_ids FROM (SELECT DISTINCT unnest(p_apprenant_ids) AS x) s;
  IF cardinality(v_ids) <> cardinality(p_apprenant_ids) OR cardinality(v_ids) > 100 THEN
    RAISE EXCEPTION 'REPORT_REFUSE: liste dupliquée ou supérieure à 100 candidats.' USING ERRCODE = 'P0586';
  END IF;

  SELECT count(*), array_agg(d.apprenant_id ORDER BY d.apprenant_id)
    INTO v_existing_count, v_existing_ids
    FROM public.pratique_deplacements d WHERE d.operation_id = p_operation_id;
  IF v_existing_count > 0 THEN
    IF v_existing_ids IS DISTINCT FROM v_ids OR EXISTS (
      SELECT 1 FROM public.pratique_deplacements d
      WHERE d.operation_id = p_operation_id
        AND (d.source_examen, d.source_periode, d.cible_examen)
          IS DISTINCT FROM (p_source_examen, p_source_periode, p_cible_examen)
    ) THEN
      RAISE EXCEPTION 'REPORT_REFUSE: cette opération a déjà servi à un autre report.' USING ERRCODE = 'P0586';
    END IF;
    RETURN jsonb_build_object('deplaces', v_existing_count, 'ids', to_jsonb(v_existing_ids), 'rejeu', true);
  END IF;

  -- Verrouille la configuration exacte et conserve tous ses autres champs.
  SELECT * INTO v_config FROM public.planning_pratique_config
    WHERE exam_date = p_source_examen AND date_pratique = p_source_periode FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPORT_REFUSE: planning source introuvable, rechargez la session.' USING ERRCODE = 'P0586';
  END IF;

  -- Validation complète avant toute écriture métier : le groupe est tout ou rien.
  FOREACH v_id IN ARRAY v_ids LOOP
    SELECT id, nom, prenom, deleted_at INTO v_app FROM public.apprenants WHERE id = v_id FOR UPDATE;
    IF NOT FOUND OR v_app.deleted_at IS NOT NULL THEN
      RAISE EXCEPTION 'REPORT_REFUSE: une fiche est introuvable ou inactive.' USING ERRCODE = 'P0586';
    END IF;
    IF EXISTS (SELECT 1 FROM public.reservations_pratique r WHERE r.apprenant_id = v_id) THEN
      RAISE EXCEPTION 'REPORT_REFUSE: % % a une réservation pratique. Elle est conservée : vérifiez son report avant de déplacer le groupe.',
        v_app.prenom, v_app.nom USING ERRCODE = 'P0586';
    END IF;
  END LOOP;

  v_list := coalesce(v_config.extra_candidats, '{}'::text[]);
  FOREACH v_id IN ARRAY v_ids LOOP
    UPDATE public.session_apprenants sa SET presence_pratique = 'deplace'
      FROM public.sessions s
      WHERE s.id = sa.session_id AND sa.apprenant_id = v_id
        AND s.type_session IN ('pratique', 'pratique_vtc', 'pratique_taxi', 'theorique_pratique');
    UPDATE public.apprenants SET resultat_examen_pratique = 'deplace' WHERE id = v_id;

    v_list := array_remove(v_list, v_id::text);
    v_list := array_remove(v_list, 'cma-extra:' || v_id::text);
    IF NOT ('removed:' || v_id::text) = ANY(v_list) THEN v_list := v_list || ('removed:' || v_id::text); END IF;
    IF NOT ('cma-removed:' || v_id::text) = ANY(v_list) THEN v_list := v_list || ('cma-removed:' || v_id::text); END IF;

    INSERT INTO public.pratique_deplacements
      (operation_id, apprenant_id, source_examen, source_periode, cible_examen, auteur)
    VALUES (p_operation_id, v_id, p_source_examen, p_source_periode, p_cible_examen, auth.uid());
  END LOOP;

  UPDATE public.planning_pratique_config
    SET extra_candidats = v_list, updated_at = now()
    WHERE id = v_config.id;
  SELECT extra_candidats INTO v_config.extra_candidats FROM public.planning_pratique_config WHERE id = v_config.id;
  FOREACH v_id IN ARRAY v_ids LOOP
    IF NOT ('removed:' || v_id::text) = ANY(v_config.extra_candidats)
       OR NOT ('cma-removed:' || v_id::text) = ANY(v_config.extra_candidats) THEN
      RAISE EXCEPTION 'REPORT_REFUSE: relecture de la liste source non conforme.' USING ERRCODE = 'P0586';
    END IF;
  END LOOP;

  RETURN jsonb_build_object('deplaces', cardinality(v_ids), 'ids', to_jsonb(v_ids), 'rejeu', false);
END $$;
REVOKE ALL ON FUNCTION public.deplacer_candidats_pratique(uuid, uuid[], text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deplacer_candidats_pratique(uuid, uuid[], text, text, text) TO authenticated, service_role;
COMMENT ON FUNCTION public.deplacer_candidats_pratique(uuid, uuid[], text, text, text) IS
  'Report admin explicite, sans suppression ni e-mail ; refuse toute réservation existante et confirme la liste source.';
