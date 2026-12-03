CREATE TABLE public.qualiopi_notes_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  indicateur int NOT NULL CHECK (indicateur BETWEEN 1 AND 32),
  contenu text NOT NULL DEFAULT '',
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.qualiopi_notes_audit TO authenticated;
GRANT ALL ON public.qualiopi_notes_audit TO service_role;
ALTER TABLE public.qualiopi_notes_audit ENABLE ROW LEVEL SECURITY;
CREATE INDEX ON public.qualiopi_notes_audit (indicateur, created_at DESC);
CREATE POLICY "Admins lisent notes audit" ON public.qualiopi_notes_audit FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins ajoutent notes audit" ON public.qualiopi_notes_audit FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));