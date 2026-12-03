
ALTER TABLE public.qualiopi_preuves
  ADD COLUMN IF NOT EXISTS collecte_regle text,
  ADD COLUMN IF NOT EXISTS collecte_empreinte text,
  ADD COLUMN IF NOT EXISTS date_evenement timestamptz,
  ADD COLUMN IF NOT EXISTS collectee_le timestamptz;
CREATE INDEX IF NOT EXISTS qualiopi_preuves_source_idx ON public.qualiopi_preuves (source_table, source_id);
CREATE INDEX IF NOT EXISTS qualiopi_preuves_collecte_idx ON public.qualiopi_preuves (collecte_regle, collectee_le DESC);

CREATE TABLE public.qualiopi_collecte_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  cle text NOT NULL DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  retention_journal_jours int NOT NULL DEFAULT 1095 CHECK (retention_journal_jours >= 365),
  lot_max int NOT NULL DEFAULT 300 CHECK (lot_max BETWEEN 10 AND 2000)
);
GRANT ALL ON public.qualiopi_collecte_config TO service_role;
ALTER TABLE public.qualiopi_collecte_config ENABLE ROW LEVEL SECURITY;
INSERT INTO public.qualiopi_collecte_config (id) VALUES (1);

CREATE TABLE public.qualiopi_collecte_regles (
  code text PRIMARY KEY,
  libelle text NOT NULL,
  indicateurs int[] NOT NULL,
  source_table text NOT NULL,
  actif boolean NOT NULL DEFAULT true,
  sensible boolean NOT NULL DEFAULT false,
  description text,
  curseur timestamptz,
  derniere_execution timestamptz,
  derniere_erreur text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.qualiopi_collecte_regles TO authenticated;
GRANT ALL ON public.qualiopi_collecte_regles TO service_role;
ALTER TABLE public.qualiopi_collecte_regles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les règles de collecte" ON public.qualiopi_collecte_regles FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

INSERT INTO public.qualiopi_collecte_regles (code, libelle, indicateurs, source_table, sensible, description) VALUES
 ('site_version', 'Version déployée du site public', '{1,2,3}', 'site_public', false, 'Archive datée de la page servie et de son code applicatif quand il change. Ce n''est pas une capture visuelle.'),
 ('analyse_besoin', 'Analyses du besoin et décisions d''admission', '{4}', 'apprenant_documents_completes', true, 'Référence au formulaire remis ; les réponses personnelles ne sont pas copiées.'),
 ('positionnement', 'Tests de positionnement', '{8}', 'apprenant_documents_completes', true, 'Référence au test remis ; réponses non copiées.'),
 ('convocations', 'Convocations envoyées', '{9}', 'emails', false, 'Courriel envoyé enregistré dans le CRM (objet, date, destinataire).'),
 ('emargements_jour', 'Émargements signés par journée', '{9}', 'emargements_fc', false, 'Décompte des signatures réelles non masquées d''une journée ; signatures non copiées.'),
 ('adaptations', 'Adaptations mises en œuvre', '{10}', 'qualiopi_adaptations', true, 'Seulement les adaptations dont la mise en œuvre est confirmée ; besoin non copié.'),
 ('evaluations', 'Évaluations des acquis', '{11}', 'apprenant_documents_completes', true, 'Référence à l''évaluation remise.'),
 ('relances', 'Relances envoyées (assiduité, abandon)', '{12}', 'emails', false, 'Courriels de relance/rappel envoyés.'),
 ('formateurs_signatures', 'Engagements signés des intervenants', '{21,22}', 'intervenant_signature_preuves', false, 'PDF signé et empreinte enregistrés à la signature.'),
 ('formateurs_documents', 'Documents des intervenants/sous-traitants', '{21,22,27}', 'fournisseur_documents', false, 'Original conservé dans le dossier fournisseur.'),
 ('soustraitance_factures', 'Factures de sous-traitance', '{27}', 'fournisseur_factures', false, 'Facture enregistrée dans le dossier fournisseur.'),
 ('soustraitance_contrats', 'Contrats de sous-traitance signés', '{27}', 'contrats_fournisseurs', false, 'Contrat signé électroniquement.'),
 ('satisfaction_envois', 'Enquêtes de satisfaction envoyées', '{30}', 'enquete_satisfaction_envois', false, 'Envoi réellement confirmé par le serveur.'),
 ('satisfaction_reponses', 'Réponses aux enquêtes de satisfaction', '{30}', 'apprenant_documents_completes', false, 'Réponse remise ; contenu non copié.'),
 ('reclamations', 'Réclamations et signalements', '{31,32}', 'signalements_apprenants', false, 'Réclamation tracée et son statut.'),
 ('reclamations_suivi', 'Réponses et suites données aux réclamations', '{31,32}', 'signalements_suivi', false, 'Étape de suivi enregistrée (réponse, action corrective).');

CREATE TABLE public.qualiopi_collecte_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  declencheur text NOT NULL CHECK (declencheur IN ('cron','manuel','test')),
  debut timestamptz NOT NULL DEFAULT now(),
  fin timestamptz,
  statut text NOT NULL DEFAULT 'en_cours' CHECK (statut IN ('en_cours','termine','termine_avec_erreurs','interrompu','echec')),
  compteurs jsonb NOT NULL DEFAULT '{}'::jsonb,
  erreur text
);
CREATE INDEX ON public.qualiopi_collecte_executions (debut DESC);
GRANT SELECT ON public.qualiopi_collecte_executions TO authenticated;
GRANT ALL ON public.qualiopi_collecte_executions TO service_role;
ALTER TABLE public.qualiopi_collecte_executions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les exécutions" ON public.qualiopi_collecte_executions FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.qualiopi_collecte_empreintes (
  regle text NOT NULL REFERENCES public.qualiopi_collecte_regles(code),
  source_id text NOT NULL,
  version_hash text NOT NULL,
  preuve_id uuid REFERENCES public.qualiopi_preuves(id) ON DELETE SET NULL,
  origine text NOT NULL CHECK (origine IN ('auto','manuelle_existante')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (regle, source_id, version_hash)
);
CREATE INDEX ON public.qualiopi_collecte_empreintes (preuve_id);
GRANT SELECT ON public.qualiopi_collecte_empreintes TO authenticated;
GRANT ALL ON public.qualiopi_collecte_empreintes TO service_role;
ALTER TABLE public.qualiopi_collecte_empreintes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent les empreintes" ON public.qualiopi_collecte_empreintes FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.qualiopi_collecte_file (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  regle text NOT NULL REFERENCES public.qualiopi_collecte_regles(code),
  source_id text NOT NULL,
  statut text NOT NULL DEFAULT 'a_traiter' CHECK (statut IN ('a_traiter','traite','echec','ignore')),
  tentatives int NOT NULL DEFAULT 0,
  derniere_erreur text,
  cree_le timestamptz NOT NULL DEFAULT now(),
  traite_le timestamptz
);
CREATE UNIQUE INDEX qualiopi_collecte_file_unique_attente ON public.qualiopi_collecte_file (regle, source_id) WHERE statut IN ('a_traiter','echec');
CREATE INDEX ON public.qualiopi_collecte_file (statut, cree_le);
GRANT SELECT ON public.qualiopi_collecte_file TO authenticated;
GRANT ALL ON public.qualiopi_collecte_file TO service_role;
ALTER TABLE public.qualiopi_collecte_file ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent la file" ON public.qualiopi_collecte_file FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.qualiopi_collecte_journal (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  execution_id uuid REFERENCES public.qualiopi_collecte_executions(id) ON DELETE SET NULL,
  regle text,
  source_id text,
  action text NOT NULL CHECK (action IN ('cree','nouvelle_version','deja_present','deja_present_manuel','echec','source_inaccessible','ignore','alerte')),
  preuve_id uuid,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.qualiopi_collecte_journal (created_at DESC);
CREATE INDEX ON public.qualiopi_collecte_journal (execution_id);
GRANT SELECT ON public.qualiopi_collecte_journal TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.qualiopi_collecte_journal TO service_role;
ALTER TABLE public.qualiopi_collecte_journal ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins lisent le journal de collecte" ON public.qualiopi_collecte_journal FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.qualiopi_collecte_journal_garde()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN RAISE EXCEPTION 'journal de collecte non modifiable'; END IF;
  IF current_setting('qualiopi.purge_journal', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'suppression réservée à la purge de rétention';
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER trg_qualiopi_collecte_journal_garde BEFORE UPDATE OR DELETE ON public.qualiopi_collecte_journal
  FOR EACH ROW EXECUTE FUNCTION public.qualiopi_collecte_journal_garde();

-- Mise en file sur événement métier : ne bloque jamais l'écriture CRM.
CREATE OR REPLACE FUNCTION public.qualiopi_collecte_enfiler()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_regle text;
BEGIN
  BEGIN
    FOREACH v_regle IN ARRAY TG_ARGV LOOP
      INSERT INTO public.qualiopi_collecte_file (regle, source_id)
      SELECT v_regle, NEW.id::text WHERE EXISTS (SELECT 1 FROM public.qualiopi_collecte_regles WHERE code = v_regle AND actif)
      ON CONFLICT DO NOTHING;
    END LOOP;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.qualiopi_collecte_enfiler() FROM public, anon, authenticated;

CREATE TRIGGER trg_zz_qualiopi_collecte AFTER INSERT OR UPDATE OF completed_at ON public.apprenant_documents_completes
  FOR EACH ROW WHEN (NEW.completed_at IS NOT NULL AND NEW.type_document IN ('analyse-besoin','test-competences','evaluation-acquis','satisfaction'))
  EXECUTE FUNCTION public.qualiopi_collecte_enfiler('analyse_besoin','positionnement','evaluations','satisfaction_reponses');
CREATE TRIGGER trg_zz_qualiopi_collecte AFTER INSERT ON public.emails
  FOR EACH ROW WHEN (NEW.type = 'sent' AND (NEW.subject ILIKE '%convocation%' OR NEW.subject ILIKE '%relance%' OR NEW.subject ILIKE '%rappel%'))
  EXECUTE FUNCTION public.qualiopi_collecte_enfiler('convocations','relances');
CREATE TRIGGER trg_zz_qualiopi_collecte AFTER INSERT OR UPDATE ON public.qualiopi_adaptations
  FOR EACH ROW EXECUTE FUNCTION public.qualiopi_collecte_enfiler('adaptations');
CREATE TRIGGER trg_zz_qualiopi_collecte AFTER INSERT ON public.intervenant_signature_preuves
  FOR EACH ROW EXECUTE FUNCTION public.qualiopi_collecte_enfiler('formateurs_signatures');
CREATE TRIGGER trg_zz_qualiopi_collecte AFTER INSERT OR UPDATE ON public.fournisseur_documents
  FOR EACH ROW EXECUTE FUNCTION public.qualiopi_collecte_enfiler('formateurs_documents');
CREATE TRIGGER trg_zz_qualiopi_collecte AFTER INSERT OR UPDATE ON public.fournisseur_factures
  FOR EACH ROW EXECUTE FUNCTION public.qualiopi_collecte_enfiler('soustraitance_factures');
CREATE TRIGGER trg_zz_qualiopi_collecte AFTER INSERT OR UPDATE OF signed_at ON public.contrats_fournisseurs
  FOR EACH ROW WHEN (NEW.signed_at IS NOT NULL) EXECUTE FUNCTION public.qualiopi_collecte_enfiler('soustraitance_contrats');
CREATE TRIGGER trg_zz_qualiopi_collecte AFTER INSERT OR UPDATE OF statut ON public.enquete_satisfaction_envois
  FOR EACH ROW WHEN (NEW.statut = 'envoye') EXECUTE FUNCTION public.qualiopi_collecte_enfiler('satisfaction_envois');
CREATE TRIGGER trg_zz_qualiopi_collecte AFTER INSERT OR UPDATE OF statut ON public.signalements_apprenants
  FOR EACH ROW EXECUTE FUNCTION public.qualiopi_collecte_enfiler('reclamations');
CREATE TRIGGER trg_zz_qualiopi_collecte AFTER INSERT ON public.signalements_suivi
  FOR EACH ROW EXECUTE FUNCTION public.qualiopi_collecte_enfiler('reclamations_suivi');

-- Enregistrement atomique et idempotent d'une preuve collectée.
CREATE OR REPLACE FUNCTION public.qualiopi_collecte_enregistrer(
  _execution_id uuid, _regle text, _source_id text, _version_hash text,
  _titre text, _description text, _date_evenement timestamptz,
  _fichiers jsonb, _emplacement text, _lien_url text, _source_libelle text)
RETURNS TABLE(action text, preuve_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.qualiopi_collecte_regles; v_exist uuid; v_prec uuid; v_new uuid; v_ind int;
BEGIN
  SELECT * INTO r FROM public.qualiopi_collecte_regles WHERE code = _regle;
  IF r.code IS NULL THEN RAISE EXCEPTION 'règle inconnue %', _regle; END IF;
  IF coalesce(_version_hash,'') !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'empreinte invalide'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('qcollecte:' || _regle || ':' || _source_id));

  SELECT e.preuve_id INTO v_exist FROM public.qualiopi_collecte_empreintes e
   WHERE e.regle = _regle AND e.source_id = _source_id AND e.version_hash = _version_hash;
  IF FOUND THEN
    INSERT INTO public.qualiopi_collecte_journal (execution_id, regle, source_id, action, preuve_id)
      VALUES (_execution_id, _regle, _source_id, 'deja_present', v_exist);
    RETURN QUERY SELECT 'deja_present'::text, v_exist; RETURN;
  END IF;

  SELECT p.id INTO v_prec FROM public.qualiopi_preuves p
   WHERE p.collecte_regle = _regle AND p.source_id = _source_id AND NOT p.archivee
   ORDER BY p.collectee_le DESC NULLS LAST LIMIT 1;

  IF v_prec IS NULL THEN
    -- Preuve déjà rattachée à la main pour la même source : on la réutilise, sans la modifier.
    SELECT p.id INTO v_exist FROM public.qualiopi_preuves p
     WHERE p.source_table = r.source_table AND p.source_id = _source_id AND p.collecte_regle IS NULL AND NOT p.archivee
     ORDER BY p.created_at LIMIT 1;
    IF v_exist IS NOT NULL THEN
      INSERT INTO public.qualiopi_collecte_empreintes VALUES (_regle, _source_id, _version_hash, v_exist, 'manuelle_existante', now());
      INSERT INTO public.qualiopi_collecte_journal (execution_id, regle, source_id, action, preuve_id)
        VALUES (_execution_id, _regle, _source_id, 'deja_present_manuel', v_exist);
      RETURN QUERY SELECT 'deja_present_manuel'::text, v_exist; RETURN;
    END IF;
  END IF;

  INSERT INTO public.qualiopi_preuves (titre, description, date_preuve, fichiers, lien_url, source_type, source_table, source_id,
      source_libelle, ce_que_demontre, emplacement, remplace_preuve_id, collecte_regle, collecte_empreinte, date_evenement, collectee_le, remarque_interne)
  VALUES (left(_titre, 300), _description, (_date_evenement AT TIME ZONE 'Europe/Paris')::date, coalesce(_fichiers,'[]'::jsonb), _lien_url,
      'collecte_auto', r.source_table, _source_id, coalesce(_source_libelle, r.libelle),
      'Élément collecté automatiquement depuis la source indiquée. Preuve reçue, non vérifiée : elle ne vaut pas conformité.',
      _emplacement, v_prec, _regle, _version_hash, _date_evenement, now(),
      'Date de collecte distincte de la date de l''événement.')
  RETURNING id INTO v_new;
  FOREACH v_ind IN ARRAY r.indicateurs LOOP
    INSERT INTO public.qualiopi_preuve_liens (preuve_id, indicateur, justification)
      VALUES (v_new, v_ind, 'Collecte automatique : ' || r.libelle) ON CONFLICT DO NOTHING;
  END LOOP;
  INSERT INTO public.qualiopi_collecte_empreintes VALUES (_regle, _source_id, _version_hash, v_new, 'auto', now());
  INSERT INTO public.qualiopi_collecte_journal (execution_id, regle, source_id, action, preuve_id, detail)
    VALUES (_execution_id, _regle, _source_id, CASE WHEN v_prec IS NULL THEN 'cree' ELSE 'nouvelle_version' END, v_new,
            CASE WHEN v_prec IS NULL THEN NULL ELSE 'remplace la version ' || v_prec END);
  RETURN QUERY SELECT (CASE WHEN v_prec IS NULL THEN 'cree' ELSE 'nouvelle_version' END)::text, v_new;
END $$;
REVOKE EXECUTE ON FUNCTION public.qualiopi_collecte_enregistrer(uuid,text,text,text,text,text,timestamptz,jsonb,text,text,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qualiopi_collecte_enregistrer(uuid,text,text,text,text,text,timestamptz,jsonb,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.qualiopi_collecte_purger()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int; j int;
BEGIN
  SELECT retention_journal_jours INTO j FROM public.qualiopi_collecte_config WHERE id = 1;
  PERFORM set_config('qualiopi.purge_journal', 'on', true);
  DELETE FROM public.qualiopi_collecte_journal WHERE created_at < now() - make_interval(days => j);
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('qualiopi.purge_journal', 'off', true);
  DELETE FROM public.qualiopi_collecte_file WHERE statut IN ('traite','ignore') AND traite_le < now() - make_interval(days => j);
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.qualiopi_collecte_purger() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qualiopi_collecte_purger() TO service_role;

-- Relance manuelle des échecs (admin).
CREATE OR REPLACE FUNCTION public.qualiopi_collecte_relancer_echecs()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'réservé aux administrateurs' USING ERRCODE = '42501'; END IF;
  UPDATE public.qualiopi_collecte_file SET statut = 'a_traiter', tentatives = 0 WHERE statut = 'echec';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.qualiopi_collecte_relancer_echecs() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.qualiopi_collecte_relancer_echecs() TO authenticated, service_role;

-- Vérification de la clé de planification (lecture serveur uniquement).
CREATE OR REPLACE FUNCTION public.qualiopi_collecte_cle_valide(_cle text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.qualiopi_collecte_config WHERE id = 1 AND cle = _cle)
$$;
REVOKE EXECUTE ON FUNCTION public.qualiopi_collecte_cle_valide(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qualiopi_collecte_cle_valide(text) TO service_role;
