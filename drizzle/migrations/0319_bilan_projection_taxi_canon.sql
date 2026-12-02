ALTER TABLE public.bilan_projection_sources ADD COLUMN IF NOT EXISTS historique_canon text
  CHECK (historique_canon IS NULL OR historique_canon IN ('nationale', 'locale'));

CREATE OR REPLACE FUNCTION public.bilan_projection_selection_canon(_type text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_src text; v_sections int[]; v_cible int; v_attendus int[]; v jsonb; i int; v_tot int;
BEGIN
  IF _type = 'nationale' THEN v_src := 'reglementation-nationale'; v_sections := '{70,71}'; v_attendus := '{64,34}'; v_cible := 203;
  ELSIF _type = 'locale' THEN v_src := 'reglementation-locale'; v_sections := '{73,76,74,75}'; v_attendus := '{29,29,22,25}'; v_cible := 204;
  ELSE RAISE EXCEPTION 'Sélection canonique inconnue' USING ERRCODE = 'P0572'; END IF;
  FOR i IN 1 .. cardinality(v_sections) LOOP
    IF (SELECT count(*) FROM quiz_questions q WHERE q.quiz_id = v_src AND q.section_id = v_sections[i] AND q.active) <> v_attendus[i] THEN
      RAISE EXCEPTION 'Bilan TAXI % : décompte canonique différent de la sélection affichée', _type USING ERRCODE = 'P0573';
    END IF;
  END LOOP;
  SELECT sum(x) INTO v_tot FROM unnest(v_attendus) x;
  SELECT jsonb_agg(jsonb_build_object('id', (q.section_id * 1000 + q.legacy_question_id)::int, 'enonce', q.enonce,
                                      'question_id', q.question_id::text, 'sec', q.section_id, 'leg', q.legacy_question_id)
                   ORDER BY array_position(v_sections, q.section_id::int), q.position)
    INTO v FROM quiz_questions q WHERE q.quiz_id = v_src AND q.section_id = ANY (v_sections) AND q.active;
  IF (SELECT count(DISTINCT x->>'question_id') FROM jsonb_array_elements(v) x) <> v_tot
     OR (SELECT count(DISTINCT (x->>'sec') || ':' || (x->>'leg')) FROM jsonb_array_elements(v) x) <> v_tot
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(v) x WHERE NOT EXISTS (
          SELECT 1 FROM quiz_questions b WHERE b.quiz_id = 'bilan-exercices-taxi' AND b.section_id = v_cible
             AND b.legacy_question_id = (x->>'id')::bigint)) THEN
    RAISE EXCEPTION 'Bilan TAXI % : identité historique manquante ou doublon', _type USING ERRCODE = 'P0573';
  END IF;
  RETURN (SELECT jsonb_agg(jsonb_build_object('id', x->'id', 'enonce', x->'enonce') ORDER BY o) FROM jsonb_array_elements(v) WITH ORDINALITY t(x, o));
END $$;

-- L'écran n'applique aucune des deux sélections si l'une est incohérente : même règle ici.
CREATE OR REPLACE FUNCTION public.bilan_projection_historique_canon(_type text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_n jsonb; v_l jsonb;
BEGIN
  v_n := public.bilan_projection_selection_canon('nationale');
  v_l := public.bilan_projection_selection_canon('locale');
  RETURN CASE WHEN _type = 'nationale' THEN v_n ELSE v_l END;
END $$;
REVOKE ALL ON FUNCTION public.bilan_projection_selection_canon(text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.bilan_projection_historique_canon(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bilan_projection_selection_canon(text), public.bilan_projection_historique_canon(text) TO service_role;

CREATE OR REPLACE FUNCTION public.bilan_projection_questions(_module_bilan int, _exercice int)
RETURNS TABLE(ord int, question_id text, version text, corrige jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE cfg public.bilan_projection_sources; v_src jsonb; v_bil jsonb; v_hist jsonb; s int; e jsonb; q jsonb;
        v_del jsonb; v_used int[] := '{}'; v_hist_ids int[]; v_id int; v_h jsonb; n int := 0; v_any boolean; v_ref text;
BEGIN
  SELECT * INTO cfg FROM public.bilan_projection_sources c WHERE c.module_bilan = _module_bilan AND c.exercice_id = _exercice;
  IF NOT FOUND THEN RAISE EXCEPTION 'Projection Bilan non configurée' USING ERRCODE = 'P0572'; END IF;
  SELECT m.module_data INTO v_src FROM public.module_editor_state m WHERE m.module_id = cfg.module_cours;
  SELECT m.module_data INTO v_bil FROM public.module_editor_state m WHERE m.module_id = _module_bilan;
  IF v_src IS NULL OR v_bil IS NULL OR jsonb_typeof(v_src->'exercices') <> 'array' OR jsonb_typeof(v_bil->'exercices') <> 'array' THEN
    RAISE EXCEPTION 'Contenu source ou Bilan illisible' USING ERRCODE = 'P0573';
  END IF;
  IF cfg.historique_canon IS NOT NULL THEN
    -- Bilans TAXI/TA 203/204 et 250/251 : historique = sélection canonique affichée (port de selectBilanTaxiDisplayRows).
    v_hist := public.bilan_projection_historique_canon(cfg.historique_canon);
  ELSE
    SELECT coalesce(x->'questions', '[]'::jsonb) INTO v_hist FROM jsonb_array_elements(v_bil->'exercices') x WHERE x->>'id' = _exercice::text LIMIT 1;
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
END $$;
REVOKE ALL ON FUNCTION public.bilan_projection_questions(int, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bilan_projection_questions(int, int) TO service_role;

INSERT INTO public.bilan_projection_sources(module_bilan, exercice_id, module_cours, sources, motif, historique_canon) VALUES
 (9,203,10,'{70,71}','parité 02/12 : sélection nationale 64+34','nationale'),
 (9,204,10,'{73,76,74,75}','parité 02/12 : sélection locale 105','locale'),
 (27,250,10,'{70,71}','parité 02/12 : sélection nationale partagée TA','nationale'),
 (27,251,10,'{73,76,74,75}','parité 02/12 : sélection locale partagée TA','locale')
ON CONFLICT DO NOTHING;