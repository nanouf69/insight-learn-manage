CREATE INDEX pratique_deplacements_apprenant_id_idx ON public.pratique_deplacements (apprenant_id);
DROP POLICY "Admins lisent les reports pratiques" ON public.pratique_deplacements;
CREATE POLICY "Admins lisent les reports pratiques" ON public.pratique_deplacements
  FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
