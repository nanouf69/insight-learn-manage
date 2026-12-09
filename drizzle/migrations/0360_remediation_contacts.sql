CREATE TABLE public.remediation_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apprenant_id uuid NOT NULL,
  module_id integer NOT NULL,
  type_contact text NOT NULL CHECK (type_contact IN ('appel','message','rendez_vous')),
  contact_le timestamptz NOT NULL DEFAULT now(),
  nb_echecs integer NOT NULL DEFAULT 0 CHECK (nb_echecs >= 0),
  auteur uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX remediation_contacts_apprenant_idx ON public.remediation_contacts (apprenant_id, module_id);
COMMENT ON TABLE public.remediation_contacts IS 'Registre append-only des contacts formateur après 2 échecs sur un même module (appel, message, rendez-vous).';
GRANT SELECT, INSERT ON public.remediation_contacts TO authenticated;
GRANT ALL ON public.remediation_contacts TO service_role;
ALTER TABLE public.remediation_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "remediation_contacts_admin_select" ON public.remediation_contacts
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "remediation_contacts_admin_insert" ON public.remediation_contacts
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) AND auteur = auth.uid());