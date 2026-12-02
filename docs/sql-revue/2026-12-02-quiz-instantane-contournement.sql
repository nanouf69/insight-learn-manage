-- 02/12/2026 : fermeture du contournement de l'invariant 0313 pour les 12 quiz du module 2 activés.
-- Avant : un élève pouvait écrire lui-même status='submitted' (INSERT, ou UPDATE d'un brouillon)
-- avec des réponses partielles et une note inventée, puis valider le module (save_module_completion
-- ne regardait que l'existence d'une remise). Après :
--  * tout passage à « submitted » d'un quiz activé (quel que soit le chemin : table directe, RPC,
--    fonction serveur/service) est contrôlé par un déclencheur contre l'instantané figé à l'ouverture,
--    réponse vide/manquante refusée, note recalculée par le serveur ; admin connecté exempté ;
--  * save_module_completion exige que chaque remise de ces quiz couvre l'instantané.
-- Inchangé : tentatives commencées avant l'activation (sans instantané), remises existantes, autres
-- quiz/classes, modules déjà terminés. Aucune ligne élève n'est écrite par cette migration.
-- Contrat : python3 src/test/quiz_instantane_contournement_sql_contract.py (PostgreSQL jetable).

-- Calcul partagé (couverture + note tout-ou-rien) : même formule que submit_quiz_attempt (0313).
CREATE OR REPLACE FUNCTION public.quiz_instantane_note_remise(_apprenant_id uuid, _exercice_id text, _reponses jsonb, _cree timestamptz,
  OUT applicable boolean, OUT bonnes integer, OUT total integer, OUT score numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_m int; v_ex int; v_act timestamptz; v_snap text[]; v_corr jsonb;
BEGIN
  applicable := false;
  IF _exercice_id IS NULL OR _exercice_id !~ '^module_\d+_exo_\d+$' THEN RETURN; END IF;
  v_m := (regexp_match(_exercice_id, '^module_(\d+)_exo_(\d+)$'))[1]::int;
  v_ex := (regexp_match(_exercice_id, '^module_(\d+)_exo_(\d+)$'))[2]::int;
  SELECT qe.active_le INTO v_act FROM public.quiz_instantane_exercices qe
   WHERE qe.module_id = v_m AND qe.exercice_id = v_ex AND qe.actif;
  IF v_act IS NULL THEN RETURN; END IF;
  SELECT qi.question_ids, qi.corriges INTO v_snap, v_corr FROM public.quiz_instantanes_ouverture qi
   WHERE qi.apprenant_id = _apprenant_id AND qi.exercice_id = _exercice_id
   ORDER BY qi.generation DESC LIMIT 1;
  IF v_snap IS NULL THEN
    IF _cree IS NOT NULL AND _cree < v_act THEN RETURN; END IF; -- tentative antérieure : règle précédente
    RAISE EXCEPTION 'Instantané serveur absent : rouvrez le quiz puis réessayez' USING ERRCODE = 'P0574';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_snap) k
              WHERE NOT public.reponse_enregistree(COALESCE(_reponses, '{}'::jsonb) -> (v_ex || '-' || k))) THEN
    RAISE EXCEPTION 'Réponses incomplètes par rapport à l''instantané serveur' USING ERRCODE = 'P0575';
  END IF;
  SELECT count(*)::int INTO bonnes FROM unnest(v_snap) k
   WHERE (SELECT coalesce(jsonb_agg(DISTINCT x ORDER BY x), '[]'::jsonb)
            FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(_reponses -> (v_ex || '-' || k)) = 'array'
                 THEN _reponses -> (v_ex || '-' || k) ELSE '[]'::jsonb END) x) = (v_corr -> k);
  total := cardinality(v_snap);
  score := round(bonnes * 100.0 / total);
  applicable := true;
END $$;
REVOKE ALL ON FUNCTION public.quiz_instantane_note_remise(uuid, text, jsonb, timestamptz) FROM PUBLIC, anon, authenticated;

-- Garde sur la table : aucune remise « submitted » d'un quiz activé sans couverture de l'instantané.
CREATE OR REPLACE FUNCTION public.garde_quiz_instantane_remise()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n record;
BEGIN
  -- Déclencheur nommé pour passer APRÈS trg_protect_reponses_apprenants_terminal (qui transforme
  -- completed=true en « submitted ») : il voit l'état final. completed=true est aussi traité par prudence.
  IF NEW.status IS DISTINCT FROM 'submitted' AND NOT COALESCE(NEW.completed, false) THEN RETURN NEW; END IF;
  IF auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'submitted'
     AND NEW.reponses IS NOT DISTINCT FROM OLD.reponses AND NEW.score IS NOT DISTINCT FROM OLD.score
     AND NEW.bonnes_reponses IS NOT DISTINCT FROM OLD.bonnes_reponses
     AND NEW.total_questions IS NOT DISTINCT FROM OLD.total_questions THEN
    RETURN NEW;
  END IF;
  SELECT * INTO n FROM public.quiz_instantane_note_remise(NEW.apprenant_id, NEW.exercice_id, NEW.reponses,
                                                           CASE WHEN TG_OP = 'UPDATE' THEN OLD.created_at
                                                                ELSE (SELECT x.created_at FROM public.reponses_apprenants x
                                                                       WHERE x.apprenant_id = NEW.apprenant_id AND x.exercice_id = NEW.exercice_id) END);
  -- (INSERT … ON CONFLICT : le déclencheur INSERT voit la ligne existante ; la mise à jour qui suit est recontrôlée.)
  IF n.applicable THEN
    NEW.score := n.score; NEW.bonnes_reponses := n.bonnes; NEW.total_questions := n.total;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.garde_quiz_instantane_remise() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_zx_quiz_instantane_remise ON public.reponses_apprenants;
CREATE TRIGGER trg_zx_quiz_instantane_remise BEFORE INSERT OR UPDATE ON public.reponses_apprenants
  FOR EACH ROW EXECUTE FUNCTION public.garde_quiz_instantane_remise();

-- Quiz activés d'un module dont la remise ne couvre pas l'instantané (titres), NULL si tout est prouvé.
CREATE OR REPLACE FUNCTION public.quiz_instantane_remises_non_prouvees(_apprenant_id uuid, _module_id integer)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT string_agg(format('« %s »', COALESCE(NULLIF(btrim(t.e->>'titre'), ''), 'quiz n° ' || (t.e->>'id'))), ', ' ORDER BY t.o)
    FROM public.quiz_instantane_exercices qe
    JOIN public.module_editor_state m ON m.module_id = qe.module_id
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
$$;
REVOKE ALL ON FUNCTION public.quiz_instantane_remises_non_prouvees(uuid, integer) FROM PUBLIC, anon, authenticated;

-- save_module_completion : définition réelle (md5 d475fd0c…, 0308) + contrôle 0314 ci-dessus.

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
  v_quiz_non_prouve text;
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
        -- 0314 : quiz à instantané serveur (nouvelles tentatives seulement) : la remise doit couvrir
        -- toutes les questions de l'instantané figé à l'ouverture ; une ligne « submitted » écrite
        -- directement ou partielle ne prouve rien. Tentatives commencées avant l'activation : inchangées.
        v_quiz_non_prouve := public.quiz_instantane_remises_non_prouvees(_apprenant_id, _module_id);
        IF v_quiz_non_prouve IS NOT NULL THEN
          RAISE EXCEPTION 'MODULE_INCOMPLET: remise non prouvée par l''instantané serveur : %', v_quiz_non_prouve USING ERRCODE = 'P0501';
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
