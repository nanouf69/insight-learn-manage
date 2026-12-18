-- Compte de résultat et bilan (Comptabilité) : décisions de classement, règles validées, balance d'ouverture et écritures d'inventaire.
-- Additif uniquement : aucune facture, transaction bancaire, justificatif, paiement ni rapprochement existant n'est modifié.
-- Toute écriture passe par des fonctions réservées aux administrateurs ; rien n'est jamais supprimé (annulation datée et signée).

CREATE TABLE public.compta_exercices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  debut date NOT NULL,
  fin date NOT NULL,
  cree_par uuid NOT NULL,
  cree_le timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT compta_exercices_dates CHECK (fin > debut AND fin < debut + 732),
  CONSTRAINT compta_exercices_unique UNIQUE (debut, fin)
);

CREATE TABLE public.compta_regles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  libelle_cle text NOT NULL,
  sens smallint NOT NULL CHECK (sens IN (-1, 1)),
  compte text NOT NULL CHECK (compte ~ '^[1-7][0-9]{2,7}$'),
  note text,
  cree_par uuid NOT NULL,
  cree_le timestamptz NOT NULL DEFAULT now(),
  annule_par uuid,
  annule_le timestamptz,
  CONSTRAINT compta_regles_annulation CHECK ((annule_le IS NULL) = (annule_par IS NULL)),
  CONSTRAINT compta_regles_cle CHECK (length(libelle_cle) BETWEEN 3 AND 200)
);
CREATE UNIQUE INDEX compta_regles_une_active ON public.compta_regles (libelle_cle, sens) WHERE annule_le IS NULL;

CREATE TABLE public.compta_classements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL UNIQUE,
  transaction_id uuid NOT NULL,
  -- Ventilation : [{"compte":"6132","montant":1200.00}, …] ; la somme est égale au montant absolu de l'opération.
  lignes jsonb NOT NULL,
  date_rattachement date,
  justificatif_id uuid,
  note text,
  regle_id uuid REFERENCES public.compta_regles(id),
  cree_par uuid NOT NULL,
  cree_le timestamptz NOT NULL DEFAULT now(),
  annule_par uuid,
  annule_le timestamptz,
  CONSTRAINT compta_classements_annulation CHECK ((annule_le IS NULL) = (annule_par IS NULL))
);
CREATE UNIQUE INDEX compta_classements_un_actif ON public.compta_classements (transaction_id) WHERE annule_le IS NULL;

CREATE TABLE public.compta_ecritures_manuelles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  piece_id uuid NOT NULL,
  operation_id uuid NOT NULL,
  type text NOT NULL CHECK (type IN ('ouverture', 'inventaire')),
  date_ecriture date NOT NULL,
  compte text NOT NULL CHECK (compte ~ '^[1-7][0-9]{2,7}$'),
  libelle text NOT NULL CHECK (length(btrim(libelle)) > 0),
  debit numeric(14,2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit numeric(14,2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  piece_justificative text,
  cree_par uuid NOT NULL,
  cree_le timestamptz NOT NULL DEFAULT now(),
  annule_par uuid,
  annule_le timestamptz,
  CONSTRAINT compta_ecritures_un_sens CHECK ((debit = 0) <> (credit = 0)),
  CONSTRAINT compta_ecritures_annulation CHECK ((annule_le IS NULL) = (annule_par IS NULL)),
  -- Une balance d'ouverture ne porte que des comptes de bilan : le résultat antérieur est déjà en capitaux propres.
  CONSTRAINT compta_ecritures_ouverture_bilan CHECK (type <> 'ouverture' OR compte ~ '^[1-5]')
);
CREATE INDEX compta_ecritures_piece_idx ON public.compta_ecritures_manuelles (piece_id);
CREATE INDEX compta_ecritures_operation_idx ON public.compta_ecritures_manuelles (operation_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['compta_exercices', 'compta_regles', 'compta_classements', 'compta_ecritures_manuelles'] LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "Admins lisent %s" ON public.%I FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), ''admin''::public.app_role)))', t, t);
  END LOOP;
END $$;

CREATE FUNCTION public.compta_exiger_admin() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL OR NOT public.has_role(v_user, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Comptabilité réservée aux administrateurs.' USING ERRCODE = '42501';
  END IF;
  RETURN v_user;
END $$;

CREATE FUNCTION public.compta_exercice_ajouter(p_debut date, p_fin date) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := public.compta_exiger_admin(); v_id uuid;
BEGIN
  IF p_debut IS NULL OR p_fin IS NULL OR p_fin <= p_debut OR p_fin >= p_debut + 732 THEN
    RAISE EXCEPTION 'Dates d''exercice invalides (fin après le début, 24 mois au plus).' USING ERRCODE = 'P0620';
  END IF;
  SELECT id INTO v_id FROM public.compta_exercices WHERE debut = p_debut AND fin = p_fin;
  IF FOUND THEN RETURN v_id; END IF;
  IF EXISTS (SELECT 1 FROM public.compta_exercices WHERE daterange(debut, fin, '[]') && daterange(p_debut, p_fin, '[]')) THEN
    RAISE EXCEPTION 'Cet exercice chevauche un exercice déjà enregistré.' USING ERRCODE = 'P0620';
  END IF;
  INSERT INTO public.compta_exercices (debut, fin, cree_par) VALUES (p_debut, p_fin, v_user) RETURNING id INTO v_id;
  RETURN v_id;
END $$;

-- Classement d'une opération bancaire : ventilation exacte, une seule décision active par opération, règle facultative explicite.
CREATE FUNCTION public.compta_classer(
  p_operation_id uuid, p_transaction_id uuid, p_lignes jsonb, p_date_rattachement date DEFAULT NULL,
  p_justificatif_id uuid DEFAULT NULL, p_note text DEFAULT NULL, p_regle_cle text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_user uuid := public.compta_exiger_admin();
  v_id uuid; v_regle uuid; v_montant numeric; v_total numeric; v_nb int; v_existant public.compta_classements%ROWTYPE;
BEGIN
  IF p_operation_id IS NULL OR p_transaction_id IS NULL THEN
    RAISE EXCEPTION 'Opération et identifiant de décision obligatoires.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_existant FROM public.compta_classements WHERE operation_id = p_operation_id;
  IF FOUND THEN
    IF v_existant.transaction_id = p_transaction_id THEN RETURN v_existant.id; END IF;
    RAISE EXCEPTION 'Identifiant de décision déjà utilisé pour une autre opération.' USING ERRCODE = 'P0620';
  END IF;
  SELECT montant INTO v_montant FROM public.transactions_bancaires WHERE id = p_transaction_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Opération bancaire introuvable.' USING ERRCODE = 'P0620'; END IF;
  IF v_montant IS NULL OR v_montant = 0 THEN RAISE EXCEPTION 'Une opération sans montant ne se classe pas.' USING ERRCODE = 'P0620'; END IF;
  IF p_lignes IS NULL OR jsonb_typeof(p_lignes) <> 'array' OR jsonb_array_length(p_lignes) = 0 THEN
    RAISE EXCEPTION 'Au moins une ligne de classement est obligatoire.' USING ERRCODE = 'P0620';
  END IF;
  SELECT count(*), sum((l->>'montant')::numeric) INTO v_nb, v_total FROM jsonb_array_elements(p_lignes) l
    WHERE (l->>'compte') ~ '^[1-7][0-9]{2,7}$' AND (l->>'compte') !~ '^(512|471)' AND (l->>'montant') ~ '^[0-9]+(\.[0-9]{1,2})?$' AND (l->>'montant')::numeric > 0;
  IF v_nb <> jsonb_array_length(p_lignes) THEN
    RAISE EXCEPTION 'Chaque ligne exige un compte du plan comptable (hors banque et compte d''attente) et un montant positif.' USING ERRCODE = 'P0620';
  END IF;
  IF round(v_total, 2) <> round(abs(v_montant), 2) THEN
    RAISE EXCEPTION 'La ventilation (%) doit être égale au montant de l''opération (%).', v_total, abs(v_montant) USING ERRCODE = 'P0620';
  END IF;
  IF p_justificatif_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.justificatifs WHERE id = p_justificatif_id) THEN
    RAISE EXCEPTION 'Justificatif introuvable.' USING ERRCODE = 'P0620';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('compta_classement|' || p_transaction_id::text, 0));
  IF EXISTS (SELECT 1 FROM public.compta_classements WHERE transaction_id = p_transaction_id AND annule_le IS NULL) THEN
    RAISE EXCEPTION 'Cette opération est déjà classée : annulez d''abord la décision en cours.' USING ERRCODE = 'P0620';
  END IF;
  IF p_regle_cle IS NOT NULL THEN
    IF jsonb_array_length(p_lignes) <> 1 OR length(btrim(p_regle_cle)) < 3 THEN
      RAISE EXCEPTION 'Une règle ne se crée que pour un classement sur un seul compte et un libellé d''au moins 3 caractères.' USING ERRCODE = 'P0620';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('compta_regle|' || btrim(p_regle_cle) || '|' || sign(v_montant)::text, 0));
    SELECT id INTO v_regle FROM public.compta_regles WHERE libelle_cle = btrim(p_regle_cle) AND sens = sign(v_montant)::smallint AND annule_le IS NULL;
    IF FOUND THEN
      IF (SELECT compte FROM public.compta_regles WHERE id = v_regle) <> (p_lignes->0->>'compte') THEN
        RAISE EXCEPTION 'Une autre règle active existe déjà pour ce libellé : annulez-la d''abord.' USING ERRCODE = 'P0620';
      END IF;
    ELSE
      INSERT INTO public.compta_regles (libelle_cle, sens, compte, note, cree_par)
        VALUES (btrim(p_regle_cle), sign(v_montant)::smallint, p_lignes->0->>'compte', nullif(btrim(p_note), ''), v_user) RETURNING id INTO v_regle;
    END IF;
  END IF;
  INSERT INTO public.compta_classements (operation_id, transaction_id, lignes, date_rattachement, justificatif_id, note, regle_id, cree_par)
    VALUES (p_operation_id, p_transaction_id, p_lignes, p_date_rattachement, p_justificatif_id, nullif(btrim(p_note), ''), v_regle, v_user) RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE FUNCTION public.compta_classement_annuler(p_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := public.compta_exiger_admin();
BEGIN
  UPDATE public.compta_classements SET annule_par = v_user, annule_le = now() WHERE id = p_id AND annule_le IS NULL;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.compta_regle_annuler(p_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := public.compta_exiger_admin();
BEGIN
  UPDATE public.compta_regles SET annule_par = v_user, annule_le = now() WHERE id = p_id AND annule_le IS NULL;
  RETURN FOUND;
END $$;

-- Balance d'ouverture ou écriture d'inventaire : une pièce équilibrée en partie double, sinon rien n'est enregistré.
CREATE FUNCTION public.compta_ecriture_enregistrer(p_operation_id uuid, p_type text, p_date date, p_lignes jsonb, p_piece_justificative text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := public.compta_exiger_admin(); v_piece uuid; v_nb int; v_debit numeric; v_credit numeric;
BEGIN
  IF p_operation_id IS NULL OR p_date IS NULL OR p_type NOT IN ('ouverture', 'inventaire') THEN
    RAISE EXCEPTION 'Type, date et identifiant d''écriture obligatoires.' USING ERRCODE = '22023';
  END IF;
  SELECT piece_id INTO v_piece FROM public.compta_ecritures_manuelles WHERE operation_id = p_operation_id LIMIT 1;
  IF FOUND THEN RETURN v_piece; END IF;
  IF p_lignes IS NULL OR jsonb_typeof(p_lignes) <> 'array' OR jsonb_array_length(p_lignes) < 2 THEN
    RAISE EXCEPTION 'Une écriture comporte au moins deux lignes.' USING ERRCODE = 'P0621';
  END IF;
  SELECT count(*), coalesce(sum((l->>'debit')::numeric), 0), coalesce(sum((l->>'credit')::numeric), 0) INTO v_nb, v_debit, v_credit
    FROM jsonb_array_elements(p_lignes) l
    WHERE (l->>'compte') ~ '^[1-7][0-9]{2,7}$' AND length(btrim(coalesce(l->>'libelle', ''))) > 0
      AND coalesce(l->>'debit', '0') ~ '^[0-9]+(\.[0-9]{1,2})?$' AND coalesce(l->>'credit', '0') ~ '^[0-9]+(\.[0-9]{1,2})?$'
      AND ((coalesce(l->>'debit', '0'))::numeric = 0) <> ((coalesce(l->>'credit', '0'))::numeric = 0);
  IF v_nb <> jsonb_array_length(p_lignes) THEN
    RAISE EXCEPTION 'Chaque ligne exige un compte, un libellé et un seul montant, au débit ou au crédit.' USING ERRCODE = 'P0621';
  END IF;
  IF round(v_debit, 2) <> round(v_credit, 2) THEN
    RAISE EXCEPTION 'Écriture non équilibrée : débit % ≠ crédit %.', v_debit, v_credit USING ERRCODE = 'P0621';
  END IF;
  IF p_type = 'ouverture' AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_lignes) l WHERE (l->>'compte') ~ '^[67]') THEN
    RAISE EXCEPTION 'Une balance d''ouverture ne contient que des comptes de bilan (classes 1 à 5).' USING ERRCODE = 'P0621';
  END IF;
  IF p_type = 'ouverture' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('compta_ouverture|' || p_date::text, 0));
    IF EXISTS (SELECT 1 FROM public.compta_ecritures_manuelles WHERE type = 'ouverture' AND date_ecriture = p_date AND annule_le IS NULL) THEN
      RAISE EXCEPTION 'Une balance d''ouverture existe déjà à cette date : annulez-la avant d''en saisir une autre.' USING ERRCODE = 'P0621';
    END IF;
  END IF;
  v_piece := gen_random_uuid();
  INSERT INTO public.compta_ecritures_manuelles (piece_id, operation_id, type, date_ecriture, compte, libelle, debit, credit, piece_justificative, cree_par)
    SELECT v_piece, p_operation_id, p_type, p_date, l->>'compte', btrim(l->>'libelle'), (coalesce(l->>'debit', '0'))::numeric, (coalesce(l->>'credit', '0'))::numeric,
      nullif(btrim(p_piece_justificative), ''), v_user
    FROM jsonb_array_elements(p_lignes) l;
  RETURN v_piece;
END $$;

CREATE FUNCTION public.compta_ecriture_annuler(p_piece_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := public.compta_exiger_admin();
BEGIN
  UPDATE public.compta_ecritures_manuelles SET annule_par = v_user, annule_le = now() WHERE piece_id = p_piece_id AND annule_le IS NULL;
  RETURN FOUND;
END $$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'compta_exiger_admin()', 'compta_exercice_ajouter(date, date)', 'compta_classer(uuid, uuid, jsonb, date, uuid, text, text)',
    'compta_classement_annuler(uuid)', 'compta_regle_annuler(uuid)', 'compta_ecriture_enregistrer(uuid, text, date, jsonb, text)', 'compta_ecriture_annuler(uuid)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
END $$;
