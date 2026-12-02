CREATE TABLE IF NOT EXISTS public.bilan_projection_sources (
  module_bilan int NOT NULL,
  exercice_id int NOT NULL,
  module_cours int NOT NULL,
  sources int[] NOT NULL,
  motif text NOT NULL,
  cree_le timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (module_bilan, exercice_id)
);
GRANT SELECT ON public.bilan_projection_sources TO authenticated;
GRANT ALL ON public.bilan_projection_sources TO service_role;
ALTER TABLE public.bilan_projection_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les sources de projection Bilan" ON public.bilan_projection_sources
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

INSERT INTO public.bilan_projection_sources(module_bilan, exercice_id, module_cours, sources, motif) VALUES
 (4,100,2,'{1,2}','parité 02/12'),(4,101,2,'{60,61,62}','parité 02/12'),(4,102,2,'{80,81,82}','parité 02/12'),
 (4,103,2,'{50}','parité 02/12'),(4,104,2,'{7}','parité 02/12'),(4,105,2,'{3,4,5,6}','parité 02/12'),(4,106,2,'{72}','parité 02/12'),
 (9,100,10,'{1,2}','parité 02/12'),(9,101,10,'{60,61,62}','parité 02/12'),(9,102,10,'{80,81,82}','parité 02/12'),
 (9,103,10,'{50}','parité 02/12'),(9,105,10,'{3,4,5,6}','parité 02/12')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.bilan_normaliser_enonce(_t text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT lower(btrim(regexp_replace(coalesce(_t, ''), '[\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+', ' ', 'g'), ' '))
$$;

CREATE OR REPLACE FUNCTION public.bilan_projection_questions(_module_bilan int, _exercice int)
RETURNS TABLE(ord int, question_id text, version text, corrige jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE cfg public.bilan_projection_sources; v_src jsonb; v_bil jsonb; v_hist jsonb; s int; e jsonb; q jsonb;
        v_del jsonb; v_used int[] := '{}'; v_hist_ids int[]; v_id int; v_h jsonb; n int := 0; v_any boolean;
BEGIN
  SELECT * INTO cfg FROM public.bilan_projection_sources c WHERE c.module_bilan = _module_bilan AND c.exercice_id = _exercice;
  IF NOT FOUND THEN RAISE EXCEPTION 'Projection Bilan non configurée' USING ERRCODE = 'P0572'; END IF;
  SELECT m.module_data INTO v_src FROM public.module_editor_state m WHERE m.module_id = cfg.module_cours;
  SELECT m.module_data INTO v_bil FROM public.module_editor_state m WHERE m.module_id = _module_bilan;
  IF v_src IS NULL OR v_bil IS NULL OR jsonb_typeof(v_src->'exercices') <> 'array' OR jsonb_typeof(v_bil->'exercices') <> 'array' THEN
    RAISE EXCEPTION 'Contenu source ou Bilan illisible' USING ERRCODE = 'P0573';
  END IF;
  SELECT coalesce(x->'questions', '[]'::jsonb) INTO v_hist FROM jsonb_array_elements(v_bil->'exercices') x WHERE x->>'id' = _exercice::text LIMIT 1;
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
REVOKE ALL ON FUNCTION public.bilan_projection_questions(int, int) FROM public, anon;
REVOKE ALL ON FUNCTION public.bilan_projection_questions(int, int) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.bilan_projection_questions(int, int) TO service_role;