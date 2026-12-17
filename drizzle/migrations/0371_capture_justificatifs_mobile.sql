-- Capture mobile de justificatifs pour le rapprochement bancaire (17/12/2026).
-- Ajouts uniquement : deux tables, des fonctions réservées aux administrateurs.
-- Aucune transaction, aucun justificatif ni aucune catégorie existants ne sont modifiés ou supprimés ici.

CREATE TABLE public.justificatif_captures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL UNIQUE,
  sha256 text NOT NULL UNIQUE CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path text NOT NULL UNIQUE,
  ocr_path text,
  nom_fichier text NOT NULL,
  mime text NOT NULL,
  taille integer NOT NULL CHECK (taille > 0),
  cree_par uuid NOT NULL,
  justificatif_id uuid REFERENCES public.justificatifs(id) ON DELETE SET NULL,
  analyse_statut text NOT NULL DEFAULT 'en_attente' CHECK (analyse_statut IN ('en_attente','en_cours','reussie','echouee')),
  analyse_debut timestamptz,
  analyse_fin timestamptz,
  analyse_erreur text,
  analyse_modele text,
  analyse_tentatives integer NOT NULL DEFAULT 0,
  ocr_brut jsonb,
  lisibilite text,
  fournisseur text,
  date_piece date,
  montant_ttc numeric(12,2) CHECK (montant_ttc IS NULL OR montant_ttc > 0),
  montant_ht numeric(12,2) CHECK (montant_ht IS NULL OR montant_ht >= 0),
  devise text CHECK (devise IS NULL OR devise ~ '^[A-Z]{3}$'),
  sens text NOT NULL DEFAULT 'depense' CHECK (sens IN ('depense','recette')),
  tva_lignes jsonb NOT NULL DEFAULT '[]'::jsonb,
  tva_a_verifier boolean NOT NULL DEFAULT false,
  categorie_suggeree text,
  categorie text,
  banque text,
  champs_corriges text[] NOT NULL DEFAULT '{}',
  transactions_ecartees uuid[] NOT NULL DEFAULT '{}',
  derniere_association jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX justificatif_captures_created_idx ON public.justificatif_captures (created_at DESC, id);
CREATE INDEX justificatif_captures_justificatif_idx ON public.justificatif_captures (justificatif_id);

CREATE TABLE public.justificatif_capture_journal (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  capture_id uuid NOT NULL REFERENCES public.justificatif_captures(id),
  action text NOT NULL,
  acteur uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX justificatif_capture_journal_capture_idx ON public.justificatif_capture_journal (capture_id, id);

GRANT SELECT ON public.justificatif_captures, public.justificatif_capture_journal TO authenticated;
GRANT ALL ON public.justificatif_captures TO service_role;
GRANT SELECT, INSERT ON public.justificatif_capture_journal TO service_role;

ALTER TABLE public.justificatif_captures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.justificatif_capture_journal ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les captures" ON public.justificatif_captures
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins lisent le journal des captures" ON public.justificatif_capture_journal
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

-- Journal : ajout seul, pour tout le monde.
CREATE FUNCTION public.justificatif_capture_journal_immuable() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Le journal des captures ne se modifie pas et ne se supprime pas.' USING ERRCODE = 'P0590';
END $$;
CREATE TRIGGER trg_justificatif_capture_journal_immuable
  BEFORE UPDATE OR DELETE ON public.justificatif_capture_journal
  FOR EACH ROW EXECUTE FUNCTION public.justificatif_capture_journal_immuable();

-- Une capture enregistrée ne se supprime jamais.
CREATE FUNCTION public.justificatif_capture_sans_suppression() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Une capture de justificatif enregistrée ne se supprime pas.' USING ERRCODE = 'P0590';
END $$;
CREATE TRIGGER trg_justificatif_capture_sans_suppression
  BEFORE DELETE ON public.justificatif_captures
  FOR EACH ROW EXECUTE FUNCTION public.justificatif_capture_sans_suppression();

CREATE FUNCTION public.capture_justificatif_exiger_admin() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := auth.uid();
BEGIN
  IF v IS NULL OR NOT public.has_role(v, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Capture de justificatifs réservée aux administrateurs.' USING ERRCODE = '42501';
  END IF;
  RETURN v;
END $$;

CREATE FUNCTION public.capture_justificatif_normaliser(p text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT trim(regexp_replace(
    translate(lower(coalesce(p, '')),
      'àáâãäåçèéêëìíîïñòóôõöùúûüýÿœæ',
      'aaaaaaceeeeiiiinooooouuuuyyoa'),
    '[^a-z0-9]+', ' ', 'g'))
$$;

-- Le nom du fournisseur lu sur le ticket se retrouve-t-il dans le libellé bancaire ?
CREATE FUNCTION public.capture_justificatif_fournisseur_concorde(p_fournisseur text, p_libelle text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM regexp_split_to_table(public.capture_justificatif_normaliser(p_fournisseur), ' ') AS mot
    WHERE length(mot) >= 4
      AND mot NOT IN ('sarl','sasu','eurl','societe','station','service','services','france','paris','lyon',
                      'magasin','restaurant','brasserie','boulangerie','garage','hotel','cafe','auto','shop',
                      'store','market','express','city','centre','center','groupe','group','compagnie')
      AND (' ' || public.capture_justificatif_normaliser(p_libelle) || ' ') LIKE '% ' || mot || '%'
  )
$$;

CREATE FUNCTION public.capture_justificatif_transaction_liee(p_justificatif_id uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.transactions_bancaires
  WHERE p_justificatif_id IS NOT NULL AND justificatif_id = p_justificatif_id
  ORDER BY updated_at, id LIMIT 1
$$;

-- Transactions possibles pour une capture : même montant, même sens, même compte si indiqué,
-- sans justificatif, de 3 jours avant à 45 jours après la date du ticket. « forte » = date à 0–5 jours
-- et fournisseur retrouvé dans le libellé.
CREATE FUNCTION public.capture_justificatif_candidats_interne(p_capture_id uuid)
RETURNS TABLE (transaction_id uuid, date_operation date, libelle text, montant numeric, banque text,
               fournisseur_client text, statut text, ecart_jours integer, fournisseur_concorde boolean, forte boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id, t.date_operation, t.libelle, t.montant, t.banque, t.fournisseur_client, t.statut,
         (t.date_operation - c.date_piece),
         public.capture_justificatif_fournisseur_concorde(c.fournisseur, t.libelle || ' ' || coalesce(t.fournisseur_client, '')),
         ((t.date_operation - c.date_piece) BETWEEN 0 AND 5
          AND t.statut IS DISTINCT FROM 'ignore'
          AND public.capture_justificatif_fournisseur_concorde(c.fournisseur, t.libelle || ' ' || coalesce(t.fournisseur_client, '')))
  FROM public.justificatif_captures c
  JOIN public.transactions_bancaires t
    ON t.justificatif_id IS NULL
   AND abs(t.montant) = c.montant_ttc
   AND ((c.sens = 'depense' AND t.montant < 0) OR (c.sens = 'recette' AND t.montant > 0))
   AND (c.banque IS NULL OR t.banque = c.banque)
   AND t.date_operation BETWEEN c.date_piece - 3 AND c.date_piece + 45
   AND NOT (t.id = ANY (c.transactions_ecartees))
  WHERE c.id = p_capture_id
    AND c.devise = 'EUR' AND c.montant_ttc IS NOT NULL AND c.date_piece IS NOT NULL
  ORDER BY abs(t.date_operation - c.date_piece), t.date_operation, t.id
$$;

CREATE FUNCTION public.capture_justificatif_journaliser(p_capture_id uuid, p_action text, p_details jsonb) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.justificatif_capture_journal (capture_id, action, acteur, details)
  VALUES (p_capture_id, p_action, auth.uid(), coalesce(p_details, '{}'::jsonb))
$$;

-- Recopie les informations lues sur la fiche justificatif créée par la capture (jamais une autre fiche).
CREATE FUNCTION public.capture_justificatif_reporter_fiche(p_capture_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.justificatifs j
  SET montant_ttc = c.montant_ttc, date_operation = c.date_piece, fournisseur = c.fournisseur,
      categorie = coalesce(c.categorie, c.categorie_suggeree)
  FROM public.justificatif_captures c
  WHERE c.id = p_capture_id AND j.id = c.justificatif_id
$$;

CREATE FUNCTION public.capture_justificatif_creer(
  p_operation_id uuid, p_sha256 text, p_storage_path text, p_ocr_path text, p_url text,
  p_nom_fichier text, p_mime text, p_taille integer, p_banque text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_admin uuid := public.capture_justificatif_exiger_admin();
  v_id uuid; v_just uuid;
BEGIN
  IF p_operation_id IS NULL THEN RAISE EXCEPTION 'Identifiant d''opération manquant.' USING ERRCODE = '22023'; END IF;
  SELECT id INTO v_id FROM public.justificatif_captures WHERE operation_id = p_operation_id;
  IF v_id IS NOT NULL THEN RETURN jsonb_build_object('capture_id', v_id, 'rejoue', true, 'doublon', false); END IF;

  IF p_sha256 IS NULL OR p_sha256 !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Empreinte du fichier invalide.' USING ERRCODE = '22023'; END IF;
  -- Deux envois simultanés du même fichier : un seul passe.
  PERFORM pg_advisory_xact_lock(hashtextextended('capture_justificatif:' || p_sha256, 0));
  SELECT id INTO v_id FROM public.justificatif_captures WHERE sha256 = p_sha256;
  IF v_id IS NOT NULL THEN
    PERFORM public.capture_justificatif_journaliser(v_id, 'doublon_refuse',
      jsonb_build_object('operation_id', p_operation_id, 'nom_fichier', left(p_nom_fichier, 200)));
    RETURN jsonb_build_object('capture_id', v_id, 'rejoue', false, 'doublon', true);
  END IF;

  IF p_mime NOT IN ('image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf') THEN
    RAISE EXCEPTION 'Format de fichier non accepté.' USING ERRCODE = '22023'; END IF;
  IF p_taille IS NULL OR p_taille < 1 OR p_taille > 15728640 THEN
    RAISE EXCEPTION 'Fichier vide ou de plus de 15 Mo.' USING ERRCODE = '22023'; END IF;
  IF p_storage_path IS NULL OR p_storage_path !~ ('^captures/' || p_sha256 || '\.(jpg|png|webp|heic|pdf)$') THEN
    RAISE EXCEPTION 'Emplacement du fichier invalide.' USING ERRCODE = '22023'; END IF;
  IF p_ocr_path IS NOT NULL AND p_ocr_path <> 'captures/' || p_sha256 || '_lecture.jpg' THEN
    RAISE EXCEPTION 'Emplacement de la copie de lecture invalide.' USING ERRCODE = '22023'; END IF;
  IF p_url IS NULL OR p_url !~ '^https://[^[:space:]]+/storage/v1/object/sign/justificatifs/captures/' THEN
    RAISE EXCEPTION 'Lien du fichier invalide.' USING ERRCODE = '22023'; END IF;
  IF nullif(trim(coalesce(p_nom_fichier, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Nom de fichier manquant.' USING ERRCODE = '22023'; END IF;
  IF p_banque IS NOT NULL AND length(p_banque) > 80 THEN
    RAISE EXCEPTION 'Compte invalide.' USING ERRCODE = '22023'; END IF;
  -- Le fichier doit réellement être dans le stockage privé avant tout enregistrement.
  IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'justificatifs' AND name = p_storage_path) THEN
    RAISE EXCEPTION 'Fichier introuvable dans le stockage : il n''a pas été enregistré.' USING ERRCODE = 'P0591'; END IF;
  IF p_ocr_path IS NOT NULL AND NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'justificatifs' AND name = p_ocr_path) THEN
    p_ocr_path := NULL;
  END IF;

  INSERT INTO public.justificatifs (nom_fichier, url, statut, description)
  VALUES (left(trim(p_nom_fichier), 200), p_url, 'a_traiter', 'Capture mobile')
  RETURNING id INTO v_just;

  INSERT INTO public.justificatif_captures (operation_id, sha256, storage_path, ocr_path, nom_fichier, mime, taille, cree_par, justificatif_id, banque)
  VALUES (p_operation_id, p_sha256, p_storage_path, p_ocr_path, left(trim(p_nom_fichier), 200), p_mime, p_taille, v_admin, v_just, nullif(trim(p_banque), ''))
  RETURNING id INTO v_id;

  PERFORM public.capture_justificatif_journaliser(v_id, 'capture_enregistree',
    jsonb_build_object('operation_id', p_operation_id, 'sha256', p_sha256, 'taille', p_taille, 'mime', p_mime, 'justificatif_id', v_just));
  RETURN jsonb_build_object('capture_id', v_id, 'rejoue', false, 'doublon', false);
END $$;

-- Réserve une lecture automatique : une seule à la fois, cinq au plus par ticket.
CREATE FUNCTION public.capture_justificatif_reserver_analyse(p_capture_id uuid, p_forcer boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.justificatif_captures;
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  SELECT * INTO c FROM public.justificatif_captures WHERE id = p_capture_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Capture introuvable.' USING ERRCODE = 'P0002'; END IF;
  IF c.analyse_tentatives >= 5 THEN
    RETURN jsonb_build_object('reservee', false, 'raison', 'limite', 'analyse_statut', c.analyse_statut); END IF;
  IF c.analyse_statut = 'en_cours' AND NOT (p_forcer AND c.analyse_debut < now() - interval '10 minutes') THEN
    RETURN jsonb_build_object('reservee', false, 'raison', 'en_cours', 'analyse_statut', c.analyse_statut); END IF;
  IF c.analyse_statut = 'reussie' AND (NOT p_forcer OR public.capture_justificatif_transaction_liee(c.justificatif_id) IS NOT NULL) THEN
    RETURN jsonb_build_object('reservee', false, 'raison', 'deja_lue', 'analyse_statut', c.analyse_statut); END IF;
  UPDATE public.justificatif_captures
  SET analyse_statut = 'en_cours', analyse_debut = now(), analyse_fin = NULL, analyse_erreur = NULL,
      analyse_tentatives = analyse_tentatives + 1, updated_at = now()
  WHERE id = p_capture_id;
  PERFORM public.capture_justificatif_journaliser(p_capture_id, 'analyse_demarree',
    jsonb_build_object('tentative', c.analyse_tentatives + 1, 'forcee', p_forcer));
  RETURN jsonb_build_object('reservee', true, 'tentative', c.analyse_tentatives + 1);
END $$;

CREATE FUNCTION public.capture_justificatif_nombre(p jsonb, p_cle text) RETURNS numeric
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN jsonb_typeof(p -> p_cle) = 'number' THEN round((p ->> p_cle)::numeric, 2) END
$$;

-- Enregistre le résultat de la lecture. Une valeur corrigée à la main n'est jamais écrasée.
CREATE FUNCTION public.capture_justificatif_enregistrer_analyse(p_capture_id uuid, p_resultat jsonb, p_modele text, p_erreur text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.justificatif_captures; r jsonb := coalesce(p_resultat, '{}'::jsonb);
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  SELECT * INTO c FROM public.justificatif_captures WHERE id = p_capture_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Capture introuvable.' USING ERRCODE = 'P0002'; END IF;
  IF c.analyse_statut <> 'en_cours' THEN
    RAISE EXCEPTION 'Aucune lecture en cours pour cette capture.' USING ERRCODE = 'P0592'; END IF;

  IF p_erreur IS NOT NULL THEN
    UPDATE public.justificatif_captures
    SET analyse_statut = 'echouee', analyse_fin = now(), analyse_erreur = left(p_erreur, 500), analyse_modele = p_modele, updated_at = now()
    WHERE id = p_capture_id;
    PERFORM public.capture_justificatif_journaliser(p_capture_id, 'analyse_echouee', jsonb_build_object('erreur', left(p_erreur, 500), 'modele', p_modele));
    RETURN jsonb_build_object('analyse_statut', 'echouee');
  END IF;

  IF jsonb_typeof(coalesce(r -> 'tva_lignes', '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'Lignes de TVA invalides.' USING ERRCODE = '22023'; END IF;

  UPDATE public.justificatif_captures SET
    analyse_statut = 'reussie', analyse_fin = now(), analyse_erreur = NULL, analyse_modele = p_modele,
    ocr_brut = r, lisibilite = nullif(r ->> 'lisibilite', ''),
    fournisseur = CASE WHEN 'fournisseur' = ANY (champs_corriges) THEN fournisseur ELSE nullif(left(trim(r ->> 'fournisseur'), 120), '') END,
    date_piece = CASE WHEN 'date_piece' = ANY (champs_corriges) THEN date_piece
                      WHEN (r ->> 'date_piece') ~ '^\d{4}-\d{2}-\d{2}$' THEN (r ->> 'date_piece')::date END,
    montant_ttc = CASE WHEN 'montant_ttc' = ANY (champs_corriges) THEN montant_ttc
                       WHEN public.capture_justificatif_nombre(r, 'montant_ttc') > 0 THEN public.capture_justificatif_nombre(r, 'montant_ttc') END,
    montant_ht = CASE WHEN 'montant_ht' = ANY (champs_corriges) THEN montant_ht
                      WHEN public.capture_justificatif_nombre(r, 'montant_ht') >= 0 THEN public.capture_justificatif_nombre(r, 'montant_ht') END,
    devise = CASE WHEN 'devise' = ANY (champs_corriges) THEN devise
                  WHEN upper(r ->> 'devise') ~ '^[A-Z]{3}$' THEN upper(r ->> 'devise') END,
    sens = CASE WHEN 'sens' = ANY (champs_corriges) THEN sens WHEN r ->> 'sens' = 'recette' THEN 'recette' ELSE 'depense' END,
    tva_lignes = CASE WHEN 'tva_lignes' = ANY (champs_corriges) THEN tva_lignes ELSE coalesce(r -> 'tva_lignes', '[]'::jsonb) END,
    tva_a_verifier = coalesce((r ->> 'tva_a_verifier')::boolean, false),
    categorie_suggeree = nullif(left(r ->> 'categorie', 60), ''),
    updated_at = now()
  WHERE id = p_capture_id;

  PERFORM public.capture_justificatif_reporter_fiche(p_capture_id);
  PERFORM public.capture_justificatif_journaliser(p_capture_id, 'analyse_enregistree', jsonb_build_object('modele', p_modele, 'resultat', r));
  RETURN jsonb_build_object('analyse_statut', 'reussie');
END $$;

-- Association : jamais sur une transaction qui a déjà un justificatif, jamais deux fois le même ticket.
CREATE FUNCTION public.capture_justificatif_associer_interne(p_capture_id uuid, p_transaction_id uuid, p_mode text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.justificatif_captures; t public.transactions_bancaires; v_liee uuid;
BEGIN
  SELECT * INTO c FROM public.justificatif_captures WHERE id = p_capture_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Capture introuvable.' USING ERRCODE = 'P0002'; END IF;
  IF c.justificatif_id IS NULL THEN
    RAISE EXCEPTION 'La fiche justificatif de cette capture n''existe plus.' USING ERRCODE = 'P0593'; END IF;
  SELECT * INTO t FROM public.transactions_bancaires WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction introuvable.' USING ERRCODE = 'P0002'; END IF;
  v_liee := public.capture_justificatif_transaction_liee(c.justificatif_id);
  IF v_liee = p_transaction_id THEN
    RETURN jsonb_build_object('associe', true, 'rejoue', true, 'transaction_id', p_transaction_id); END IF;
  IF v_liee IS NOT NULL THEN
    RAISE EXCEPTION 'Ce justificatif est déjà associé à une autre transaction.' USING ERRCODE = 'P0593'; END IF;
  IF t.justificatif_id IS NOT NULL THEN
    RAISE EXCEPTION 'Cette transaction a déjà un justificatif : il n''est pas remplacé.' USING ERRCODE = 'P0593'; END IF;

  UPDATE public.transactions_bancaires SET justificatif_id = c.justificatif_id, statut = 'justifie' WHERE id = p_transaction_id;
  UPDATE public.justificatifs SET statut = 'traite' WHERE id = c.justificatif_id;
  UPDATE public.justificatif_captures
  SET derniere_association = jsonb_build_object('transaction_id', p_transaction_id, 'mode', p_mode, 'statut_precedent', t.statut, 'le', now()),
      updated_at = now()
  WHERE id = p_capture_id;
  PERFORM public.capture_justificatif_journaliser(p_capture_id, 'association_' || p_mode,
    jsonb_build_object('transaction_id', p_transaction_id, 'statut_precedent', t.statut, 'date_operation', t.date_operation,
                       'montant', t.montant, 'libelle', t.libelle, 'banque', t.banque));
  RETURN jsonb_build_object('associe', true, 'rejoue', false, 'transaction_id', p_transaction_id, 'mode', p_mode);
END $$;

-- Rapprochement automatique : seulement une correspondance unique et forte, sinon rien n'est associé.
CREATE FUNCTION public.capture_justificatif_rapprocher_interne(p_capture_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.justificatif_captures; v_total int; v_fortes int; v_fenetre int; v_tx uuid; v_rivales int;
BEGIN
  SELECT * INTO c FROM public.justificatif_captures WHERE id = p_capture_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Capture introuvable.' USING ERRCODE = 'P0002'; END IF;
  IF public.capture_justificatif_transaction_liee(c.justificatif_id) IS NOT NULL THEN
    RETURN jsonb_build_object('resultat', 'deja_associe'); END IF;
  IF c.analyse_statut <> 'reussie' THEN RETURN jsonb_build_object('resultat', 'manuel', 'raison', 'lecture_absente'); END IF;
  IF c.montant_ttc IS NULL OR c.date_piece IS NULL OR c.fournisseur IS NULL OR c.devise IS NULL THEN
    RETURN jsonb_build_object('resultat', 'manuel', 'raison', 'informations_incompletes'); END IF;
  IF c.devise <> 'EUR' THEN RETURN jsonb_build_object('resultat', 'manuel', 'raison', 'devise_etrangere'); END IF;

  SELECT count(*), count(*) FILTER (WHERE k.forte), count(*) FILTER (WHERE k.ecart_jours BETWEEN 0 AND 5),
         (array_agg(k.transaction_id) FILTER (WHERE k.forte))[1]
  INTO v_total, v_fortes, v_fenetre, v_tx
  FROM public.capture_justificatif_candidats_interne(p_capture_id) k;
  IF v_total = 0 THEN RETURN jsonb_build_object('resultat', 'en_attente', 'raison', 'transaction_absente'); END IF;
  IF v_fortes <> 1 OR v_fenetre <> 1 THEN
    RETURN jsonb_build_object('resultat', 'manuel', 'raison', CASE WHEN v_fortes = 0 THEN 'correspondance_faible' ELSE 'plusieurs_transactions' END, 'candidats', v_total); END IF;

  -- Un autre ticket semblable non associé pourrait viser la même transaction : on ne choisit pas à sa place.
  SELECT count(*) INTO v_rivales FROM public.justificatif_captures o
  WHERE o.id <> c.id AND o.montant_ttc = c.montant_ttc AND o.sens = c.sens
    AND abs(o.date_piece - c.date_piece) <= 5
    AND (o.banque IS NULL OR o.banque = (SELECT t.banque FROM public.transactions_bancaires t WHERE t.id = v_tx))
    AND NOT (v_tx = ANY (o.transactions_ecartees))
    AND public.capture_justificatif_transaction_liee(o.justificatif_id) IS NULL;
  IF v_rivales > 0 THEN RETURN jsonb_build_object('resultat', 'manuel', 'raison', 'plusieurs_tickets', 'candidats', v_total); END IF;

  PERFORM public.capture_justificatif_associer_interne(p_capture_id, v_tx, 'auto');
  RETURN jsonb_build_object('resultat', 'associe', 'transaction_id', v_tx);
END $$;

CREATE FUNCTION public.capture_justificatif_rapprocher_auto(p_capture_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  RETURN public.capture_justificatif_rapprocher_interne(p_capture_id);
END $$;

CREATE FUNCTION public.capture_justificatif_associer(p_capture_id uuid, p_transaction_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  RETURN public.capture_justificatif_associer_interne(p_capture_id, p_transaction_id, 'manuelle');
END $$;

CREATE FUNCTION public.capture_justificatif_candidats(p_capture_id uuid)
RETURNS TABLE (transaction_id uuid, date_operation date, libelle text, montant numeric, banque text,
               fournisseur_client text, statut text, ecart_jours integer, fournisseur_concorde boolean, forte boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  RETURN QUERY SELECT * FROM public.capture_justificatif_candidats_interne(p_capture_id);
END $$;

-- Annulation : la transaction retrouve son état d'avant, le ticket reste enregistré
-- et cette transaction ne lui sera plus proposée automatiquement.
CREATE FUNCTION public.capture_justificatif_annuler_association(p_capture_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.justificatif_captures; t public.transactions_bancaires; v_tx uuid; v_statut text;
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  SELECT * INTO c FROM public.justificatif_captures WHERE id = p_capture_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Capture introuvable.' USING ERRCODE = 'P0002'; END IF;
  v_tx := public.capture_justificatif_transaction_liee(c.justificatif_id);
  IF v_tx IS NULL THEN RETURN jsonb_build_object('annulee', false, 'raison', 'aucune_association'); END IF;
  SELECT * INTO t FROM public.transactions_bancaires WHERE id = v_tx FOR UPDATE;
  IF t.justificatif_id IS DISTINCT FROM c.justificatif_id THEN
    RETURN jsonb_build_object('annulee', false, 'raison', 'aucune_association'); END IF;
  v_statut := CASE
    WHEN t.statut <> 'justifie' THEN t.statut
    WHEN c.derniere_association ->> 'transaction_id' = v_tx::text THEN coalesce(c.derniere_association ->> 'statut_precedent', 'non_justifie')
    ELSE 'non_justifie' END;
  UPDATE public.transactions_bancaires SET justificatif_id = NULL, statut = v_statut WHERE id = v_tx;
  UPDATE public.justificatifs SET statut = 'a_traiter' WHERE id = c.justificatif_id;
  UPDATE public.justificatif_captures
  SET transactions_ecartees = array_append(array_remove(transactions_ecartees, v_tx), v_tx), derniere_association = NULL, updated_at = now()
  WHERE id = p_capture_id;
  PERFORM public.capture_justificatif_journaliser(p_capture_id, 'association_annulee',
    jsonb_build_object('transaction_id', v_tx, 'statut_retabli', v_statut, 'association', c.derniere_association));
  RETURN jsonb_build_object('annulee', true, 'transaction_id', v_tx, 'statut_retabli', v_statut);
END $$;

-- Correction manuelle des informations lues (refusée tant que le ticket est associé).
CREATE FUNCTION public.capture_justificatif_corriger(p_capture_id uuid, p_champs jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.justificatif_captures; k text; v_avant jsonb;
  v_permis text[] := ARRAY['fournisseur','date_piece','montant_ttc','montant_ht','devise','sens','categorie','banque','tva_lignes'];
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  IF p_champs IS NULL OR jsonb_typeof(p_champs) <> 'object' OR p_champs = '{}'::jsonb THEN
    RAISE EXCEPTION 'Aucune correction fournie.' USING ERRCODE = '22023'; END IF;
  FOR k IN SELECT jsonb_object_keys(p_champs) LOOP
    IF NOT (k = ANY (v_permis)) THEN RAISE EXCEPTION 'Champ non modifiable : %', k USING ERRCODE = '22023'; END IF;
  END LOOP;
  SELECT * INTO c FROM public.justificatif_captures WHERE id = p_capture_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Capture introuvable.' USING ERRCODE = 'P0002'; END IF;
  IF public.capture_justificatif_transaction_liee(c.justificatif_id) IS NOT NULL THEN
    RAISE EXCEPTION 'Ticket déjà associé : annulez l''association avant de le corriger.' USING ERRCODE = 'P0593'; END IF;
  IF p_champs ? 'tva_lignes' AND jsonb_typeof(p_champs -> 'tva_lignes') <> 'array' THEN
    RAISE EXCEPTION 'Lignes de TVA invalides.' USING ERRCODE = '22023'; END IF;
  IF p_champs ? 'sens' AND (p_champs ->> 'sens') NOT IN ('depense','recette') THEN
    RAISE EXCEPTION 'Sens invalide.' USING ERRCODE = '22023'; END IF;
  v_avant := jsonb_build_object('fournisseur', c.fournisseur, 'date_piece', c.date_piece, 'montant_ttc', c.montant_ttc,
    'montant_ht', c.montant_ht, 'devise', c.devise, 'sens', c.sens, 'categorie', c.categorie, 'banque', c.banque, 'tva_lignes', c.tva_lignes);

  UPDATE public.justificatif_captures SET
    fournisseur = CASE WHEN p_champs ? 'fournisseur' THEN nullif(left(trim(p_champs ->> 'fournisseur'), 120), '') ELSE fournisseur END,
    date_piece = CASE WHEN p_champs ? 'date_piece' THEN nullif(p_champs ->> 'date_piece', '')::date ELSE date_piece END,
    montant_ttc = CASE WHEN p_champs ? 'montant_ttc' THEN round(nullif(p_champs ->> 'montant_ttc', '')::numeric, 2) ELSE montant_ttc END,
    montant_ht = CASE WHEN p_champs ? 'montant_ht' THEN round(nullif(p_champs ->> 'montant_ht', '')::numeric, 2) ELSE montant_ht END,
    devise = CASE WHEN p_champs ? 'devise' THEN upper(nullif(trim(p_champs ->> 'devise'), '')) ELSE devise END,
    sens = CASE WHEN p_champs ? 'sens' THEN p_champs ->> 'sens' ELSE sens END,
    categorie = CASE WHEN p_champs ? 'categorie' THEN nullif(left(p_champs ->> 'categorie', 60), '') ELSE categorie END,
    banque = CASE WHEN p_champs ? 'banque' THEN nullif(left(trim(p_champs ->> 'banque'), 80), '') ELSE banque END,
    tva_lignes = CASE WHEN p_champs ? 'tva_lignes' THEN p_champs -> 'tva_lignes' ELSE tva_lignes END,
    tva_a_verifier = CASE WHEN p_champs ?| ARRAY['tva_lignes','montant_ht','montant_ttc'] THEN false ELSE tva_a_verifier END,
    champs_corriges = (SELECT array_agg(DISTINCT x) FROM unnest(champs_corriges || ARRAY(SELECT jsonb_object_keys(p_champs))) x),
    updated_at = now()
  WHERE id = p_capture_id;
  PERFORM public.capture_justificatif_reporter_fiche(p_capture_id);
  PERFORM public.capture_justificatif_journaliser(p_capture_id, 'correction_manuelle', jsonb_build_object('avant', v_avant, 'apres', p_champs));
  RETURN jsonb_build_object('corrige', true);
END $$;

-- Nouvelle recherche pour tous les tickets en attente (après un import ou une synchronisation bancaire).
CREATE FUNCTION public.capture_justificatifs_relancer() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v jsonb; v_examines int := 0; v_associes int := 0;
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  FOR r IN
    SELECT c.id FROM public.justificatif_captures c
    WHERE c.analyse_statut = 'reussie' AND c.justificatif_id IS NOT NULL
      AND public.capture_justificatif_transaction_liee(c.justificatif_id) IS NULL
    ORDER BY c.created_at, c.id LIMIT 300
  LOOP
    v := public.capture_justificatif_rapprocher_interne(r.id);
    v_examines := v_examines + 1;
    IF v ->> 'resultat' = 'associe' THEN v_associes := v_associes + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('examines', v_examines, 'associes', v_associes);
END $$;

-- Liste pour l'écran : chaque ticket avec la transaction réellement associée (lue dans la base, pas supposée).
CREATE FUNCTION public.capture_justificatifs_liste(p_limite integer DEFAULT 30, p_avant timestamptz DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.capture_justificatif_exiger_admin();
  RETURN coalesce((
    SELECT jsonb_agg(x.ligne ORDER BY x.created_at DESC, x.id DESC) FROM (
      SELECT c.created_at, c.id,
        (to_jsonb(c) - 'ocr_brut' - 'operation_id')
        || jsonb_build_object(
          'transaction', (SELECT jsonb_build_object('id', t.id, 'date_operation', t.date_operation, 'libelle', t.libelle,
                                 'montant', t.montant, 'banque', t.banque, 'statut', t.statut)
                          FROM public.transactions_bancaires t WHERE t.id = public.capture_justificatif_transaction_liee(c.justificatif_id)),
          'nb_candidats', (SELECT count(*) FROM public.capture_justificatif_candidats_interne(c.id))) AS ligne
      FROM public.justificatif_captures c
      WHERE p_avant IS NULL OR c.created_at < p_avant
      ORDER BY c.created_at DESC, c.id DESC
      LIMIT least(greatest(coalesce(p_limite, 30), 1), 100)
    ) x), '[]'::jsonb);
END $$;

REVOKE ALL ON FUNCTION
  public.capture_justificatif_exiger_admin(), public.capture_justificatif_transaction_liee(uuid),
  public.capture_justificatif_candidats_interne(uuid), public.capture_justificatif_journaliser(uuid, text, jsonb),
  public.capture_justificatif_reporter_fiche(uuid), public.capture_justificatif_associer_interne(uuid, uuid, text),
  public.capture_justificatif_rapprocher_interne(uuid),
  public.capture_justificatif_creer(uuid, text, text, text, text, text, text, integer, text),
  public.capture_justificatif_reserver_analyse(uuid, boolean),
  public.capture_justificatif_enregistrer_analyse(uuid, jsonb, text, text),
  public.capture_justificatif_rapprocher_auto(uuid), public.capture_justificatif_associer(uuid, uuid),
  public.capture_justificatif_candidats(uuid), public.capture_justificatif_annuler_association(uuid),
  public.capture_justificatif_corriger(uuid, jsonb), public.capture_justificatifs_relancer(),
  public.capture_justificatifs_liste(integer, timestamptz)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.capture_justificatif_creer(uuid, text, text, text, text, text, text, integer, text),
  public.capture_justificatif_reserver_analyse(uuid, boolean),
  public.capture_justificatif_enregistrer_analyse(uuid, jsonb, text, text),
  public.capture_justificatif_rapprocher_auto(uuid), public.capture_justificatif_associer(uuid, uuid),
  public.capture_justificatif_candidats(uuid), public.capture_justificatif_annuler_association(uuid),
  public.capture_justificatif_corriger(uuid, jsonb), public.capture_justificatifs_relancer(),
  public.capture_justificatifs_liste(integer, timestamptz)
TO authenticated;
