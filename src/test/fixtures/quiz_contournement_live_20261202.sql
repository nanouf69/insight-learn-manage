-- Capture lecture seule du catalogue réel, 02/12/2026 (save_module_completion md5 d475fd0c…, politiques réelles de reponses_apprenants).
CREATE OR REPLACE FUNCTION public.fusion_details_progression(_ancien jsonb, _nouveau jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE m jsonb;
BEGIN
  IF jsonb_typeof(_nouveau) IS DISTINCT FROM 'array' OR jsonb_typeof(_ancien) IS DISTINCT FROM 'array' THEN RETURN _nouveau; END IF;
  -- Première réponse enregistrée par (exerciceId, questionId) : agrégat en ordre décroissant, la première du tableau l'emporte.
  SELECT jsonb_object_agg(jsonb_build_array(a->>'exerciceId', a->>'questionId')::text, a->'reponseEleve' ORDER BY i DESC)
    INTO m
    FROM jsonb_array_elements(_ancien) WITH ORDINALITY t(a, i)
   WHERE jsonb_typeof(a) = 'object' AND a->>'exerciceId' IS NOT NULL AND a->>'questionId' IS NOT NULL
     AND public.reponse_enregistree(a->'reponseEleve');
  IF m IS NULL THEN
    RETURN COALESCE((SELECT jsonb_agg(n.v ORDER BY n.i) FROM jsonb_array_elements(_nouveau) WITH ORDINALITY n(v, i)), '[]'::jsonb);
  END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(
      CASE WHEN jsonb_typeof(n.v) = 'object' AND n.v->>'exerciceId' IS NOT NULL AND n.v->>'questionId' IS NOT NULL
                AND m ? jsonb_build_array(n.v->>'exerciceId', n.v->>'questionId')::text
                AND NOT public.reponse_enregistree(n.v->'reponseEleve')
           THEN jsonb_set(n.v, '{reponseEleve}', m -> jsonb_build_array(n.v->>'exerciceId', n.v->>'questionId')::text)
           ELSE n.v END ORDER BY n.i)
      FROM jsonb_array_elements(_nouveau) WITH ORDINALITY n(v, i)), '[]'::jsonb);
END
$function$
;
CREATE OR REPLACE FUNCTION public.save_module_completion(_apprenant_id uuid, _module_id integer, _completed boolean DEFAULT false, _progress integer DEFAULT 0, _score_obtenu integer DEFAULT NULL::integer, _score_max integer DEFAULT NULL::integer, _details jsonb DEFAULT NULL::jsonb)
 RETURNS apprenant_module_completion
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  allowed BOOLEAN;
  result public.apprenant_module_completion;
  v_deja_termine boolean;
  v_nb_questions bigint := 0;
  v_preuve boolean;
  v_manquantes integer := 0;
  v_quiz_non_remis text;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.apprenants a WHERE a.id = _apprenant_id AND a.auth_user_id = auth.uid())
    OR public.has_role(auth.uid(), 'admin')
    OR current_setting('role', true) = 'service_role'
  INTO allowed;
  IF NOT allowed THEN RAISE EXCEPTION 'not authorized for this apprenant'; END IF;
  IF _completed THEN
    SELECT EXISTS (SELECT 1 FROM public.apprenant_module_completion
                    WHERE apprenant_id = _apprenant_id AND module_id = _module_id AND status = 'completed')
      INTO v_deja_termine;
    IF NOT v_deja_termine THEN
      IF _module_id=8 AND NOT public.quiz_lyon_reponses_completes(_apprenant_id) THEN
        RAISE EXCEPTION 'QUIZ_LYON_INCOMPLET: 138 réponses exigées' USING ERRCODE='P0501';
      END IF;
      -- 0308 : périmètre exigé = quiz actifs du contenu serveur (jamais la liste envoyée par le navigateur) ;
      -- chaque quiz actif avec des questions doit avoir une tentative d'origine remise par CE compte.
      IF _module_id NOT IN (5, 11) AND _module_id NOT BETWEEN 35 AND 38
         AND NOT EXISTS (SELECT 1 FROM public.module_regles_validation r WHERE r.module_id = _module_id
                          AND r.contient_questions IS TRUE AND r.protection_serveur IS FALSE) THEN
        SELECT string_agg(format('« %s »', COALESCE(NULLIF(btrim(t.e->>'titre'), ''), 'quiz n° ' || (t.e->>'id'))), ', ' ORDER BY t.o)
          INTO v_quiz_non_remis
          FROM public.module_editor_state m,
               jsonb_array_elements(CASE WHEN jsonb_typeof(m.module_data->'exercices') = 'array' THEN m.module_data->'exercices' ELSE '[]'::jsonb END) WITH ORDINALITY AS t(e, o)
         WHERE m.module_id = _module_id
           AND (t.e->>'id') ~ '^\d+$'
           AND COALESCE(t.e->>'actif', 'true') <> 'false'
           AND jsonb_typeof(t.e->'questions') = 'array'
           AND EXISTS (SELECT 1 FROM jsonb_array_elements(t.e->'questions') q
                        WHERE COALESCE(q->>'actif', 'true') <> 'false'
                          AND NOT COALESCE(jsonb_typeof(t.e->'deletedQuestionIds') = 'array'
                                           AND t.e->'deletedQuestionIds' @> jsonb_build_array(q->'id'), false))
           AND NOT EXISTS (SELECT 1 FROM public.reponses_apprenants r
                            WHERE r.apprenant_id = _apprenant_id
                              AND r.exercice_id = 'module_' || _module_id || '_exo_' || (t.e->>'id')
                              AND r.status = 'submitted' AND r.submitted_at IS NOT NULL);
        IF v_quiz_non_remis IS NOT NULL THEN
          RAISE EXCEPTION 'MODULE_INCOMPLET: quiz non remis au serveur : %', v_quiz_non_remis USING ERRCODE = 'P0501';
        END IF;
      END IF;
      SELECT COALESCE(SUM(CASE WHEN jsonb_typeof(e->'questions') = 'array' THEN jsonb_array_length(e->'questions') ELSE 0 END), 0)
        INTO v_nb_questions
        FROM public.module_editor_state m,
             jsonb_array_elements(CASE WHEN jsonb_typeof(m.module_data->'exercices') = 'array' THEN m.module_data->'exercices' ELSE '[]'::jsonb END) e
       WHERE m.module_id = _module_id;
      IF v_nb_questions = 0 AND EXISTS (SELECT 1 FROM public.module_regles_validation r
                                         WHERE r.module_id = _module_id AND r.protection_serveur AND r.contient_questions IS TRUE) THEN
        v_nb_questions := 1;
      END IF;
      IF v_nb_questions > 0 THEN
        v_preuve := EXISTS (
            SELECT 1 FROM public.reponses_apprenants r, jsonb_each(r.reponses) x
             WHERE r.apprenant_id = _apprenant_id
               AND r.exercice_id LIKE 'module\_' || _module_id || '\_%'
               AND x.value::text NOT IN ('null', '""', '[]', '{}'))
          OR EXISTS (
            SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_details) = 'array' THEN _details ELSE '[]'::jsonb END) d
             WHERE d->'reponseEleve' IS NOT NULL
               AND (d->'reponseEleve')::text NOT IN ('null', '""', '[]', '{}'));
        IF NOT v_preuve THEN
          RAISE EXCEPTION 'MODULE_INCOMPLET: aucune réponse enregistrée pour ce module' USING ERRCODE = 'P0501';
        END IF;
      END IF;
      IF jsonb_typeof(_details) = 'array'
         AND _module_id NOT BETWEEN 35 AND 38
         AND NOT EXISTS (SELECT 1 FROM public.module_regles_validation r WHERE r.module_id = _module_id
                          AND r.contient_questions IS TRUE AND r.protection_serveur IS FALSE) THEN
        SELECT count(*) INTO v_manquantes
          FROM jsonb_array_elements(_details) d
         WHERE jsonb_typeof(d) = 'object' AND d->>'exerciceId' IS NOT NULL AND d->>'questionId' IS NOT NULL
           AND NOT (jsonb_typeof(d->'reponseCorrecte') = 'array' AND jsonb_array_length(d->'reponseCorrecte') = 0)
           AND NOT public.reponse_enregistree(d->'reponseEleve')
           AND NOT EXISTS (
             SELECT 1 FROM public.reponses_apprenants r
              WHERE r.apprenant_id = _apprenant_id
                AND r.exercice_id = 'module_' || _module_id || '_exo_' || (d->>'exerciceId')
                AND r.status = 'submitted' AND r.submitted_at IS NOT NULL
                AND jsonb_typeof(r.reponses) = 'object'
                AND NOT EXISTS (
                  SELECT 1 FROM jsonb_array_elements(_details) d2
                   WHERE jsonb_typeof(d2) = 'object' AND d2->>'exerciceId' = d->>'exerciceId' AND d2->>'questionId' IS NOT NULL
                     AND NOT (jsonb_typeof(d2->'reponseCorrecte') = 'array' AND jsonb_array_length(d2->'reponseCorrecte') = 0)
                     AND NOT public.reponse_enregistree(r.reponses -> ((d2->>'exerciceId') || '-' || (d2->>'questionId')))));
        IF v_manquantes > 0 THEN
          RAISE EXCEPTION 'MODULE_INCOMPLET: % question(s) QCM sans réponse enregistrée', v_manquantes USING ERRCODE = 'P0501';
        END IF;
      END IF;
    END IF;
  END IF;
  INSERT INTO public.apprenant_module_completion AS amc
    (apprenant_id, module_id, status, progress, completed_at, score_obtenu, score_max, details)
  VALUES (_apprenant_id, _module_id,
    CASE WHEN _completed THEN 'completed' ELSE 'in_progress' END,
    CASE WHEN _completed THEN 100 ELSE GREATEST(COALESCE(_progress, 0), 0) END,
    CASE WHEN _completed THEN now() ELSE NULL END,
    _score_obtenu, _score_max, COALESCE(_details, '[]'::jsonb))
  ON CONFLICT (apprenant_id, module_id) DO UPDATE
  SET status = CASE WHEN amc.status = 'completed' OR _completed THEN 'completed' ELSE 'in_progress' END,
      progress = GREATEST(COALESCE(amc.progress, 0), COALESCE(_progress, 0), CASE WHEN _completed THEN 100 ELSE 0 END),
      completed_at = CASE WHEN amc.status = 'completed' THEN amc.completed_at WHEN _completed THEN now() ELSE amc.completed_at END,
      score_obtenu = COALESCE(_score_obtenu, amc.score_obtenu),
      score_max = COALESCE(_score_max, amc.score_max),
      details = CASE WHEN _details IS NULL THEN amc.details
                     WHEN amc.status = 'completed' AND jsonb_array_length(COALESCE(_details, '[]'::jsonb)) = 0 THEN amc.details
                     WHEN amc.status IS DISTINCT FROM 'completed' AND NOT _completed THEN public.fusion_details_progression(amc.details, _details)
                     ELSE _details END
  RETURNING * INTO result;
  RETURN result;
END;
$function$
;
CREATE POLICY "Admins can manage reponses_apprenants" ON public.reponses_apprenants AS PERMISSIVE FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Comptes test exclus des lectures" ON public.reponses_apprenants AS RESTRICTIVE FOR SELECT TO authenticated USING (((NOT est_compte_test(apprenant_id)) OR est_proprietaire_apprenant(apprenant_id)));
CREATE POLICY "Learner can insert own reponses" ON public.reponses_apprenants AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM apprenants
  WHERE ((apprenants.auth_user_id = auth.uid()) AND (apprenants.id = reponses_apprenants.apprenant_id)))));
CREATE POLICY "Learner can read own reponses" ON public.reponses_apprenants AS PERMISSIVE FOR SELECT TO authenticated USING (((EXISTS ( SELECT 1
   FROM apprenants
  WHERE ((apprenants.auth_user_id = auth.uid()) AND (apprenants.id = reponses_apprenants.apprenant_id)))) OR has_role(auth.uid(), 'admin'::app_role)));
CREATE POLICY "Learner can select own reponses" ON public.reponses_apprenants AS PERMISSIVE FOR SELECT TO authenticated USING ((is_current_user_apprenant(apprenant_id) AND (user_id = auth.uid())));
CREATE POLICY "Learner can select reponses without active session" ON public.reponses_apprenants AS PERMISSIVE FOR SELECT TO authenticated USING (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM apprenants a
  WHERE ((a.id = reponses_apprenants.apprenant_id) AND (a.auth_user_id = auth.uid()))))));
CREATE POLICY "Learner can update own in_progress reponses" ON public.reponses_apprenants AS PERMISSIVE FOR UPDATE TO authenticated USING (((EXISTS ( SELECT 1
   FROM apprenants
  WHERE ((apprenants.auth_user_id = auth.uid()) AND (apprenants.id = reponses_apprenants.apprenant_id)))) AND (COALESCE(completed, false) = false))) WITH CHECK ((EXISTS ( SELECT 1
   FROM apprenants
  WHERE ((apprenants.auth_user_id = auth.uid()) AND (apprenants.id = reponses_apprenants.apprenant_id)))));
CREATE POLICY "Service role can select reponses_apprenants" ON public.reponses_apprenants AS PERMISSIVE FOR SELECT TO service_role USING (true);
CREATE OR REPLACE FUNCTION public.protect_reponses_apprenants_terminal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.completed = true AND NEW.status <> 'submitted' THEN
      NEW.status := 'submitted';
    END IF;
    IF NEW.status = 'submitted' THEN
      NEW.completed := true;
      NEW.submitted_at := COALESCE(NEW.submitted_at, now());
    END IF;
    RETURN NEW;
  END IF;

  -- Nouvelle tentative explicitement demandée : archiver puis repartir à zéro
  IF COALESCE(NEW.tentative, OLD.tentative) > OLD.tentative THEN
    IF OLD.status = 'submitted' THEN
      INSERT INTO public.reponses_apprenants_historique (
        apprenant_id, user_id, exercice_id, exercice_type, tentative,
        reponses, score, bonnes_reponses, total_questions, status, submitted_at
      ) VALUES (
        OLD.apprenant_id, OLD.user_id, OLD.exercice_id, OLD.exercice_type, OLD.tentative,
        OLD.reponses, OLD.score, OLD.bonnes_reponses, OLD.total_questions, OLD.status, OLD.submitted_at
      );
    END IF;
    NEW.status := 'in_progress';
    NEW.completed := false;
    NEW.submitted_at := NULL;
    NEW.score := NULL;
    NEW.bonnes_reponses := NULL;
    NEW.total_questions := NULL;
    NEW.reponses := '{}'::jsonb;
    RETURN NEW;
  END IF;

  IF OLD.status = 'submitted' THEN
    NEW.status := 'submitted';
    NEW.completed := true;
    NEW.submitted_at := COALESCE(NEW.submitted_at, OLD.submitted_at, now());
    NEW.score := COALESCE(NEW.score, OLD.score);
    NEW.bonnes_reponses := COALESCE(NEW.bonnes_reponses, OLD.bonnes_reponses);
    NEW.total_questions := COALESCE(NEW.total_questions, OLD.total_questions);
    NEW.tentative := GREATEST(COALESCE(NEW.tentative, 1), OLD.tentative);
    IF NEW.reponses IS NULL OR NEW.reponses = '{}'::jsonb THEN
      NEW.reponses := OLD.reponses;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.completed = true AND NEW.status <> 'submitted' THEN
    NEW.status := 'submitted';
  END IF;
  IF NEW.status = 'submitted' THEN
    NEW.completed := true;
    NEW.submitted_at := COALESCE(NEW.submitted_at, now());
  END IF;
  NEW.tentative := GREATEST(COALESCE(NEW.tentative, 1), OLD.tentative);
  RETURN NEW;
END;
$function$
;
CREATE TRIGGER trg_protect_reponses_apprenants_terminal BEFORE INSERT OR UPDATE ON public.reponses_apprenants FOR EACH ROW EXECUTE FUNCTION protect_reponses_apprenants_terminal();
