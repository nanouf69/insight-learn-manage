CREATE OR REPLACE FUNCTION public.bienvenue_regles_version_courante()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT max(version) FROM public.bienvenue_regles_versions $$;
REVOKE EXECUTE ON FUNCTION public.bienvenue_regles_version_courante() FROM public;
GRANT EXECUTE ON FUNCTION public.bienvenue_regles_version_courante() TO anon, authenticated, service_role;

DROP POLICY "Lecture publique des règles de bienvenue" ON public.bienvenue_regles_versions;

CREATE POLICY "Lecture anonyme de la version courante des règles de bienvenue"
ON public.bienvenue_regles_versions FOR SELECT TO anon
USING (version = (SELECT public.bienvenue_regles_version_courante()));

CREATE POLICY "Lecture version courante ou admin des règles de bienvenue"
ON public.bienvenue_regles_versions FOR SELECT TO authenticated
USING (version = (SELECT public.bienvenue_regles_version_courante())
       OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));