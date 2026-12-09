CREATE TABLE public.cma_planning_rendez_vous (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ligne_id uuid NOT NULL REFERENCES public.cma_planning_lignes(id),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  heure_rendez_vous text NOT NULL CHECK (heure_rendez_vous ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  lieu text CHECK (lieu IS NULL OR (length(btrim(lieu)) BETWEEN 1 AND 200)),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ligne_id, revision)
);
COMMENT ON TABLE public.cma_planning_rendez_vous IS 'Annotation admin (append-only) : heure et lieu de rendez-vous de la convocation CMA pour une ligne du planning ; distincte du créneau jury (cma_planning_lignes.heure) ; jamais lue par les mails/SMS.';
GRANT SELECT, INSERT ON public.cma_planning_rendez_vous TO authenticated;
GRANT SELECT, INSERT ON public.cma_planning_rendez_vous TO service_role;
ALTER TABLE public.cma_planning_rendez_vous ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin lit rendez-vous cma" ON public.cma_planning_rendez_vous FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "admin ajoute rendez-vous cma" ON public.cma_planning_rendez_vous FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE TRIGGER cma_rendez_vous_immuable BEFORE UPDATE OR DELETE ON public.cma_planning_rendez_vous
  FOR EACH ROW EXECUTE FUNCTION public.cma_correction_immuable();