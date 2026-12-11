CREATE TABLE public.positionnement_rattrapage_sauvegarde_20261211 (
  document_id uuid PRIMARY KEY,
  apprenant_id uuid,
  user_id uuid,
  type_document text NOT NULL,
  titre text,
  donnees jsonb NOT NULL,
  module_id integer,
  completed_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  md5_donnees text NOT NULL,
  md5_answers text,
  sauvegarde_le timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.positionnement_rattrapage_sauvegarde_20261211 IS 'Sauvegarde figée des tests de positionnement (test-competences) avant l''ajout autorisé du commentaire automatique aux anciens tests (11/12/2026). Lecture admin seule, jamais modifiée.';
GRANT SELECT ON public.positionnement_rattrapage_sauvegarde_20261211 TO authenticated;
GRANT SELECT ON public.positionnement_rattrapage_sauvegarde_20261211 TO service_role;
ALTER TABLE public.positionnement_rattrapage_sauvegarde_20261211 ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin lit sauvegarde positionnement" ON public.positionnement_rattrapage_sauvegarde_20261211 FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

INSERT INTO public.positionnement_rattrapage_sauvegarde_20261211
  (document_id, apprenant_id, user_id, type_document, titre, donnees, module_id, completed_at, created_at, updated_at, md5_donnees, md5_answers)
SELECT id, apprenant_id, user_id, type_document, titre, donnees, module_id, completed_at, created_at, updated_at, md5(donnees::text), md5((donnees->'answers')::text)
FROM public.apprenant_documents_completes WHERE type_document = 'test-competences';

CREATE FUNCTION public.positionnement_sauvegarde_immuable() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE = 'P0584', MESSAGE = 'La sauvegarde des tests de positionnement est conservée : modification et suppression refusées.';
END;
$$;
REVOKE ALL ON FUNCTION public.positionnement_sauvegarde_immuable() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_positionnement_sauvegarde_immuable BEFORE UPDATE OR DELETE ON public.positionnement_rattrapage_sauvegarde_20261211
  FOR EACH ROW EXECUTE FUNCTION public.positionnement_sauvegarde_immuable();

CREATE TABLE public.positionnement_rattrapage_commentaires_20261211 (
  document_id uuid PRIMARY KEY REFERENCES public.positionnement_rattrapage_sauvegarde_20261211(document_id),
  md5_donnees_avant text NOT NULL,
  niveaux_rubriques jsonb NOT NULL CHECK (jsonb_typeof(niveaux_rubriques) = 'array'),
  commentaire_positionnement jsonb NOT NULL CHECK (jsonb_typeof(commentaire_positionnement) = 'object'),
  charge_le timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.positionnement_rattrapage_commentaires_20261211 IS 'Commentaires de positionnement calculés (mêmes règles que les nouveaux tests) pour les anciens tests complets, avant application le 11/12/2026. Lecture admin seule.';
GRANT SELECT ON public.positionnement_rattrapage_commentaires_20261211 TO authenticated;
GRANT SELECT ON public.positionnement_rattrapage_commentaires_20261211 TO service_role;
ALTER TABLE public.positionnement_rattrapage_commentaires_20261211 ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin lit commentaires rattrapage positionnement" ON public.positionnement_rattrapage_commentaires_20261211 FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));