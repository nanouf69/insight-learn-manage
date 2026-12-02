-- 02/12/2026 (lot 2) : quiz 7, 62 et 72 du module 2 sous instantané serveur.
-- Origine prouvée (lecture seule 02/12) :
--  * quiz 7 et 72 : l'écran affiche la BANQUE COMMUNE (quiz_question_bindings -> quiz_questions actives,
--    ordre position puis identifiant historique), pas la copie JSON de module_editor_state (66 pour le 7,
--    dont 11 ajoutées au JSON seul). L'ouverture lit désormais la banque pour ces quiz : 55 et 34 questions,
--    identiques aux 5+5 remises depuis le 06/11 (couverture, nombre de bonnes réponses, total).
--  * quiz 62 : la « clé étrangère » est une remise contenant 40/41, supprimées (deletedQuestionIds) ;
--    la liste serveur (43) reproduit les 6 remises ; une clé hors liste est conservée, jamais comptée.
-- Aucune question, réponse, tentative ni note n'est modifiée ; remises/brouillons antérieurs à l'activation
-- restent sur la règle précédente (P0571). Contrat : python3 src/test/quiz_instantane_banque_sql_contract.py

CREATE OR REPLACE FUNCTION public.ouvrir_quiz_instantane(_apprenant_id uuid, _exercice_id text)
RETURNS TABLE(question_ids text[], empreinte text, revision timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_m int; v_ex int; v_data jsonb; v_rev timestamptz; v_fp text; v_exo jsonb;
        v_ids text[]; v_vers text[]; v_corr jsonb; v_row public.quiz_instantanes_ouverture; v_bq text; v_bs text;
BEGIN
  IF NOT public.est_proprietaire_apprenant(_apprenant_id) THEN
    RAISE EXCEPTION 'Accès au dossier non autorisé' USING ERRCODE = '42501';
  END IF;
  IF _exercice_id IS NULL OR _exercice_id !~ '^module_\d+_exo_\d+$' THEN
    RAISE EXCEPTION 'Tentative d''origine uniquement (module_X_exo_Y)' USING ERRCODE = 'P0570';
  END IF;
  v_m := (regexp_match(_exercice_id, '^module_(\d+)_exo_(\d+)$'))[1]::int;
  v_ex := (regexp_match(_exercice_id, '^module_(\d+)_exo_(\d+)$'))[2]::int;
  -- Dernière génération : rejouée telle quelle si une remise existe (immuable après remise).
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
    FROM public.module_editor_state m WHERE m.module_id = v_m;
  IF v_data IS NULL THEN
    RAISE EXCEPTION 'Contenu du module illisible : réessayez' USING ERRCODE = 'P0573';
  END IF;
  SELECT e INTO v_exo FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_data->'exercices') = 'array' THEN v_data->'exercices' ELSE '[]'::jsonb END) e
   WHERE e->>'id' = v_ex::text AND coalesce(e->>'actif', 'true') <> 'false' LIMIT 1;
  SELECT b.quiz_id, b.section_id INTO v_bq, v_bs FROM public.quiz_question_bindings b
   WHERE b.module_id = v_m AND b.exercise_id = v_ex LIMIT 1;
  IF v_exo IS NULL OR (v_bq IS NULL AND jsonb_typeof(v_exo->'questions') <> 'array') THEN
    RAISE EXCEPTION 'Quiz absent ou désactivé côté serveur' USING ERRCODE = 'P0573';
  END IF;
  IF v_bq IS NOT NULL THEN
    -- Quiz rattaché à la banque commune (quiz_question_bindings) : l'écran affiche les lignes ACTIVES
    -- de quiz_questions triées par position puis identifiant historique (applyCanonicalQuestionsToModule),
    -- jamais la copie JSON. Le serveur dérive la même liste, avec le même identifiant (legacy_question_id).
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
  IF v_ids IS NULL OR EXISTS (SELECT 1 FROM unnest(v_ids) k WHERE k IS NULL OR btrim(k) = '')
     OR (SELECT count(DISTINCT k) FROM unnest(v_ids) k) <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'Liste serveur de questions invalide (vide ou en double)' USING ERRCODE = 'P0573';
  END IF;
  -- Corrigé figé : lettres des choix marqués corrects, par question (jamais reçu du navigateur).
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
  -- Même contenu serveur que la dernière génération : on la rejoue. Contenu modifié AVANT remise :
  -- nouvelle génération ajoutée (l'ancienne reste conservée, rien n'est réécrit).
  IF v_row.id IS NOT NULL AND v_row.question_ids = v_ids AND v_row.question_versions = v_vers THEN
    RETURN QUERY SELECT v_row.question_ids, v_row.empreinte, v_row.revision; RETURN;
  END IF;
  INSERT INTO public.quiz_instantanes_ouverture(apprenant_id, exercice_id, module_id, revision, source_fingerprint, question_ids, question_versions, empreinte, corriges, auteur_uid, generation)
  VALUES (_apprenant_id, _exercice_id, v_m, v_rev, v_fp, v_ids, v_vers, md5(array_to_string(v_ids, chr(31)) || chr(30) || array_to_string(v_vers, chr(31))), v_corr, auth.uid(), coalesce(v_row.generation, 0) + 1)
  ON CONFLICT (apprenant_id, exercice_id, generation) DO NOTHING;
  SELECT * INTO v_row FROM public.quiz_instantanes_ouverture qi WHERE qi.apprenant_id = _apprenant_id AND qi.exercice_id = _exercice_id
   ORDER BY qi.generation DESC LIMIT 1;
  RETURN QUERY SELECT v_row.question_ids, v_row.empreinte, v_row.revision;
END $$;
REVOKE ALL ON FUNCTION public.ouvrir_quiz_instantane(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ouvrir_quiz_instantane(uuid, text) TO authenticated;

INSERT INTO public.quiz_instantane_exercices(module_id, exercice_id, actif, motif)
SELECT 2, x, true, 'Module 2 lot 2 : liste serveur (banque pour 7/72) identique aux remises depuis le 06/11 (02/12/2026)'
  FROM unnest(ARRAY[7,62,72]) x
ON CONFLICT (module_id, exercice_id) DO NOTHING;
