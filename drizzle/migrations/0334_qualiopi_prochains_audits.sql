CREATE TABLE public.qualiopi_prochains_audits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mois smallint NOT NULL CHECK (mois BETWEEN 1 AND 12),
  annee smallint NOT NULL CHECK (annee BETWEEN 2020 AND 2100),
  libelle text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.qualiopi_prochains_audits TO authenticated;
GRANT ALL ON public.qualiopi_prochains_audits TO service_role;
ALTER TABLE public.qualiopi_prochains_audits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent prochains audits" ON public.qualiopi_prochains_audits FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins ajoutent prochains audits" ON public.qualiopi_prochains_audits FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
ALTER TABLE public.qualiopi_notes_audit ADD COLUMN audit_id uuid REFERENCES public.qualiopi_prochains_audits(id);
CREATE INDEX qualiopi_notes_audit_audit_idx ON public.qualiopi_notes_audit (audit_id, indicateur, created_at DESC);