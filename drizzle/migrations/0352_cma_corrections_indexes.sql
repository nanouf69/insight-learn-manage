CREATE INDEX cma_corrections_ancien_apprenant_idx ON public.cma_rattachement_corrections(ancien_apprenant_id);
CREATE INDEX cma_corrections_apprenant_idx ON public.cma_rattachement_corrections(apprenant_id);
ALTER POLICY "admin lit corrections cma" ON public.cma_rattachement_corrections USING ((SELECT public.has_role((SELECT auth.uid()),'admin')));