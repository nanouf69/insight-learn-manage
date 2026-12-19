CREATE TABLE public.notifications_inscription (
  cle text PRIMARY KEY,
  apprenant_id uuid,
  nature text NOT NULL,
  destinataire text NOT NULL,
  sujet text NOT NULL,
  statut text NOT NULL DEFAULT 'en_cours' CHECK (statut IN ('en_cours','envoye','echec','inconnu')),
  tentatives integer NOT NULL DEFAULT 1,
  erreur text,
  email_accuse_id uuid,
  cree_le timestamptz NOT NULL DEFAULT now(),
  maj_le timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_inscription_apprenant_idx ON public.notifications_inscription (apprenant_id);
GRANT SELECT ON public.notifications_inscription TO authenticated;
GRANT ALL ON public.notifications_inscription TO service_role;
ALTER TABLE public.notifications_inscription ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent le journal des mails d'inscription" ON public.notifications_inscription
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
COMMENT ON TABLE public.notifications_inscription IS 'Journal idempotent des mails d''inscription : une clé = un mail, écrit par sync-outlook-emails uniquement.';