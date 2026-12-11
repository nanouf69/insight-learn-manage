-- 1. Prérequis administratifs : signalement seul, jamais de blocage.
CREATE OR REPLACE FUNCTION public.prerequis_cours_autorise(p_apprenant uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Décision du dirigeant (11/12/2026) : un document ou une signature manquante ne ferme jamais
  -- l'accès au compte, aux cours, aux bilans ni aux examens. L'état des documents reste lu par
  -- prerequis_administratifs_etat pour le seul signalement.
  RETURN true;
END $function$;
COMMENT ON FUNCTION public.prerequis_cours_autorise(uuid) IS 'Toujours vrai depuis le 11/12/2026 : les documents manquants sont signalés, jamais bloquants.';

-- 2. Registre du suivi pédagogique par exercice (ajout seul).
CREATE TABLE public.suivi_pedagogique_evenements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apprenant_id uuid NOT NULL REFERENCES public.apprenants(id),
  exercice_id text NOT NULL,
  module_id integer NOT NULL,
  type text NOT NULL CHECK (type IN ('reprise','message_auto','vu_traite')),
  echec_ref text,
  tentative integer,
  bonnes integer,
  total integer,
  corrigees integer,
  fausses integer,
  source text,
  echec_le timestamptz,
  nb_echecs integer,
  automatique boolean NOT NULL DEFAULT false,
  auteur uuid,
  auteur_nom text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (type = 'reprise' OR echec_ref IS NOT NULL),
  CHECK (type <> 'reprise' OR (corrigees >= 0 AND fausses >= 1 AND corrigees <= fausses AND total > 0 AND bonnes >= 0 AND bonnes <= total))
);
CREATE INDEX suivi_pedagogique_evenements_apprenant_idx ON public.suivi_pedagogique_evenements (apprenant_id, exercice_id);
CREATE INDEX suivi_pedagogique_evenements_date_idx ON public.suivi_pedagogique_evenements (created_at);
CREATE UNIQUE INDEX suivi_pedagogique_evenements_unique_idx ON public.suivi_pedagogique_evenements (apprenant_id, exercice_id, echec_ref, type)
  WHERE type IN ('message_auto','vu_traite');
GRANT SELECT ON public.suivi_pedagogique_evenements TO authenticated;
GRANT ALL ON public.suivi_pedagogique_evenements TO service_role;
ALTER TABLE public.suivi_pedagogique_evenements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "suivi_pedagogique_admin_select" ON public.suivi_pedagogique_evenements FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "suivi_pedagogique_eleve_select" ON public.suivi_pedagogique_evenements FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.apprenants a WHERE a.id = suivi_pedagogique_evenements.apprenant_id AND a.auth_user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.suivi_pedagogique_immuable() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  RAISE EXCEPTION 'Le registre du suivi pédagogique est en ajout seul : aucune modification ni suppression.' USING ERRCODE = 'P0583';
END $$;
CREATE TRIGGER trg_suivi_pedagogique_immuable BEFORE UPDATE OR DELETE ON public.suivi_pedagogique_evenements
  FOR EACH ROW EXECUTE FUNCTION public.suivi_pedagogique_immuable();

-- Réponse normalisée (lettres triées, sans doublon), comme la notation serveur des quiz.
CREATE OR REPLACE FUNCTION public.suivi_pedagogique_norm(v jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT coalesce(jsonb_agg(DISTINCT x ORDER BY x), '[]'::jsonb)
    FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(v) = 'array' THEN v ELSE '[]'::jsonb END) x
$$;

-- Résultats notés d'un exercice : quiz validés (tentative actuelle + archivées) et reprises « Refaire les fausses ».
-- Échec = résultat strictement inférieur à 80 %. p_apprenant NULL = tous (lecture interne).
CREATE OR REPLACE FUNCTION public.suivi_pedagogique_resultats(p_apprenant uuid)
RETURNS TABLE(apprenant_id uuid, exercice_id text, module_id integer, ref text, tentative integer, bonnes integer, total integer,
              corrigees integer, fausses integer, resultat_le timestamptz, echec boolean, rang_echec integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH brut AS (
    SELECT r.apprenant_id, r.exercice_id, r.tentative, r.submitted_at, r.bonnes_reponses AS b, r.total_questions AS t
      FROM public.reponses_apprenants r
     WHERE (p_apprenant IS NULL OR r.apprenant_id = p_apprenant) AND r.status = 'submitted'
       AND r.exercice_id ~ '^module_\d{1,9}_exo_\d{1,18}$'
    UNION
    SELECT h.apprenant_id, h.exercice_id, h.tentative, h.submitted_at, h.bonnes_reponses, h.total_questions
      FROM public.reponses_apprenants_historique h
     WHERE (p_apprenant IS NULL OR h.apprenant_id = p_apprenant) AND h.status = 'submitted'
       AND h.exercice_id ~ '^module_\d{1,9}_exo_\d{1,18}$'
  ), res AS (
    SELECT x.apprenant_id, x.exercice_id, 'tentative:' || x.tentative AS ref, x.tentative, x.b AS bonnes, x.t AS total,
           NULL::integer AS corrigees, NULL::integer AS fausses, x.submitted_at AS resultat_le
      FROM brut x
     WHERE x.submitted_at IS NOT NULL AND x.t > 0 AND x.b >= 0 AND x.b <= x.t
    UNION ALL
    SELECT e.apprenant_id, e.exercice_id, 'reprise:' || e.id, e.tentative, e.bonnes, e.total, e.corrigees, e.fausses, e.created_at
      FROM public.suivi_pedagogique_evenements e
     WHERE e.type = 'reprise' AND (p_apprenant IS NULL OR e.apprenant_id = p_apprenant)
  )
  SELECT r.apprenant_id, r.exercice_id, (regexp_match(r.exercice_id, '^module_(\d+)_'))[1]::integer, r.ref, r.tentative, r.bonnes, r.total,
         r.corrigees, r.fausses, r.resultat_le,
         (r.bonnes * 100 < r.total * 80),
         CASE WHEN r.bonnes * 100 < r.total * 80
              THEN (row_number() OVER (PARTITION BY r.apprenant_id, r.exercice_id, (r.bonnes * 100 < r.total * 80) ORDER BY r.resultat_le, r.ref))::integer END
    FROM res r
$$;

-- Message de suivi automatique : un par échec à partir du 2e sur le même exercice, jamais rétroactif.
CREATE OR REPLACE FUNCTION public.suivi_pedagogique_generer(p_apprenant uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n integer;
BEGIN
  IF p_apprenant IS NULL THEN RETURN 0; END IF;
  INSERT INTO public.suivi_pedagogique_evenements
    (apprenant_id, exercice_id, module_id, type, echec_ref, tentative, bonnes, total, corrigees, fausses, echec_le, nb_echecs, automatique, source)
  SELECT r.apprenant_id, r.exercice_id, r.module_id, 'message_auto', r.ref, r.tentative, r.bonnes, r.total, r.corrigees, r.fausses,
         r.resultat_le, r.rang_echec, true, 'automatique'
    FROM public.suivi_pedagogique_resultats(p_apprenant) r
   WHERE r.echec AND r.rang_echec >= 2 AND r.resultat_le >= timestamptz '2026-12-11 17:00:00+00'
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- Fin d'une reprise « Refaire les fausses » : enregistre le nombre de questions corrigées (ajout seul).
CREATE OR REPLACE FUNCTION public.suivi_pedagogique_reprise_terminee(p_apprenant uuid, p_exercice_id text, p_corrigees integer, p_fausses integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_r record; v_m text; v_ex text; v_snap text[]; v_corr jsonb; v_rev jsonb; v_c integer := p_corrigees; v_f integer := p_fausses;
        v_source text := 'ecran_eleve'; v_sc integer; v_sf integer; v_bonnes integer;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.apprenants a WHERE a.id = p_apprenant AND a.auth_user_id = auth.uid() AND a.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Non autorisé' USING ERRCODE = '42501';
  END IF;
  IF p_exercice_id IS NULL OR p_exercice_id !~ '^module_\d{1,9}_exo_\d{1,18}$' THEN RETURN jsonb_build_object('enregistre', false, 'raison', 'exercice'); END IF;
  SELECT r.tentative, r.bonnes_reponses AS b, r.total_questions AS t, r.reponses INTO v_r
    FROM public.reponses_apprenants r
   WHERE r.apprenant_id = p_apprenant AND r.exercice_id = p_exercice_id AND r.status = 'submitted';
  IF NOT FOUND OR v_r.t IS NULL OR v_r.t <= 0 OR v_r.b IS NULL OR v_r.b < 0 OR v_r.b > v_r.t THEN
    RETURN jsonb_build_object('enregistre', false, 'raison', 'quiz_initial_non_note');
  END IF;
  v_m := (regexp_match(p_exercice_id, '^module_(\d+)_exo_(\d+)$'))[1];
  v_ex := (regexp_match(p_exercice_id, '^module_(\d+)_exo_(\d+)$'))[2];
  -- Preuve serveur quand le corrigé figé à l'ouverture existe : le décompte de l'écran est remplacé.
  SELECT qi.question_ids, qi.corriges INTO v_snap, v_corr FROM public.quiz_instantanes_ouverture qi
   WHERE qi.apprenant_id = p_apprenant AND qi.exercice_id = p_exercice_id ORDER BY qi.generation DESC LIMIT 1;
  IF v_snap IS NOT NULL THEN
    SELECT r.reponses INTO v_rev FROM public.reponses_apprenants r
     WHERE r.apprenant_id = p_apprenant AND r.exercice_id = 'module_' || v_m || '_revision_exo_' || v_ex;
    SELECT count(*) FILTER (WHERE i IS DISTINCT FROM c)::integer, count(*) FILTER (WHERE i IS DISTINCT FROM c AND rv = c)::integer
      INTO v_sf, v_sc
      FROM (SELECT v_corr -> k AS c,
                   public.suivi_pedagogique_norm(v_r.reponses -> (v_ex || '-' || k)) AS i,
                   public.suivi_pedagogique_norm(coalesce(v_rev, '{}'::jsonb) -> (v_ex || '-' || k)) AS rv
              FROM unnest(v_snap) k) q;
    IF v_sf >= 1 AND v_rev IS NOT NULL THEN v_f := v_sf; v_c := v_sc; v_source := 'corrige_fige_serveur'; END IF;
  END IF;
  IF v_c IS NULL OR v_f IS NULL OR v_f < 1 OR v_c < 0 OR v_c > v_f OR v_f > v_r.t THEN
    RETURN jsonb_build_object('enregistre', false, 'raison', 'decompte_invalide');
  END IF;
  v_bonnes := least(v_r.t, v_r.b + v_c);
  IF NOT EXISTS (SELECT 1 FROM public.suivi_pedagogique_evenements e
                  WHERE e.apprenant_id = p_apprenant AND e.exercice_id = p_exercice_id AND e.type = 'reprise'
                    AND e.tentative = v_r.tentative AND e.corrigees = v_c AND e.fausses = v_f) THEN
    INSERT INTO public.suivi_pedagogique_evenements
      (apprenant_id, exercice_id, module_id, type, tentative, bonnes, total, corrigees, fausses, source, auteur)
    VALUES (p_apprenant, p_exercice_id, v_m::integer, 'reprise', v_r.tentative, v_bonnes, v_r.t, v_c, v_f, v_source, auth.uid());
  END IF;
  PERFORM public.suivi_pedagogique_generer(p_apprenant);
  RETURN jsonb_build_object('enregistre', true, 'corrigees', v_c, 'fausses', v_f, 'source', v_source);
END $$;

-- Messages de suivi visibles par l'apprenant : dernier message de chaque exercice, tant qu'aucun résultat réussi ne l'a suivi.
CREATE OR REPLACE FUNCTION public.suivi_pedagogique_mes_messages(p_apprenant uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_proprio boolean; v_out jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non autorisé' USING ERRCODE = '42501'; END IF;
  v_proprio := EXISTS (SELECT 1 FROM public.apprenants a WHERE a.id = p_apprenant AND a.auth_user_id = auth.uid() AND a.deleted_at IS NULL);
  IF NOT v_proprio AND NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Non autorisé' USING ERRCODE = '42501'; END IF;
  IF v_proprio THEN PERFORM public.suivi_pedagogique_generer(p_apprenant); END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'exercice_id', m.exercice_id, 'module_id', m.module_id, 'bonnes', m.bonnes, 'total', m.total,
           'corrigees', m.corrigees, 'fausses', m.fausses, 'echec_le', m.echec_le, 'envoye_le', m.created_at, 'nb_echecs', m.nb_echecs) ORDER BY m.created_at DESC), '[]'::jsonb)
    INTO v_out
    FROM (SELECT DISTINCT ON (e.exercice_id) e.* FROM public.suivi_pedagogique_evenements e
           WHERE e.apprenant_id = p_apprenant AND e.type = 'message_auto' ORDER BY e.exercice_id, e.echec_le DESC, e.created_at DESC) m
   WHERE NOT EXISTS (SELECT 1 FROM public.suivi_pedagogique_resultats(p_apprenant) r
                      WHERE r.exercice_id = m.exercice_id AND NOT r.echec AND r.resultat_le > m.echec_le);
  RETURN v_out;
END $$;

-- Tableau de bord : apprenants en difficulté (2e échec ou plus sur le même exercice) depuis p_depuis.
CREATE OR REPLACE FUNCTION public.suivi_pedagogique_semaine(p_depuis timestamptz)
RETURNS TABLE(apprenant_id uuid, nom text, prenom text, exercice_id text, module_id integer, ref text, tentative integer, bonnes integer, total integer,
              corrigees integer, fausses integer, echec_le timestamptz, nb_echecs integer, message_auto_le timestamptz,
              nb_questions integer, derniere_question text, traite_le timestamptz, traite_par text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Non autorisé' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  SELECT r.apprenant_id, a.nom::text, a.prenom::text, r.exercice_id, r.module_id, r.ref, r.tentative, r.bonnes, r.total, r.corrigees, r.fausses,
         r.resultat_le, r.rang_echec, m.created_at,
         (SELECT count(*)::integer FROM public.apprenant_questions q WHERE q.apprenant_id = r.apprenant_id AND q.created_at >= r.resultat_le),
         (SELECT q.question FROM public.apprenant_questions q WHERE q.apprenant_id = r.apprenant_id AND q.created_at >= r.resultat_le ORDER BY q.created_at DESC LIMIT 1),
         v.created_at, v.auteur_nom
    FROM public.suivi_pedagogique_resultats(NULL) r
    JOIN public.apprenants a ON a.id = r.apprenant_id AND a.deleted_at IS NULL
    LEFT JOIN public.suivi_pedagogique_evenements m ON m.type = 'message_auto' AND m.apprenant_id = r.apprenant_id AND m.exercice_id = r.exercice_id AND m.echec_ref = r.ref
    LEFT JOIN public.suivi_pedagogique_evenements v ON v.type = 'vu_traite' AND v.apprenant_id = r.apprenant_id AND v.exercice_id = r.exercice_id AND v.echec_ref = r.ref
   WHERE r.echec AND r.rang_echec >= 2 AND r.resultat_le >= p_depuis AND NOT public.est_compte_test(r.apprenant_id)
   ORDER BY r.resultat_le DESC;
END $$;

-- « Vu, traité » : date + nom du formateur, uniquement sur un échec réellement enregistré.
CREATE OR REPLACE FUNCTION public.suivi_pedagogique_marquer_vu(p_items jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n integer; v_nom text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Non autorisé' USING ERRCODE = '42501'; END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 500 THEN
    RAISE EXCEPTION 'Liste invalide' USING ERRCODE = '22023';
  END IF;
  SELECT coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(p.email), '')) INTO v_nom FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1;
  v_nom := coalesce(v_nom, 'Administrateur');
  INSERT INTO public.suivi_pedagogique_evenements
    (apprenant_id, exercice_id, module_id, type, echec_ref, tentative, bonnes, total, corrigees, fausses, echec_le, nb_echecs, automatique, auteur, auteur_nom)
  SELECT r.apprenant_id, r.exercice_id, r.module_id, 'vu_traite', r.ref, r.tentative, r.bonnes, r.total, r.corrigees, r.fausses, r.resultat_le, r.rang_echec, false, auth.uid(), v_nom
    FROM (SELECT DISTINCT i.apprenant_id, i.exercice_id, i.ref FROM jsonb_to_recordset(p_items) AS i(apprenant_id uuid, exercice_id text, ref text)) i
    JOIN LATERAL public.suivi_pedagogique_resultats(i.apprenant_id) r ON r.exercice_id = i.exercice_id AND r.ref = i.ref AND r.echec
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

REVOKE ALL ON FUNCTION public.suivi_pedagogique_resultats(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.suivi_pedagogique_generer(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.suivi_pedagogique_reprise_terminee(uuid, text, integer, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.suivi_pedagogique_mes_messages(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.suivi_pedagogique_semaine(timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.suivi_pedagogique_marquer_vu(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.suivi_pedagogique_reprise_terminee(uuid, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.suivi_pedagogique_mes_messages(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.suivi_pedagogique_semaine(timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.suivi_pedagogique_marquer_vu(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.suivi_pedagogique_resultats(uuid), public.suivi_pedagogique_generer(uuid) TO service_role;