-- 0323 : Bilan FC TAXI 82/104 (Développement commercial, défini dans le code et affiché tel quel) +
-- fin de module 81/82 recensée par le serveur + même verdict pour CRM/admin/élève.
-- Aucune question, réponse, note, jalon ni module validé modifié.

CREATE OR REPLACE FUNCTION public.bilan_code_corrige(_choix jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT coalesce(jsonb_agg(c->>'lettre' ORDER BY c->>'lettre'), '[]'::jsonb)
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_choix) = 'array' THEN _choix ELSE '[]'::jsonb END) c
   WHERE c->>'correct' = 'true' $$;

CREATE TABLE IF NOT EXISTS public.bilan_code_reference_questions (
  module_id int NOT NULL, exercice_id int NOT NULL, module_parent int NOT NULL, ord int NOT NULL,
  question_id text NOT NULL, enonce text NOT NULL, choix jsonb NOT NULL,
  version text, corrige jsonb,
  source text NOT NULL DEFAULT 'bilan-exercices-fc-taxi-data.ts (BILAN_EXERCICES_VTC id 104, renuméroté 1..N)',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (module_id, exercice_id, ord), UNIQUE (module_id, exercice_id, question_id)
);
GRANT SELECT ON public.bilan_code_reference_questions TO service_role;
ALTER TABLE public.bilan_code_reference_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY bcrq_admin_lecture ON public.bilan_code_reference_questions FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
GRANT SELECT ON public.bilan_code_reference_questions TO authenticated;
CREATE OR REPLACE FUNCTION public.bilan_code_reference_immuable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Référence du code immuable : nouvelle version seulement' USING ERRCODE = 'P0573'; END $$;
-- version et corrigé dérivés du contenu inséré, jamais fournis par l'appelant.
CREATE OR REPLACE FUNCTION public.bilan_code_reference_derive() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  NEW.version := md5(jsonb_build_array(NEW.question_id, NEW.enonce, NEW.choix)::text);
  NEW.corrige := public.bilan_code_corrige(NEW.choix);
  IF jsonb_array_length(NEW.corrige) = 0 THEN
    RAISE EXCEPTION 'Question % sans corrigé dans la référence du code', NEW.question_id USING ERRCODE = 'P0573';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_bilan_code_reference_derive BEFORE INSERT ON public.bilan_code_reference_questions
  FOR EACH ROW EXECUTE FUNCTION public.bilan_code_reference_derive();
CREATE TRIGGER trg_bilan_code_reference_immuable BEFORE UPDATE OR DELETE ON public.bilan_code_reference_questions
  FOR EACH ROW EXECUTE FUNCTION public.bilan_code_reference_immuable();

-- Les 66 lignes de référence 82/104 sont chargées à part (voir docs/sql-revue/2026-12-03-bilan-fc-104-reference.sql), relues ensuite.


CREATE TABLE IF NOT EXISTS public.module_quiz_requis_serveur (
  module_id int NOT NULL, exercice_id int NOT NULL, ordre int NOT NULL, titre text NOT NULL,
  module_parent int, motif text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (module_id, exercice_id)
);
GRANT SELECT ON public.module_quiz_requis_serveur TO authenticated, service_role;
ALTER TABLE public.module_quiz_requis_serveur ENABLE ROW LEVEL SECURITY;
CREATE POLICY mqrs_lecture ON public.module_quiz_requis_serveur FOR SELECT TO authenticated USING (true);
INSERT INTO public.module_quiz_requis_serveur(module_id, exercice_id, ordre, titre, module_parent, motif) VALUES
 (81,100,1,'📘 Bilan T3P — Partie 1 + Partie 2',4,'écran : BILAN_EXERCICES_FC_VTC fusionné sur le Bilan 4'),
 (81,102,2,'📙 Bilan Sécurité Routière — Partie 1 + 2 + 3',4,'écran : BILAN_EXERCICES_FC_VTC fusionné sur le Bilan 4'),
 (81,104,3,'📓 Bilan Développement Commercial',4,'écran : BILAN_EXERCICES_FC_VTC fusionné sur le Bilan 4'),
 (81,106,4,'📕 Bilan Réglementation Spécifique VTC',4,'écran : BILAN_EXERCICES_FC_VTC fusionné sur le Bilan 4'),
 (82,100,1,'📘 Bilan T3P — Partie 1 + Partie 2',9,'écran : BILAN_EXERCICES_FC_TAXI fusionné sur le Bilan 9'),
 (82,102,2,'📙 Bilan Sécurité Routière — Partie 1 + 2 + 3',9,'écran : BILAN_EXERCICES_FC_TAXI fusionné sur le Bilan 9'),
 (82,203,3,'📕 Bilan Réglementation Nationale',9,'écran : BILAN_EXERCICES_FC_TAXI fusionné sur le Bilan 9'),
 (82,204,4,'📕 Bilan Réglementation Locale',9,'écran : BILAN_EXERCICES_FC_TAXI fusionné sur le Bilan 9'),
 (82,104,5,'📓 Bilan Développement Commercial',9,'écran : BILAN_EXERCICES_FC_TAXI (code, absent du Bilan 9)')
ON CONFLICT DO NOTHING;

-- Matières exigées = celles affichées : une matière désactivée dans le Bilan parent (actif=false) ne s'affiche plus
-- et n'est donc plus exigée ; un état éditeur propre (inexistant aujourd'hui) retire le recensement serveur.
CREATE OR REPLACE FUNCTION public.module_quiz_requis_actifs(_module_id integer)
 RETURNS TABLE(exercice_id integer, ordre integer, titre text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT rq.exercice_id, rq.ordre, coalesce(nullif(btrim(e.e->>'titre'), ''), rq.titre)
    FROM public.module_quiz_requis_serveur rq
    LEFT JOIN public.module_editor_state p ON p.module_id = rq.module_parent
    LEFT JOIN LATERAL (SELECT x AS e FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.module_data->'exercices') = 'array' THEN p.module_data->'exercices' ELSE '[]'::jsonb END) x
                        WHERE x->>'id' = rq.exercice_id::text LIMIT 1) e ON true
   WHERE rq.module_id = _module_id
     AND NOT EXISTS (SELECT 1 FROM public.module_editor_state m WHERE m.module_id = _module_id)
     AND coalesce(e.e->>'actif', 'true') <> 'false'
$$;
REVOKE ALL ON FUNCTION public.module_quiz_requis_actifs(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.module_quiz_requis_actifs(integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.quiz_instantane_remises_non_prouvees(_apprenant_id uuid, _module_id integer)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT string_agg(format('« %s »', COALESCE(NULLIF(btrim(t.e->>'titre'), ''), rq.titre, 'quiz n° ' || qe.exercice_id)), ', ' ORDER BY qe.exercice_id)
    FROM public.quiz_instantane_exercices qe
    LEFT JOIN public.module_editor_state m ON m.module_id = COALESCE(
           (SELECT c.historique_module FROM public.bilan_projection_sources c
             WHERE c.module_bilan = _module_id AND c.historique_module IS NOT NULL ORDER BY c.exercice_id LIMIT 1), qe.module_id)
    LEFT JOIN LATERAL (SELECT x AS e FROM jsonb_array_elements(CASE WHEN jsonb_typeof(m.module_data->'exercices') = 'array' THEN m.module_data->'exercices' ELSE '[]'::jsonb END) x
                        WHERE x->>'id' = qe.exercice_id::text LIMIT 1) t ON true
    LEFT JOIN public.module_quiz_requis_serveur rq ON rq.module_id = qe.module_id AND rq.exercice_id = qe.exercice_id
    JOIN public.reponses_apprenants r ON r.apprenant_id = _apprenant_id
         AND r.exercice_id = 'module_' || qe.module_id || '_exo_' || qe.exercice_id
         AND r.status = 'submitted' AND r.submitted_at IS NOT NULL
    LEFT JOIN LATERAL (SELECT qi.question_ids FROM public.quiz_instantanes_ouverture qi
                        WHERE qi.apprenant_id = _apprenant_id AND qi.exercice_id = r.exercice_id
                          AND qi.created_at <= r.submitted_at
                        ORDER BY qi.generation DESC LIMIT 1) s ON true
   WHERE qe.module_id = _module_id AND qe.actif
     AND (t.e IS NOT NULL OR EXISTS (SELECT 1 FROM public.bilan_code_reference_questions cr
                                      WHERE cr.module_id = qe.module_id AND cr.exercice_id = qe.exercice_id))
     AND COALESCE(t.e->>'actif', 'true') <> 'false'
     AND CASE WHEN s.question_ids IS NULL THEN r.created_at >= qe.active_le
              ELSE EXISTS (SELECT 1 FROM unnest(s.question_ids) k
                            WHERE NOT public.reponse_enregistree(COALESCE(r.reponses, '{}'::jsonb) -> (qe.exercice_id || '-' || k))) END
$function$;

DO $do$
DECLARE d text := pg_get_functiondef('public.save_module_completion(uuid,integer,boolean,integer,integer,integer,jsonb)'::regprocedure);
BEGIN
  IF position($o$ur : %', v_quiz_non_remis USING ERRCODE = 'P0501';
        END IF;
        -- 03$o$ IN d) = 0 THEN RAISE EXCEPTION 'Définition inattendue : public.save_module_completion(uuid,integer,boolean,integer,integer,integer,jsonb)'; END IF;
  EXECUTE replace(d, $o$ur : %', v_quiz_non_remis USING ERRCODE = 'P0501';
        END IF;
        -- 03$o$, $n$ur : %', v_quiz_non_remis USING ERRCODE = 'P0501';
        END IF;
        -- 0323 : Bilans FC 81/82 sans état éditeur propre : le serveur recense lui-même les matières
        -- affichées (module_quiz_requis_actifs), jamais la liste ou le total envoyés par le navigateur.
        SELECT string_agg(format('« %s »', rq.titre), ', ' ORDER BY rq.ordre) INTO v_quiz_non_remis
          FROM public.module_quiz_requis_actifs(_module_id) rq
         WHERE NOT EXISTS (SELECT 1 FROM public.reponses_apprenants r
                            WHERE r.apprenant_id = _apprenant_id
                              AND r.exercice_id = 'module_' || _module_id || '_exo_' || rq.exercice_id
                              AND r.status = 'submitted' AND r.submitted_at IS NOT NULL);
        IF v_quiz_non_remis IS NOT NULL THEN
          RAISE EXCEPTION 'MODULE_INCOMPLET: quiz non remis au serveur : %', v_quiz_non_remis USING ERRCODE = 'P0501';
        END IF;
        -- 03$n$);
END $do$;

DO $do$
DECLARE d text := pg_get_functiondef('public.etat_completion_modules(uuid)'::regprocedure);
BEGIN
  IF position($o$   WHERE NOT public.reponse_enregistree(s.reponses -> (s.ex || '-' || k)))
  ), agg AS (
    SELECT q.module_id, count(*)::int AS req,
           count(*) FILTER (WHERE q.rep OR EXISTS (SELECT 1 FROM couverts k WHERE k.m = q.module_id AND k.ex = q.ex)
                                OR EXISTS (SELECT 1 FROM couverts_instantane k WHERE k.m = q.module_id AND k.ex = q.ex))::int AS prv
      FROM q GROUP BY q$o$ IN d) = 0 THEN RAISE EXCEPTION 'Définition inattendue : public.etat_completion_modules(uuid)'; END IF;
  EXECUTE replace(d, $o$   WHERE NOT public.reponse_enregistree(s.reponses -> (s.ex || '-' || k)))
  ), agg AS (
    SELECT q.module_id, count(*)::int AS req,
           count(*) FILTER (WHERE q.rep OR EXISTS (SELECT 1 FROM couverts k WHERE k.m = q.module_id AND k.ex = q.ex)
                                OR EXISTS (SELECT 1 FROM couverts_instantane k WHERE k.m = q.module_id AND k.ex = q.ex))::int AS prv
      FROM q GROUP BY q$o$, $n$   WHERE NOT public.reponse_enregistree(s.reponses -> (s.ex || '-' || k)))
  ), q_req AS (
    -- 0323 : matières recensées par le serveur (Bilans FC 81/82) pour un module non encore validé :
    -- une remise d'origine par matière, couverte par l'instantané quand il existe ; modules validés jamais rouverts.
    SELECT c.module_id, rq.exercice_id::text AS ex,
           EXISTS (SELECT 1 FROM s WHERE s.m = c.module_id AND s.ex = rq.exercice_id::text
                     AND (EXISTS (SELECT 1 FROM couverts_instantane k WHERE k.m = s.m AND k.ex = s.ex)
                          OR NOT EXISTS (SELECT 1 FROM public.quiz_instantanes_ouverture qx
                                          WHERE qx.apprenant_id = _apprenant_id
                                            AND qx.exercice_id = 'module_' || s.m || '_exo_' || s.ex
                                            AND qx.created_at <= s.submitted_at))) AS ok
      FROM c CROSS JOIN LATERAL public.module_quiz_requis_actifs(c.module_id) rq
     WHERE c.status IS DISTINCT FROM 'completed'
  ), agg AS (
    SELECT x.module_id, sum(x.req)::int AS req, sum(x.prv)::int AS prv FROM (
      SELECT q.module_id, count(*) AS req,
             count(*) FILTER (WHERE q.rep OR EXISTS (SELECT 1 FROM couverts k WHERE k.m = q.module_id AND k.ex = q.ex)
                                  OR EXISTS (SELECT 1 FROM couverts_instantane k WHERE k.m = q.module_id AND k.ex = q.ex)) AS prv
        FROM q GROUP BY q.module_id
      UNION ALL
      SELECT r.module_id, count(*), count(*) FILTER (WHERE r.ok) FROM q_req r GROUP BY r.module_id
    ) x GROUP BY x$n$);
END $do$;

DO $do$
DECLARE d text := pg_get_functiondef('public.ouvrir_quiz_instantane(uuid,text)'::regprocedure);
  a1 text := $o$v_bq text; v_bs text; v_proj boolean;$o$;
  a2 text := $o$  SELECT m.module_data, m.updated_at, m.source_fingerprint INTO v_data, v_rev, v_fp$o$;
  a3 text := $o$  IF v_ids IS NULL OR EXISTS$o$;
BEGIN
  IF (length(d) - length(replace(d, a1, ''))) / length(a1) <> 1 OR (length(d) - length(replace(d, a2, ''))) / length(a2) <> 1
     OR (length(d) - length(replace(d, a3, ''))) / length(a3) <> 1 THEN
    RAISE EXCEPTION 'Définition inattendue : ouvrir_quiz_instantane';
  END IF;
  d := replace(d, a1, a1 || ' v_code int;');
  d := replace(d, a2, $n$  -- 0323 : matière affichée depuis le code (82/104 Développement commercial) : liste = référence versionnée
  -- extraite du code ; refus si un contenu enregistré prendrait la main à l'écran (jamais deviner).
  SELECT min(cr.module_parent) INTO v_code FROM public.bilan_code_reference_questions cr
   WHERE cr.module_id = v_m AND cr.exercice_id = v_ex;
  IF v_code IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.module_editor_state m WHERE m.module_id = v_m)
       OR EXISTS (SELECT 1 FROM public.module_editor_state m,
                    jsonb_array_elements(CASE WHEN jsonb_typeof(m.module_data->'exercices') = 'array' THEN m.module_data->'exercices' ELSE '[]'::jsonb END) e
                   WHERE m.module_id = v_code AND e->>'id' = v_ex::text) THEN
      RAISE EXCEPTION 'Contenu enregistré concurrent de la référence du code : instantané refusé' USING ERRCODE = 'P0573';
    END IF;
    SELECT array_agg(cr.question_id ORDER BY cr.ord), array_agg(cr.version ORDER BY cr.ord),
           coalesce(jsonb_object_agg(cr.question_id, cr.corrige), '{}'::jsonb)
      INTO v_ids, v_vers, v_corr
      FROM public.bilan_code_reference_questions cr WHERE cr.module_id = v_m AND cr.exercice_id = v_ex;
    v_rev := (SELECT max(cr.created_at) FROM public.bilan_code_reference_questions cr WHERE cr.module_id = v_m AND cr.exercice_id = v_ex);
    v_fp := 'code:' || md5(array_to_string(v_vers, ','));
  ELSE
$n$ || a2);
  d := replace(d, a3, $n$  END IF;
$n$ || a3);
  EXECUTE d;
END $do$;
