-- Résolution automatique du suivi hebdomadaire, calculée sans modifier le registre.
-- Nouvelle fonction additive : l'ancienne suivi_pedagogique_semaine reste inchangée.
CREATE FUNCTION public.suivi_pedagogique_semaine_v2(p_depuis timestamptz)
RETURNS TABLE(
  apprenant_id uuid, nom text, prenom text, exercice_id text, module_id integer,
  ref text, tentative integer, bonnes integer, total integer, corrigees integer, fausses integer,
  echec_le timestamptz, nb_echecs integer, message_auto_le timestamptz,
  nb_questions integer, derniere_question text, traite_le timestamptz, traite_par text,
  resolu_automatiquement boolean, resolu_le timestamptz, resolution_ref text,
  resolution_bonnes integer, resolution_total integer, resolution_corrigees integer, resolution_fausses integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Non autorisé' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH resultats AS MATERIALIZED (
    SELECT r.* FROM public.suivi_pedagogique_resultats(NULL) r
  ), echecs AS (
    SELECT r.* FROM resultats r
    WHERE r.echec AND r.rang_echec >= 2 AND r.resultat_le >= p_depuis
      AND NOT public.est_compte_test(r.apprenant_id)
  ), resolutions AS (
    SELECT DISTINCT ON (e.apprenant_id, e.exercice_id, e.ref)
      e.apprenant_id, e.exercice_id, e.ref AS echec_ref,
      s.ref AS resolution_ref, s.resultat_le AS resolu_le,
      s.bonnes AS resolution_bonnes, s.total AS resolution_total,
      s.corrigees AS resolution_corrigees, s.fausses AS resolution_fausses
    FROM echecs e
    JOIN resultats s
      ON s.apprenant_id = e.apprenant_id AND s.exercice_id = e.exercice_id
     AND NOT s.echec AND s.ref LIKE 'reprise:%' AND s.resultat_le > e.resultat_le
    ORDER BY e.apprenant_id, e.exercice_id, e.ref, s.resultat_le, s.ref
  )
  SELECT r.apprenant_id, a.nom::text, a.prenom::text, r.exercice_id, r.module_id,
         r.ref, r.tentative, r.bonnes, r.total, r.corrigees, r.fausses,
         r.resultat_le, r.rang_echec, m.created_at,
         (SELECT count(*)::integer FROM public.apprenant_questions q
           WHERE q.apprenant_id = r.apprenant_id AND q.created_at >= r.resultat_le),
         (SELECT q.question FROM public.apprenant_questions q
           WHERE q.apprenant_id = r.apprenant_id AND q.created_at >= r.resultat_le
           ORDER BY q.created_at DESC LIMIT 1),
         v.created_at, v.auteur_nom,
         (s.echec_ref IS NOT NULL), s.resolu_le, s.resolution_ref,
         s.resolution_bonnes, s.resolution_total, s.resolution_corrigees, s.resolution_fausses
    FROM echecs r
    JOIN public.apprenants a ON a.id = r.apprenant_id AND a.deleted_at IS NULL
    LEFT JOIN public.suivi_pedagogique_evenements m
      ON m.type = 'message_auto' AND m.apprenant_id = r.apprenant_id
     AND m.exercice_id = r.exercice_id AND m.echec_ref = r.ref
    LEFT JOIN public.suivi_pedagogique_evenements v
      ON v.type = 'vu_traite' AND v.apprenant_id = r.apprenant_id
     AND v.exercice_id = r.exercice_id AND v.echec_ref = r.ref
    LEFT JOIN resolutions s
      ON s.apprenant_id = r.apprenant_id AND s.exercice_id = r.exercice_id AND s.echec_ref = r.ref
   ORDER BY r.resultat_le DESC;
END $$;

COMMENT ON FUNCTION public.suivi_pedagogique_semaine_v2(timestamptz) IS
  'Suivi hebdomadaire admin : une première reprise réussie (>= 80 %) postérieure à l’échec le résout automatiquement, sans écriture ni suppression de l’historique.';
REVOKE ALL ON FUNCTION public.suivi_pedagogique_semaine_v2(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.suivi_pedagogique_semaine_v2(timestamptz) TO authenticated, service_role;
