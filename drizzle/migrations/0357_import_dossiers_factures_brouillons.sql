ALTER TABLE public.factures
  ADD COLUMN IF NOT EXISTS numero_dossier_cpf text,
  ADD COLUMN IF NOT EXISTS import_dossier jsonb;

CREATE INDEX IF NOT EXISTS factures_numero_dossier_cpf_idx
  ON public.factures (numero_dossier_cpf) WHERE numero_dossier_cpf IS NOT NULL;

CREATE TABLE public.facture_imports_dossiers (
  id uuid PRIMARY KEY,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  nb_lignes integer NOT NULL,
  rapport jsonb NOT NULL
);
GRANT SELECT ON public.facture_imports_dossiers TO authenticated;
GRANT ALL ON public.facture_imports_dossiers TO service_role;
ALTER TABLE public.facture_imports_dossiers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les imports de dossiers"
  ON public.facture_imports_dossiers FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.importer_dossiers_brouillons(_operation uuid, _organisme uuid, _lignes jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  op public.facture_imports_dossiers;
  org public.organismes;
  l jsonb; ord integer := 0;
  v_dossier text; v_montant numeric; v_apprenant uuid; v_prestation text; v_intitule text;
  v_debut date; v_fin date; v_stagiaire text; v_existante text; v_id uuid; v_numero text;
  v_base bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_jour date := (now() AT TIME ZONE 'Europe/Paris')::date;
  crees jsonb := '[]'::jsonb; doublons jsonb := '[]'::jsonb; rapport jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Import réservé aux administrateurs.' USING ERRCODE = '42501';
  END IF;
  IF _operation IS NULL THEN RAISE EXCEPTION 'Identifiant d''import manquant.' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('importer_dossiers_brouillons'));
  SELECT * INTO op FROM public.facture_imports_dossiers WHERE id = _operation;
  IF FOUND THEN
    IF op.created_by <> auth.uid() THEN RAISE EXCEPTION 'Import déjà utilisé par un autre compte.' USING ERRCODE = '42501'; END IF;
    RETURN op.rapport || jsonb_build_object('rejoue', true);
  END IF;
  IF jsonb_typeof(_lignes) IS DISTINCT FROM 'array' OR jsonb_array_length(_lignes) = 0 OR jsonb_array_length(_lignes) > 500 THEN
    RAISE EXCEPTION 'Entre 1 et 500 dossiers par import.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO org FROM public.organismes WHERE id = _organisme;
  IF NOT FOUND OR trim(coalesce(org.nom, '')) = '' THEN
    RAISE EXCEPTION 'Financeur introuvable : aucune facture créée.' USING ERRCODE = '22023';
  END IF;
  IF (SELECT count(*) <> count(DISTINCT trim(x->>'numero_dossier')) FROM jsonb_array_elements(_lignes) x) THEN
    RAISE EXCEPTION 'Un même numéro de dossier figure plusieurs fois : aucune facture créée.' USING ERRCODE = '23505';
  END IF;

  FOR l IN SELECT * FROM jsonb_array_elements(_lignes) LOOP
    ord := ord + 1;
    IF jsonb_typeof(l) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Ligne % invalide.', ord USING ERRCODE = '22023'; END IF;
    v_dossier := trim(coalesce(l->>'numero_dossier', ''));
    IF v_dossier = '' OR length(v_dossier) > 64 THEN RAISE EXCEPTION 'Ligne % : numéro de dossier manquant.', ord USING ERRCODE = '22023'; END IF;
    IF jsonb_typeof(l->'montant') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Dossier % : montant facturable absent.', v_dossier USING ERRCODE = '22023'; END IF;
    v_montant := (l->>'montant')::numeric;
    IF v_montant <= 0 OR v_montant > 1000000 OR round(v_montant, 2) <> v_montant THEN
      RAISE EXCEPTION 'Dossier % : montant facturable nul ou invalide.', v_dossier USING ERRCODE = '22023';
    END IF;
    BEGIN v_apprenant := (l->>'apprenant_id')::uuid; EXCEPTION WHEN others THEN v_apprenant := NULL; END;
    SELECT concat_ws(' ', a.prenom, upper(a.nom)) INTO v_stagiaire FROM public.apprenants a WHERE a.id = v_apprenant AND a.deleted_at IS NULL;
    IF v_apprenant IS NULL OR NOT FOUND THEN RAISE EXCEPTION 'Dossier % : apprenant non rattaché.', v_dossier USING ERRCODE = '22023'; END IF;
    v_prestation := nullif(trim(coalesce(l->>'type_prestation', '')), '');
    IF v_prestation IS NULL OR v_prestation NOT IN ('Formation VTC','Formation VTC e-learning','Formation TAXI','Formation TAXI e-learning','Formation TAXI passerelle','Formation VTC passerelle','Formation continue TAXI','Formation continue VTC','Formation mobilité TAXI') THEN
      RAISE EXCEPTION 'Dossier % : prestation non déterminée.', v_dossier USING ERRCODE = '22023';
    END IF;
    v_intitule := nullif(left(trim(coalesce(l->>'intitule', '')), 300), '');
    v_debut := nullif(l->>'date_debut', '')::date;
    v_fin := nullif(l->>'date_fin', '')::date;

    SELECT f.numero INTO v_existante FROM public.factures f
      WHERE f.numero_dossier_cpf = v_dossier AND f.statut IS DISTINCT FROM 'annulee' ORDER BY f.created_at LIMIT 1;
    IF FOUND THEN
      doublons := doublons || jsonb_build_object('numero_dossier', v_dossier, 'facture', v_existante);
      CONTINUE;
    END IF;

    v_numero := 'BR-' || v_base::text || '-' || lpad(ord::text, 3, '0');
    INSERT INTO public.factures (numero, date_emission, date_echeance, type_financement, client_nom, client_adresse, client_siret, client_email,
      montant_ht, tva_taux, montant_tva, montant_ttc, statut, apprenant_id, type_prestation, numero_dossier_cpf, import_dossier)
    VALUES (v_numero, v_jour, v_jour + 30, 'professionnel', org.nom,
      nullif(concat_ws(', ', nullif(org.adresse, ''), nullif(org.code_postal, ''), nullif(org.ville, '')), ''),
      coalesce(nullif(org.siret_complet, ''), nullif(org.siret, '')), nullif(trim(coalesce(org.email, '')), ''),
      v_montant, 0, 0, v_montant, 'brouillon', v_apprenant, v_prestation, v_dossier,
      jsonb_build_object('operation', _operation, 'intitule', v_intitule, 'date_debut', v_debut, 'date_fin', v_fin, 'stagiaire', v_stagiaire))
    RETURNING id INTO v_id;
    crees := crees || jsonb_build_object('id', v_id, 'numero', v_numero, 'numero_dossier', v_dossier);
  END LOOP;

  rapport := jsonb_build_object('crees', crees, 'doublons', doublons);
  INSERT INTO public.facture_imports_dossiers (id, created_by, nb_lignes, rapport)
    VALUES (_operation, auth.uid(), jsonb_array_length(_lignes), rapport);
  RETURN rapport;
END $function$;

REVOKE EXECUTE ON FUNCTION public.importer_dossiers_brouillons(uuid, uuid, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.importer_dossiers_brouillons(uuid, uuid, jsonb) TO authenticated, service_role;