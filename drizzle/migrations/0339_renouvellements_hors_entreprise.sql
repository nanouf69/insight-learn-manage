CREATE OR REPLACE FUNCTION public.qualiopi_personne_renouvelable(_nom text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT regexp_replace(lower(coalesce(_nom,'')), '[^a-z]', '', 'g') NOT IN ('rimtouil','touilrim','rayanajili','ajilirayan') $$;
REVOKE ALL ON FUNCTION public.qualiopi_personne_renouvelable(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.qualiopi_personne_renouvelable(text) TO authenticated, service_role;
DO $patch$
DECLARE d text;
BEGIN
SELECT pg_get_functiondef('public.qualiopi_renouvellements_detecter()'::regprocedure) INTO d;
IF position('FROM public.formateurs LOOP' in d)=0 OR position('rappel_j7_le IS NULL LOOP' in d)=0 THEN RAISE EXCEPTION 'structure inattendue'; END IF;
d := replace(d, 'FROM public.formateurs LOOP', 'FROM public.formateurs WHERE public.qualiopi_personne_renouvelable(coalesce(prenom,'''') || '' '' || coalesce(nom,'''')) LOOP');
d := replace(d, 'WHERE cf.titre NOT ILIKE', 'WHERE public.qualiopi_personne_renouvelable(fo.nom) AND cf.titre NOT ILIKE');
d := replace(d, 'WHERE statut = ''a_renouveler''', 'WHERE public.qualiopi_personne_renouvelable(personne) AND statut = ''a_renouveler''');
d := replace(d, 'WHERE echeance IS NOT NULL', 'WHERE public.qualiopi_personne_renouvelable(personne) AND echeance IS NOT NULL');
EXECUTE d;
SELECT pg_get_functiondef('public.qualiopi_renouvellement_brouillon(text)'::regprocedure) INTO d;
IF position('IF NOT FOUND THEN RAISE EXCEPTION ''ligne introuvable''; END IF;' in d)=0 THEN RAISE EXCEPTION 'structure brouillon inattendue'; END IF;
d := replace(d, 'IF NOT FOUND THEN RAISE EXCEPTION ''ligne introuvable''; END IF;', 'IF NOT FOUND THEN RAISE EXCEPTION ''ligne introuvable''; END IF; IF NOT public.qualiopi_personne_renouvelable(r.personne) THEN RAISE EXCEPTION ''Personne hors entreprise : renouvellement exclu''; END IF;');
EXECUTE d;
END $patch$;