-- Bilans VA (29 : 104/106 ; 103/105 supprimés à l'écran) et FC (81 : 100/102/104/106 depuis le parent 4 ;
-- 82 : 100/102/203/204 depuis le parent 9, JSON brut sans sélection canonique comme l'écran).
ALTER TABLE public.bilan_projection_sources ADD COLUMN IF NOT EXISTS historique_module int;

CREATE OR REPLACE FUNCTION public.bilan_projection_questions(_module_bilan integer, _exercice integer)
 RETURNS TABLE(ord integer, question_id text, version text, corrige jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE cfg public.bilan_projection_sources; v_src jsonb; v_bil jsonb; v_hist jsonb; s int; e jsonb; q jsonb;
        v_del jsonb; v_used int[] := '{}'; v_hist_ids int[]; v_id int; v_h jsonb; n int := 0; v_any boolean; v_ref text;
BEGIN
  SELECT * INTO cfg FROM public.bilan_projection_sources c WHERE c.module_bilan = _module_bilan AND c.exercice_id = _exercice;
  IF NOT FOUND THEN RAISE EXCEPTION 'Projection Bilan non configurée' USING ERRCODE = 'P0572'; END IF;
  SELECT m.module_data INTO v_src FROM public.module_editor_state m WHERE m.module_id = cfg.module_cours;
  -- FC 81/82 : l'écran reconstruit le Bilan depuis le parent 4/9 (buildFcBilanModuleFromParent).
  SELECT m.module_data INTO v_bil FROM public.module_editor_state m WHERE m.module_id = coalesce(cfg.historique_module, _module_bilan);
  IF v_src IS NULL OR v_bil IS NULL OR jsonb_typeof(v_src->'exercices') <> 'array' OR jsonb_typeof(v_bil->'exercices') <> 'array' THEN
    RAISE EXCEPTION 'Contenu source ou Bilan illisible' USING ERRCODE = 'P0573';
  END IF;
  IF cfg.historique_canon IS NOT NULL THEN
    -- Bilans TAXI/TA 203/204 et 250/251 : historique = sélection canonique affichée (port de selectBilanTaxiDisplayRows).
    v_hist := public.bilan_projection_historique_canon(cfg.historique_canon);
  ELSE
    SELECT coalesce(x->'questions', '[]'::jsonb) INTO v_hist FROM jsonb_array_elements(v_bil->'exercices') x WHERE x->>'id' = _exercice::text LIMIT 1;
    -- Classes à historique explicite (29/81/82) : un exercice absent ou vide sans suppression explicite ferait
    -- retomber l'écran sur le contenu embarqué ; le serveur refuse au lieu de deviner (fail closed).
    IF cfg.historique_module IS NOT NULL AND (v_hist IS NULL OR jsonb_typeof(v_hist) <> 'array' OR (jsonb_array_length(v_hist) = 0 AND NOT EXISTS (
         SELECT 1 FROM jsonb_array_elements(v_bil->'exercices') x WHERE x->>'id' = _exercice::text
            AND jsonb_typeof(x->'deletedQuestionIds') = 'array' AND jsonb_array_length(x->'deletedQuestionIds') > 0))) THEN
      RAISE EXCEPTION 'Historique Bilan % absent', _exercice USING ERRCODE = 'P0573';
    END IF;
  END IF;
  v_hist := coalesce(v_hist, '[]'::jsonb);
  IF jsonb_typeof(v_hist) <> 'array' THEN v_hist := '[]'::jsonb; END IF;
  SELECT coalesce(array_agg((h->>'id')::int), '{}') INTO v_hist_ids FROM jsonb_array_elements(v_hist) h WHERE (h->>'id') ~ '^\d+$';
  FOREACH s IN ARRAY cfg.sources LOOP
    SELECT x INTO e FROM jsonb_array_elements(v_src->'exercices') x WHERE (x->>'id') = s::text LIMIT 1;
    IF e IS NULL OR jsonb_typeof(e->'questions') <> 'array' THEN
      RAISE EXCEPTION 'Section source % absente', s USING ERRCODE = 'P0573';
    END IF;
    v_del := CASE WHEN jsonb_typeof(e->'deletedQuestionIds') = 'array' THEN e->'deletedQuestionIds' ELSE '[]'::jsonb END;
    v_any := false;
    FOR q IN SELECT t.q FROM jsonb_array_elements(e->'questions') WITH ORDINALITY t(q, o)
              WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_del) d WHERE (d #>> '{}') = (t.q->>'id')) ORDER BY t.o LOOP
      v_any := true;
      SELECT h INTO v_h FROM jsonb_array_elements(v_hist) WITH ORDINALITY hh(h, o)
       WHERE (h->>'source_exercice_id') = s::text AND (h->>'source_question_id') = (q->>'id') ORDER BY o LIMIT 1;
      IF v_h IS NULL AND public.bilan_normaliser_enonce(q->>'enonce') <> '' THEN
        SELECT h INTO v_h FROM jsonb_array_elements(v_hist) WITH ORDINALITY hh(h, o)
         WHERE public.bilan_normaliser_enonce(h->>'enonce') = public.bilan_normaliser_enonce(q->>'enonce')
           AND NOT ((h->>'id')::int = ANY (v_used)) ORDER BY o LIMIT 1;
      END IF;
      -- 3) ancienne entrée sans clé source : énoncé de référence (contenu embarqué versionné)
      IF v_h IS NULL THEN
        SELECT r.enonce_normalise INTO v_ref FROM public.bilan_projection_reference r
         WHERE r.module_cours = cfg.module_cours AND r.exercice_id = s AND r.question_id::text = (q->>'id');
        IF v_ref IS NOT NULL THEN
          SELECT h INTO v_h FROM jsonb_array_elements(v_hist) WITH ORDINALITY hh(h, o)
           WHERE public.bilan_normaliser_enonce(h->>'enonce') = v_ref
             AND NOT ((h->>'id')::int = ANY (v_used)) ORDER BY o LIMIT 1;
        END IF;
        v_ref := NULL;
      END IF;
      IF v_h IS NOT NULL THEN
        v_id := (v_h->>'id')::int;
      ELSE
        v_id := 900000 + s * 1000 + (q->>'id')::int;
        IF v_id = ANY (v_hist_ids) OR v_id = ANY (v_used) THEN
          RAISE EXCEPTION 'Collision d''identité Bilan pour la source %:%', s, q->>'id' USING ERRCODE = 'P0573';
        END IF;
      END IF;
      v_used := v_used || v_id;
      n := n + 1;
      ord := n; question_id := v_id::text;
      version := md5(jsonb_build_array(s, q->'id', q->'enonce', q->'choix')::text);
      corrige := (SELECT coalesce(jsonb_agg(c->>'lettre' ORDER BY c->>'lettre'), '[]'::jsonb)
                    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q->'choix') = 'array' THEN q->'choix' ELSE '[]'::jsonb END) c
                   WHERE c->>'correct' = 'true');
      RETURN NEXT;
      v_h := NULL;
    END LOOP;
    IF NOT v_any AND jsonb_array_length(v_del) = 0 THEN
      RAISE EXCEPTION 'Section source % vide sans suppression explicite', s USING ERRCODE = 'P0573';
    END IF;
    e := NULL;
  END LOOP;
END $function$;

INSERT INTO public.bilan_projection_sources(module_bilan, exercice_id, module_cours, sources, motif, historique_module) VALUES
 (29,104,2,'{7}','parité 02/12 : Bilan VA, historique module 29',29),
 (29,106,2,'{72}','parité 02/12 : Bilan VA, historique module 29',29),
 (81,100,2,'{1,2}','parité 02/12 : FC VTC depuis parent 4',4),
 (81,102,2,'{80,81,82}','parité 02/12 : FC VTC depuis parent 4',4),
 (81,104,2,'{7}','parité 02/12 : FC VTC depuis parent 4',4),
 (81,106,2,'{72}','parité 02/12 : FC VTC depuis parent 4',4),
 (82,100,10,'{1,2}','parité 02/12 : FC TAXI depuis parent 9',9),
 (82,102,10,'{80,81,82}','parité 02/12 : FC TAXI depuis parent 9',9),
 (82,203,10,'{70,71}','parité 02/12 : FC TAXI depuis parent 9 (JSON brut)',9),
 (82,204,10,'{73,76,74,75}','parité 02/12 : FC TAXI depuis parent 9 (JSON brut)',9)
ON CONFLICT DO NOTHING;

-- Fin de module FC 81/82 : pas d'état éditeur propre ; les intitulés/exercices actifs viennent du parent 4/9
-- (même source que l'écran). Ne signale que des remises soumises non couvertes, comme avant.
CREATE OR REPLACE FUNCTION public.quiz_instantane_remises_non_prouvees(_apprenant_id uuid, _module_id integer)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT string_agg(format('« %s »', COALESCE(NULLIF(btrim(t.e->>'titre'), ''), 'quiz n° ' || (t.e->>'id'))), ', ' ORDER BY t.o)
    FROM public.quiz_instantane_exercices qe
    JOIN public.module_editor_state m ON m.module_id = COALESCE(
           (SELECT c.historique_module FROM public.bilan_projection_sources c
             WHERE c.module_bilan = _module_id AND c.historique_module IS NOT NULL ORDER BY c.exercice_id LIMIT 1), qe.module_id)
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(m.module_data->'exercices') = 'array' THEN m.module_data->'exercices' ELSE '[]'::jsonb END) WITH ORDINALITY AS t(e, o)
    JOIN public.reponses_apprenants r ON r.apprenant_id = _apprenant_id
         AND r.exercice_id = 'module_' || qe.module_id || '_exo_' || qe.exercice_id
         AND r.status = 'submitted' AND r.submitted_at IS NOT NULL
    LEFT JOIN LATERAL (SELECT qi.question_ids FROM public.quiz_instantanes_ouverture qi
                        WHERE qi.apprenant_id = _apprenant_id AND qi.exercice_id = r.exercice_id
                          AND qi.created_at <= r.submitted_at
                        ORDER BY qi.generation DESC LIMIT 1) s ON true
   WHERE qe.module_id = _module_id AND qe.actif
     AND (t.e->>'id') = qe.exercice_id::text
     AND COALESCE(t.e->>'actif', 'true') <> 'false'
     AND CASE WHEN s.question_ids IS NULL THEN r.created_at >= qe.active_le
              ELSE EXISTS (SELECT 1 FROM unnest(s.question_ids) k
                            WHERE NOT public.reponse_enregistree(COALESCE(r.reponses, '{}'::jsonb) -> (qe.exercice_id || '-' || k))) END
$function$;

CREATE OR REPLACE FUNCTION public.ouvrir_quiz_instantane(_apprenant_id uuid, _exercice_id text)
 RETURNS TABLE(question_ids text[], empreinte text, revision timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_m int; v_ex int; v_data jsonb; v_rev timestamptz; v_fp text; v_exo jsonb;
        v_ids text[]; v_vers text[]; v_corr jsonb; v_row public.quiz_instantanes_ouverture; v_bq text; v_bs text; v_proj boolean;
BEGIN
  IF NOT public.est_proprietaire_apprenant(_apprenant_id) THEN
    RAISE EXCEPTION 'Accès au dossier non autorisé' USING ERRCODE = '42501';
  END IF;
  IF _exercice_id IS NULL OR _exercice_id !~ '^module_\d+_exo_\d+$' THEN
    RAISE EXCEPTION 'Tentative d''origine uniquement (module_X_exo_Y)' USING ERRCODE = 'P0570';
  END IF;
  v_m := (regexp_match(_exercice_id, '^module_(\d+)_exo_(\d+)$'))[1]::int;
  v_ex := (regexp_match(_exercice_id, '^module_(\d+)_exo_(\d+)$'))[2]::int;
  SELECT * INTO v_row FROM public.quiz_instantanes_ouverture qi
   WHERE qi.apprenant_id = _apprenant_id AND qi.exercice_id = _exercice_id
   ORDER BY qi.generation DESC LIMIT 1;
  IF FOUND AND EXISTS (SELECT 1 FROM public.reponses_apprenants r WHERE r.apprenant_id = _apprenant_id
                        AND r.exercice_id = _exercice_id AND r.status = 'submitted') THEN
    RETURN QUERY SELECT v_row.question_ids, v_row.empreinte, v_row.revision; RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.quiz_instantane_exercices qe WHERE qe.module_id = v_m AND qe.exercice_id = v_ex AND qe.actif) THEN
    RAISE EXCEPTION 'Instantané serveur non disponible pour ce quiz' USING ERRCODE = 'P0572';
  END IF;
  IF v_row.id IS NULL AND EXISTS (SELECT 1 FROM public.reponses_apprenants r WHERE r.apprenant_id = _apprenant_id
              AND r.exercice_id = _exercice_id AND (r.status = 'submitted' OR r.created_at < (
                SELECT qe.active_le FROM public.quiz_instantane_exercices qe WHERE qe.module_id = v_m AND qe.exercice_id = v_ex))) THEN
    RAISE EXCEPTION 'Tentative antérieure à l''instantané : règle précédente conservée' USING ERRCODE = 'P0571';
  END IF;
  SELECT m.module_data, m.updated_at, m.source_fingerprint INTO v_data, v_rev, v_fp
    FROM public.module_editor_state m WHERE m.module_id = COALESCE(
      (SELECT c.historique_module FROM public.bilan_projection_sources c
        WHERE c.module_bilan = v_m AND c.exercice_id = v_ex AND c.historique_module IS NOT NULL), v_m);
  -- FC 81/82 : pas d'état éditeur propre, l'écran affiche le Bilan parent 4/9 (buildFcBilanModuleFromParent).
  IF v_data IS NULL THEN
    RAISE EXCEPTION 'Contenu du module illisible : réessayez' USING ERRCODE = 'P0573';
  END IF;
  SELECT e INTO v_exo FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_data->'exercices') = 'array' THEN v_data->'exercices' ELSE '[]'::jsonb END) e
   WHERE e->>'id' = v_ex::text AND coalesce(e->>'actif', 'true') <> 'false' LIMIT 1;
  SELECT b.quiz_id, b.section_id INTO v_bq, v_bs FROM public.quiz_question_bindings b
   WHERE b.module_id = v_m AND b.exercise_id = v_ex LIMIT 1;
  v_proj := EXISTS (SELECT 1 FROM public.bilan_projection_sources c WHERE c.module_bilan = v_m AND c.exercice_id = v_ex);
  IF v_exo IS NULL OR (NOT v_proj AND v_bq IS NULL AND jsonb_typeof(v_exo->'questions') <> 'array') THEN
    RAISE EXCEPTION 'Quiz absent ou désactivé côté serveur' USING ERRCODE = 'P0573';
  END IF;
  IF v_proj THEN
    -- Bilan d'exercices : liste construite par le serveur depuis les cours (port de projeterBilanDepuisCours).
    SELECT array_agg(p.question_id ORDER BY p.ord), array_agg(p.version ORDER BY p.ord),
           coalesce(jsonb_object_agg(p.question_id, p.corrige), '{}'::jsonb)
      INTO v_ids, v_vers, v_corr
      FROM public.bilan_projection_questions(v_m, v_ex) p;
  ELSIF v_bq IS NOT NULL THEN
    SELECT array_agg(qq.legacy_question_id::text ORDER BY qq.position, qq.legacy_question_id),
           array_agg(md5(jsonb_build_array(qq.question_id, qq.enonce, qq.choix, qq.updated_at)::text) ORDER BY qq.position, qq.legacy_question_id),
           coalesce(jsonb_object_agg(qq.legacy_question_id::text, (SELECT coalesce(jsonb_agg(c->>'lettre' ORDER BY c->>'lettre'), '[]'::jsonb)
             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(qq.choix) = 'array' THEN qq.choix ELSE '[]'::jsonb END) c
            WHERE c->>'correct' = 'true')), '{}'::jsonb)
      INTO v_ids, v_vers, v_corr
      FROM public.quiz_questions qq
     WHERE qq.quiz_id = v_bq AND qq.section_id::text = v_bs::text AND qq.active;
  ELSE
    SELECT array_agg(q->>'id' ORDER BY o), array_agg(md5(q::text) ORDER BY o) INTO v_ids, v_vers
      FROM jsonb_array_elements(v_exo->'questions') WITH ORDINALITY AS t(q, o)
     WHERE coalesce(q->>'actif', 'true') <> 'false'
       AND NOT COALESCE(jsonb_typeof(v_exo->'deletedQuestionIds') = 'array' AND v_exo->'deletedQuestionIds' @> jsonb_build_array(q->'id'), false);
    SELECT coalesce(jsonb_object_agg(q->>'id', (SELECT coalesce(jsonb_agg(c->>'lettre' ORDER BY c->>'lettre'), '[]'::jsonb)
             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q->'choix') = 'array' THEN q->'choix' ELSE '[]'::jsonb END) c
            WHERE c->>'correct' = 'true')), '{}'::jsonb) INTO v_corr
      FROM jsonb_array_elements(v_exo->'questions') q WHERE (q->>'id') = ANY (v_ids);
  END IF;
  IF v_ids IS NULL OR EXISTS (SELECT 1 FROM unnest(v_ids) k WHERE k IS NULL OR btrim(k) = '')
     OR (SELECT count(DISTINCT k) FROM unnest(v_ids) k) <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'Liste serveur de questions invalide (vide ou en double)' USING ERRCODE = 'P0573';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_each(v_corr) x WHERE jsonb_array_length(x.value) = 0) THEN
    RAISE EXCEPTION 'Question sans corrigé côté serveur : instantané refusé' USING ERRCODE = 'P0573';
  END IF;
  IF v_row.id IS NOT NULL AND v_row.question_ids = v_ids AND v_row.question_versions = v_vers THEN
    RETURN QUERY SELECT v_row.question_ids, v_row.empreinte, v_row.revision; RETURN;
  END IF;
  INSERT INTO public.quiz_instantanes_ouverture(apprenant_id, exercice_id, module_id, revision, source_fingerprint, question_ids, question_versions, empreinte, corriges, auteur_uid, generation)
  VALUES (_apprenant_id, _exercice_id, v_m, v_rev, v_fp, v_ids, v_vers, md5(array_to_string(v_ids, chr(31)) || chr(30) || array_to_string(v_vers, chr(31))), v_corr, auth.uid(), coalesce(v_row.generation, 0) + 1)
  ON CONFLICT (apprenant_id, exercice_id, generation) DO NOTHING;
  SELECT * INTO v_row FROM public.quiz_instantanes_ouverture qi WHERE qi.apprenant_id = _apprenant_id AND qi.exercice_id = _exercice_id
   ORDER BY qi.generation DESC LIMIT 1;
  RETURN QUERY SELECT v_row.question_ids, v_row.empreinte, v_row.revision;
END $function$;
