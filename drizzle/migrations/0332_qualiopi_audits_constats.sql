CREATE TABLE public.qualiopi_audits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date_audit date NOT NULL,
  heure_debut text NOT NULL DEFAULT '',
  heure_fin text NOT NULL DEFAULT '',
  type_audit text NOT NULL DEFAULT '',
  organisme text NOT NULL DEFAULT '',
  auditeur text NOT NULL DEFAULT '',
  lieu text NOT NULL DEFAULT '',
  prix_ht numeric,
  prix_ttc numeric,
  note text NOT NULL DEFAULT '',
  constat text NOT NULL DEFAULT '',
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.qualiopi_audits TO authenticated;
GRANT ALL ON public.qualiopi_audits TO service_role;
ALTER TABLE public.qualiopi_audits ENABLE ROW LEVEL SECURITY;
CREATE INDEX ON public.qualiopi_audits (date_audit DESC, created_at DESC);
CREATE POLICY "Admins lisent audits" ON public.qualiopi_audits FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins ajoutent audits" ON public.qualiopi_audits FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));