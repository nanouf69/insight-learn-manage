CREATE TABLE public.rapport_activite_liste_manuelle (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apprenant_id uuid NOT NULL REFERENCES public.apprenants(id),
  annee text NOT NULL CHECK (annee ~ '^20[0-9][0-9]$'),
  action text NOT NULL CHECK (action IN ('retire', 'ajoute')),
  cree_le timestamptz NOT NULL DEFAULT now(),
  cree_par uuid DEFAULT auth.uid(),
  annule_le timestamptz,
  annule_par uuid
);
CREATE UNIQUE INDEX rapport_activite_liste_manuelle_active_idx
  ON public.rapport_activite_liste_manuelle (apprenant_id, annee) WHERE annule_le IS NULL;
GRANT SELECT, INSERT, UPDATE ON public.rapport_activite_liste_manuelle TO authenticated;
GRANT ALL ON public.rapport_activite_liste_manuelle TO service_role;
ALTER TABLE public.rapport_activite_liste_manuelle ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent la liste manuelle du rapport" ON public.rapport_activite_liste_manuelle
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins ajoutent a la liste manuelle du rapport" ON public.rapport_activite_liste_manuelle
  FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) AND annule_le IS NULL);
CREATE POLICY "Admins annulent une decision de la liste manuelle" ON public.rapport_activite_liste_manuelle
  FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)) AND annule_le IS NOT NULL);