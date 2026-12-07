CREATE OR REPLACE FUNCTION public.signature_document_extraite(d jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT v FROM (SELECT k, ord, d->>k AS v FROM unnest(ARRAY['signature','_signature_image','signature_apprenant','signatureDataUrl','signature_data_url','onboarding_signature','signature_stagiaire']) WITH ORDINALITY AS u(k, ord)) s
  WHERE coalesce(v,'') ~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+=*$' ORDER BY ord LIMIT 1
$$;

-- Décision unique : NULL = compte historique, FC/modalité inconnue = hors nouveau parcours.
CREATE OR REPLACE FUNCTION public.prerequis_cours_autorise(p_apprenant uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE a record; m text; e jsonb;
BEGIN
  SELECT id, auth_user_id, parcours_version, type_apprenant, formation_choisie INTO a
    FROM public.apprenants WHERE id = p_apprenant AND deleted_at IS NULL;
  IF a.id IS NULL THEN RETURN false; END IF;
  IF a.parcours_version IS NULL THEN RETURN true; END IF;
  m := public.parcours_modalite(a.type_apprenant, a.formation_choisie);
  IF m NOT IN ('elearning','presentiel') THEN RETURN true; END IF;
  e := public.prerequis_administratifs_etat(p_apprenant);
  RETURN coalesce((e->>'debloque')::boolean, false);
END $$;
REVOKE EXECUTE ON FUNCTION public.prerequis_cours_autorise(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.prerequis_cours_autorise(uuid) TO authenticated, service_role;

-- Le contenu n'est pas propre à une fiche : si un même accès possède aussi un ancien dossier,
-- celui-ci reste utilisable ; une session ayant uniquement des nouveaux dossiers verrouillés est refusée.
CREATE OR REPLACE FUNCTION public.prerequis_cours_autorise_utilisateur()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin') OR EXISTS (
    SELECT 1 FROM public.apprenants a
    WHERE a.auth_user_id = auth.uid() AND a.deleted_at IS NULL AND public.prerequis_cours_autorise(a.id)
  )
$$;
REVOKE EXECUTE ON FUNCTION public.prerequis_cours_autorise_utilisateur() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.prerequis_cours_autorise_utilisateur() TO authenticated, service_role;

-- Garde des écritures, y compris RPC SECURITY DEFINER et accès direct API.
-- Les services sans auth.uid() et les admins restent inchangés ; les formulaires ne sont pas dans ces tables.
CREATE OR REPLACE FUNCTION public.prerequis_cours_verifier_ecriture()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF NOT public.prerequis_cours_autorise(NEW.apprenant_id) THEN
    RAISE EXCEPTION 'Documents administratifs obligatoires incomplets : accès aux cours et progression refusés.' USING ERRCODE = 'P0581';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_00_prerequis_cours_ecriture ON public.apprenant_module_completion;
CREATE TRIGGER trg_00_prerequis_cours_ecriture BEFORE INSERT OR UPDATE ON public.apprenant_module_completion FOR EACH ROW EXECUTE FUNCTION public.prerequis_cours_verifier_ecriture();
DROP TRIGGER IF EXISTS trg_00_prerequis_cours_ecriture ON public.apprenant_quiz_results;
CREATE TRIGGER trg_00_prerequis_cours_ecriture BEFORE INSERT OR UPDATE ON public.apprenant_quiz_results FOR EACH ROW EXECUTE FUNCTION public.prerequis_cours_verifier_ecriture();
DROP TRIGGER IF EXISTS trg_00_prerequis_cours_ecriture ON public.reponses_apprenants;
CREATE TRIGGER trg_00_prerequis_cours_ecriture BEFORE INSERT OR UPDATE ON public.reponses_apprenants FOR EACH ROW EXECUTE FUNCTION public.prerequis_cours_verifier_ecriture();
DROP TRIGGER IF EXISTS trg_00_prerequis_cours_ecriture ON public.apprenant_module_activites;
CREATE TRIGGER trg_00_prerequis_cours_ecriture BEFORE INSERT OR UPDATE ON public.apprenant_module_activites FOR EACH ROW EXECUTE FUNCTION public.prerequis_cours_verifier_ecriture();
DROP TRIGGER IF EXISTS trg_00_prerequis_cours_ecriture ON public.apprenant_question_temps;
CREATE TRIGGER trg_00_prerequis_cours_ecriture BEFORE INSERT OR UPDATE ON public.apprenant_question_temps FOR EACH ROW EXECUTE FUNCTION public.prerequis_cours_verifier_ecriture();
DROP TRIGGER IF EXISTS trg_00_prerequis_cours_ecriture ON public.answer_state;
CREATE TRIGGER trg_00_prerequis_cours_ecriture BEFORE INSERT OR UPDATE ON public.answer_state FOR EACH ROW EXECUTE FUNCTION public.prerequis_cours_verifier_ecriture();
DROP TRIGGER IF EXISTS trg_00_prerequis_cours_ecriture ON public.exam_attempts_v2;
CREATE TRIGGER trg_00_prerequis_cours_ecriture BEFORE INSERT OR UPDATE ON public.exam_attempts_v2 FOR EACH ROW EXECUTE FUNCTION public.prerequis_cours_verifier_ecriture();
DROP TRIGGER IF EXISTS trg_00_prerequis_cours_ecriture ON public.exam_subject_retakes;
CREATE TRIGGER trg_00_prerequis_cours_ecriture BEFORE INSERT OR UPDATE ON public.exam_subject_retakes FOR EACH ROW EXECUTE FUNCTION public.prerequis_cours_verifier_ecriture();
DROP TRIGGER IF EXISTS trg_00_prerequis_cours_ecriture ON public.apprenant_examen_timers;
CREATE TRIGGER trg_00_prerequis_cours_ecriture BEFORE INSERT OR UPDATE ON public.apprenant_examen_timers FOR EACH ROW EXECUTE FUNCTION public.prerequis_cours_verifier_ecriture();
DROP TRIGGER IF EXISTS trg_00_prerequis_cours_ecriture ON public.qrc_instances;
CREATE TRIGGER trg_00_prerequis_cours_ecriture BEFORE INSERT OR UPDATE ON public.qrc_instances FOR EACH ROW EXECUTE FUNCTION public.prerequis_cours_verifier_ecriture();
DROP TRIGGER IF EXISTS trg_00_prerequis_cours_ecriture ON public.qrc_instances_v2;
CREATE TRIGGER trg_00_prerequis_cours_ecriture BEFORE INSERT OR UPDATE ON public.qrc_instances_v2 FOR EACH ROW EXECUTE FUNCTION public.prerequis_cours_verifier_ecriture();

DROP POLICY IF EXISTS "Learners can read module_editor_state" ON public.module_editor_state;
CREATE POLICY "Learners can read module_editor_state" ON public.module_editor_state
  FOR SELECT TO authenticated USING ((SELECT public.prerequis_cours_autorise_utilisateur()));
