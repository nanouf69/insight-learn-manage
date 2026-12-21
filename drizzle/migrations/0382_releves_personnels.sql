-- Relevés bancaires personnels : type de compte sur les relevés, et lignes personnelles dans une table séparée.
-- Additif : aucune opération, aucun rapprochement ni aucun justificatif existant n'est modifié ou supprimé.
ALTER TABLE public.releves_bancaires ADD COLUMN IF NOT EXISTS type_compte text NOT NULL DEFAULT 'societe';
ALTER TABLE public.releves_bancaires DROP CONSTRAINT IF EXISTS releves_bancaires_type_compte_valide;
ALTER TABLE public.releves_bancaires ADD CONSTRAINT releves_bancaires_type_compte_valide CHECK (type_compte IN ('societe', 'personnel'));
COMMENT ON COLUMN public.releves_bancaires.type_compte IS 'societe ou personnel ; un relevé personnel n''alimente jamais transactions_bancaires';

-- Demande explicite du dirigeant (21/12/2026) : le relevé Boursorama de mars 2026 est personnel. Aucun autre relevé n'est touché.
UPDATE public.releves_bancaires SET type_compte = 'personnel'
 WHERE id = '363e07f6-4059-482b-8ac5-8feb49a6363c' AND banque = 'Boursorama' AND mois_annee = '2026-03';

-- Lignes des relevés personnels : table à part, jamais lue par le rapprochement, la TVA, les factures ni les états de la société.
CREATE TABLE IF NOT EXISTS public.operations_personnelles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  releve_id uuid NOT NULL REFERENCES public.releves_bancaires(id) ON DELETE RESTRICT,
  rang integer NOT NULL CHECK (rang >= 1),
  date_operation date NOT NULL,
  libelle text NOT NULL DEFAULT '',
  montant numeric(14,2) NOT NULL,
  solde numeric(14,2),
  banque text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  cree_par uuid DEFAULT auth.uid(),
  UNIQUE (releve_id, rang)
);
CREATE INDEX IF NOT EXISTS operations_personnelles_date_idx ON public.operations_personnelles (date_operation);
GRANT SELECT, INSERT ON public.operations_personnelles TO authenticated;
GRANT ALL ON public.operations_personnelles TO service_role;
ALTER TABLE public.operations_personnelles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins lisent les operations personnelles" ON public.operations_personnelles;
CREATE POLICY "Admins lisent les operations personnelles" ON public.operations_personnelles FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
DROP POLICY IF EXISTS "Admins ajoutent les operations personnelles" ON public.operations_personnelles;
CREATE POLICY "Admins ajoutent les operations personnelles" ON public.operations_personnelles FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

-- Une ligne personnelle ne s'attache qu'à un relevé « personnel ».
CREATE OR REPLACE FUNCTION public.operations_personnelles_garde() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.releves_bancaires r WHERE r.id = NEW.releve_id AND r.type_compte = 'personnel') THEN
    RAISE EXCEPTION 'Ce relevé n''est pas un relevé personnel : ses lignes vont dans les opérations de la société.' USING ERRCODE = 'P0580';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_operations_personnelles_garde ON public.operations_personnelles;
CREATE TRIGGER trg_operations_personnelles_garde BEFORE INSERT OR UPDATE ON public.operations_personnelles
  FOR EACH ROW EXECUTE FUNCTION public.operations_personnelles_garde();

-- Une opération de la société ne peut pas être rattachée à un relevé personnel (nouvelles écritures seulement).
CREATE OR REPLACE FUNCTION public.transactions_refus_releve_personnel() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.releve_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.releves_bancaires r WHERE r.id = NEW.releve_id AND r.type_compte = 'personnel') THEN
    RAISE EXCEPTION 'Relevé personnel : ses lignes ne peuvent pas entrer dans les opérations de la société.' USING ERRCODE = 'P0581';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_transactions_refus_releve_personnel ON public.transactions_bancaires;
CREATE TRIGGER trg_transactions_refus_releve_personnel BEFORE INSERT OR UPDATE OF releve_id ON public.transactions_bancaires
  FOR EACH ROW EXECUTE FUNCTION public.transactions_refus_releve_personnel();

-- Changer le type d'un relevé est refusé dès que des lignes de l'autre type lui sont rattachées.
CREATE OR REPLACE FUNCTION public.releves_type_compte_garde() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.type_compte = 'personnel' AND EXISTS (SELECT 1 FROM public.transactions_bancaires t WHERE t.releve_id = NEW.id) THEN
    RAISE EXCEPTION 'Ce relevé a déjà des opérations dans la comptabilité de la société : il ne peut pas devenir personnel.' USING ERRCODE = 'P0582';
  END IF;
  IF NEW.type_compte = 'societe' AND EXISTS (SELECT 1 FROM public.operations_personnelles o WHERE o.releve_id = NEW.id) THEN
    RAISE EXCEPTION 'Ce relevé a déjà des lignes personnelles importées : il ne peut pas devenir un relevé de la société.' USING ERRCODE = 'P0582';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_releves_type_compte_garde ON public.releves_bancaires;
CREATE TRIGGER trg_releves_type_compte_garde BEFORE UPDATE OF type_compte ON public.releves_bancaires
  FOR EACH ROW WHEN (OLD.type_compte IS DISTINCT FROM NEW.type_compte) EXECUTE FUNCTION public.releves_type_compte_garde();
