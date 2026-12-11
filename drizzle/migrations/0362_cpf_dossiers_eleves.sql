CREATE TABLE public.cpf_dossiers_eleves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_dossier text NOT NULL CHECK (numero_dossier ~ '^[0-9]{6,20}$'),
  nom text NOT NULL CHECK (length(btrim(nom)) BETWEEN 1 AND 200),
  prenom text NOT NULL DEFAULT '' CHECK (length(prenom) <= 200),
  source_fichier text NOT NULL CHECK (length(btrim(source_fichier)) BETWEEN 1 AND 300),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (numero_dossier, source_fichier)
);
COMMENT ON TABLE public.cpf_dossiers_eleves IS 'Registre admin (append-only) : nom et prénom du titulaire d''un dossier CPF, lus dans un export des dossiers Mon Compte Formation. Affichage seul dans le contrôle CPF ; ne prouve aucun lien avec une facture ou une fiche CRM, n''alimente ni constat ni paiement.';
GRANT SELECT, INSERT ON public.cpf_dossiers_eleves TO authenticated;
GRANT SELECT, INSERT ON public.cpf_dossiers_eleves TO service_role;
ALTER TABLE public.cpf_dossiers_eleves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin lit dossiers cpf eleves" ON public.cpf_dossiers_eleves FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "admin ajoute dossiers cpf eleves" ON public.cpf_dossiers_eleves FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE FUNCTION public.cpf_dossiers_eleves_immuables() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 RAISE EXCEPTION USING ERRCODE = 'P0578', MESSAGE = 'Le registre des dossiers CPF est conservé : modification et suppression refusées.';
END;
$$;
REVOKE ALL ON FUNCTION public.cpf_dossiers_eleves_immuables() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_cpf_dossiers_eleves_immuables BEFORE UPDATE OR DELETE ON public.cpf_dossiers_eleves FOR EACH ROW EXECUTE FUNCTION public.cpf_dossiers_eleves_immuables();