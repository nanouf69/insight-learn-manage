-- Changement d'adresse e-mail d'un élève : journal, écriture unique fiche + profil, garde en base.
-- Additif : aucune suppression, aucune donnée existante modifiée.
CREATE TABLE public.changements_email_apprenant (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apprenant_id uuid NOT NULL,
  auth_user_id uuid,
  ancienne_fiche text,
  ancienne_connexion text,
  nouvelle text NOT NULL,
  origine text NOT NULL,
  acteur uuid,
  statut text NOT NULL DEFAULT 'en_cours' CHECK (statut IN ('en_cours','applique','inchange','refuse','annule','incoherent')),
  erreur text,
  notif_ancienne text,
  notif_nouvelle text,
  cree_le timestamptz NOT NULL DEFAULT now(),
  termine_le timestamptz
);
CREATE UNIQUE INDEX changements_email_un_en_cours ON public.changements_email_apprenant (apprenant_id) WHERE statut = 'en_cours';
CREATE INDEX changements_email_apprenant_idx ON public.changements_email_apprenant (apprenant_id, cree_le DESC);
GRANT SELECT ON public.changements_email_apprenant TO authenticated;
GRANT ALL ON public.changements_email_apprenant TO service_role;
ALTER TABLE public.changements_email_apprenant ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent le journal des changements d'adresse" ON public.changements_email_apprenant
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Fiche + profil dans une seule transaction, avec contrôle de l'adresse attendue (pas d'écrasement concurrent).
CREATE OR REPLACE FUNCTION public.appliquer_email_apprenant(p_apprenant uuid, p_attendu text, p_nouveau text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid; v_n integer;
BEGIN
  IF p_nouveau IS NULL OR p_nouveau <> lower(btrim(p_nouveau)) OR length(p_nouveau) > 254
     OR p_nouveau !~ '^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0572', MESSAGE = 'Adresse e-mail invalide ou non normalisée.';
  END IF;
  PERFORM set_config('app.changement_email_autorise', 'on', true);
  UPDATE public.apprenants SET email = p_nouveau
   WHERE id = p_apprenant AND email IS NOT DISTINCT FROM p_attendu AND deleted_at IS NULL
   RETURNING auth_user_id INTO v_uid;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  PERFORM set_config('app.changement_email_autorise', 'off', true);
  IF v_n <> 1 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0571', MESSAGE = 'La fiche a changé pendant l''opération : adresse non modifiée.';
  END IF;
  IF v_uid IS NOT NULL THEN
    UPDATE public.profiles SET email = p_nouveau WHERE user_id = v_uid;
  END IF;
  RETURN jsonb_build_object('auth_user_id', v_uid);
END $$;
REVOKE ALL ON FUNCTION public.appliquer_email_apprenant(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.appliquer_email_apprenant(uuid, text, text) TO service_role;

-- Garde : l'adresse d'un élève qui a un compte ne change que par la fonction ci-dessus.
CREATE OR REPLACE FUNCTION public.garde_email_apprenant_compte()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.auth_user_id IS NOT NULL AND NEW.auth_user_id IS NOT DISTINCT FROM OLD.auth_user_id
     AND lower(btrim(coalesce(NEW.email, ''))) IS DISTINCT FROM lower(btrim(coalesce(OLD.email, '')))
     AND coalesce(current_setting('app.changement_email_autorise', true), '') <> 'on' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0570',
      MESSAGE = 'Cet élève a un compte de connexion : son adresse e-mail se modifie uniquement par le changement d''adresse sécurisé (compte et fiche ensemble). Rien n''a été enregistré.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_00_garde_email_compte BEFORE UPDATE OF email ON public.apprenants
  FOR EACH ROW EXECUTE FUNCTION public.garde_email_apprenant_compte();
