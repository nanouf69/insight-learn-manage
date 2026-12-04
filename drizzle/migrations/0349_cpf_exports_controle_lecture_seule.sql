CREATE TABLE public.cpf_exports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 societe text NOT NULL,
 siret text NOT NULL CHECK (siret ~ '^[0-9]{14}$'),
 periode_debut date NOT NULL,
 periode_fin date NOT NULL,
 nom_fichier text NOT NULL,
 csv_original text NOT NULL CHECK (octet_length(csv_original) BETWEEN 1 AND 4194304),
 empreinte text GENERATED ALWAYS AS (md5(csv_original)) STORED,
 created_at timestamptz NOT NULL DEFAULT now(),
 created_by uuid NOT NULL DEFAULT auth.uid(),
 CHECK (periode_debut <= periode_fin),
 CHECK (extract(year from periode_debut) = extract(year from periode_fin)),
 UNIQUE (siret, periode_debut, periode_fin, empreinte)
);
GRANT SELECT, INSERT ON public.cpf_exports TO authenticated;
GRANT ALL ON public.cpf_exports TO service_role;
ALTER TABLE public.cpf_exports ENABLE ROW LEVEL SECURITY;
CREATE POLICY cpf_exports_admin_select ON public.cpf_exports FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY cpf_exports_admin_insert ON public.cpf_exports FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) AND created_by = (select auth.uid()));
CREATE INDEX cpf_exports_siret_periode_idx ON public.cpf_exports (siret, periode_debut, periode_fin);
CREATE INDEX cpf_exports_created_by_idx ON public.cpf_exports (created_by);
COMMENT ON TABLE public.cpf_exports IS 'Archives originales append-only des exports de règlements CPF ; comparaison seule, sans mutation des factures/paiements. Période et société déclarées explicitement par administrateur.';