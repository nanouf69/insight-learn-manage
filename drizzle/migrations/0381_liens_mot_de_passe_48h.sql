CREATE TABLE public.liens_mot_de_passe (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jeton_hash text NOT NULL UNIQUE,
  user_id uuid NOT NULL,
  email text NOT NULL,
  cree_le timestamptz NOT NULL DEFAULT now(),
  expire_le timestamptz NOT NULL,
  utilise_le timestamptz,
  CHECK (expire_le > cree_le)
);
CREATE INDEX liens_mot_de_passe_user_idx ON public.liens_mot_de_passe (user_id, cree_le DESC);
REVOKE ALL ON public.liens_mot_de_passe FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.liens_mot_de_passe TO service_role;
ALTER TABLE public.liens_mot_de_passe ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.liens_mot_de_passe IS 'Liens « Définir mon mot de passe » valables 48 h, usage unique ; seule l''empreinte du jeton est conservée ; accès serveur uniquement (aucune policy cliente).';