DROP POLICY "suivi_pedagogique_admin_select" ON public.suivi_pedagogique_evenements;
DROP POLICY "suivi_pedagogique_eleve_select" ON public.suivi_pedagogique_evenements;
CREATE POLICY "suivi_pedagogique_select" ON public.suivi_pedagogique_evenements FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'))
      OR apprenant_id IN (SELECT a.id FROM public.apprenants a WHERE a.auth_user_id = (SELECT auth.uid())));