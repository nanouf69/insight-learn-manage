CREATE OR REPLACE FUNCTION public.submit_quiz_attempt(_apprenant_id uuid, _exercice_id text, _exercice_type text, _reponses jsonb, _score numeric DEFAULT NULL::numeric, _bonnes_reponses integer DEFAULT NULL::integer, _total_questions integer DEFAULT NULL::integer)
 RETURNS reponses_apprenants
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _row public.reponses_apprenants;
  _is_owner boolean;
  _m int; _ex int; _active_le timestamptz; _snap text[]; _cree timestamptz; _corr jsonb; _bon int;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.apprenants a
    WHERE a.id = _apprenant_id AND a.auth_user_id = auth.uid()
  ) INTO _is_owner;

  IF NOT _is_owner AND NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  IF _exercice_id ~ '^module_\d{1,9}_exo_\d{1,9}$' THEN -- identifiants hors int32 : jamais dans l'instantané
    _m := (regexp_match(_exercice_id, '^module_(\d+)_exo_(\d+)$'))[1]::int;
    _ex := (regexp_match(_exercice_id, '^module_(\d+)_exo_(\d+)$'))[2]::int;
    SELECT qe.active_le INTO _active_le FROM public.quiz_instantane_exercices qe
     WHERE qe.module_id = _m AND qe.exercice_id = _ex AND qe.actif;
    IF _active_le IS NOT NULL THEN
      SELECT qi.question_ids, qi.corriges INTO _snap, _corr FROM public.quiz_instantanes_ouverture qi
       WHERE qi.apprenant_id = _apprenant_id AND qi.exercice_id = _exercice_id
       ORDER BY qi.generation DESC LIMIT 1;
      IF _snap IS NULL THEN
        SELECT r.created_at INTO _cree FROM public.reponses_apprenants r
         WHERE r.apprenant_id = _apprenant_id AND r.exercice_id = _exercice_id;
        IF _cree IS NULL OR _cree >= _active_le THEN
          RAISE EXCEPTION 'Instantané serveur absent : rouvrez le quiz puis réessayez' USING ERRCODE = 'P0574';
        END IF;
      ELSE
        IF EXISTS (SELECT 1 FROM unnest(_snap) k
                    WHERE NOT public.reponse_enregistree(COALESCE(_reponses, '{}'::jsonb) -> (_ex || '-' || k))) THEN
          RAISE EXCEPTION 'Réponses incomplètes par rapport à l''instantané serveur' USING ERRCODE = 'P0575';
        END IF;
        SELECT count(*) INTO _bon FROM unnest(_snap) k
         WHERE (SELECT coalesce(jsonb_agg(DISTINCT x ORDER BY x), '[]'::jsonb)
                  FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(_reponses -> (_ex || '-' || k)) = 'array'
                       THEN _reponses -> (_ex || '-' || k) ELSE '[]'::jsonb END) x) = (_corr -> k);
        _bonnes_reponses := _bon;
        _total_questions := cardinality(_snap);
        _score := round(_bon * 100.0 / cardinality(_snap));
      END IF;
    END IF;
  END IF;

  INSERT INTO public.reponses_apprenants AS r (
    apprenant_id, user_id, exercice_id, exercice_type,
    reponses, score, bonnes_reponses, total_questions,
    completed, status, submitted_at, updated_at
  ) VALUES (
    _apprenant_id, COALESCE(auth.uid(), _apprenant_id), _exercice_id, _exercice_type,
    COALESCE(_reponses, '{}'::jsonb), _score, _bonnes_reponses, _total_questions,
    true, 'submitted', now(), now()
  )
  ON CONFLICT (apprenant_id, exercice_id) DO UPDATE SET
    exercice_type = EXCLUDED.exercice_type,
    reponses = CASE WHEN EXCLUDED.reponses = '{}'::jsonb THEN r.reponses ELSE EXCLUDED.reponses END,
    score = COALESCE(EXCLUDED.score, r.score),
    bonnes_reponses = COALESCE(EXCLUDED.bonnes_reponses, r.bonnes_reponses),
    total_questions = COALESCE(EXCLUDED.total_questions, r.total_questions),
    completed = true,
    status = 'submitted',
    submitted_at = COALESCE(r.submitted_at, now()),
    updated_at = now()
  RETURNING * INTO _row;

  RETURN _row;
END;
$function$;

CREATE OR REPLACE FUNCTION public.quiz_instantane_note_remise(_apprenant_id uuid, _exercice_id text, _reponses jsonb, _cree timestamp with time zone, OUT applicable boolean, OUT bonnes integer, OUT total integer, OUT score numeric)
 RETURNS record
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_m int; v_ex int; v_act timestamptz; v_snap text[]; v_corr jsonb;
BEGIN
  applicable := false;
  IF _exercice_id IS NULL OR _exercice_id !~ '^module_\d{1,9}_exo_\d{1,9}$' THEN RETURN; END IF;
  v_m := (regexp_match(_exercice_id, '^module_(\d+)_exo_(\d+)$'))[1]::int;
  v_ex := (regexp_match(_exercice_id, '^module_(\d+)_exo_(\d+)$'))[2]::int;
  SELECT qe.active_le INTO v_act FROM public.quiz_instantane_exercices qe
   WHERE qe.module_id = v_m AND qe.exercice_id = v_ex AND qe.actif;
  IF v_act IS NULL THEN RETURN; END IF;
  SELECT qi.question_ids, qi.corriges INTO v_snap, v_corr FROM public.quiz_instantanes_ouverture qi
   WHERE qi.apprenant_id = _apprenant_id AND qi.exercice_id = _exercice_id
   ORDER BY qi.generation DESC LIMIT 1;
  IF v_snap IS NULL THEN
    IF _cree IS NOT NULL AND _cree < v_act THEN RETURN; END IF;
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
END $function$;