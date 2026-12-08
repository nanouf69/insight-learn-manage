-- 08/12/2026 — Feuille enregistrée avec une image de signature VIERGE (aucun trait).
-- emargements_fc.signature_data_url non vide était traité comme « signé » alors que l'image
-- est entièrement transparente : l'élève voyait une case vide et ne pouvait plus signer.
-- Ici : l'image vierge est archivée telle quelle (append-only) puis complétée par la vraie
-- signature de l'élève, à l'heure réelle. Une signature tracée ou une absence reste intouchable.

CREATE TABLE IF NOT EXISTS public.emargement_feuilles_vides_archive (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  emargement_id uuid NOT NULL UNIQUE,
  apprenant_id uuid NOT NULL,
  date_emargement date NOT NULL,
  demi_journee text NOT NULL,
  ancienne_signature_data_url text NOT NULL,
  ancienne_empreinte text NOT NULL,
  ancien_signed_at timestamptz,
  ancienne_ligne jsonb NOT NULL,
  pixels_traces integer NOT NULL DEFAULT 0 CHECK (pixels_traces = 0),
  completee_par uuid NOT NULL,
  completee_le timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS emargement_feuilles_vides_archive_apprenant_idx ON public.emargement_feuilles_vides_archive (apprenant_id, date_emargement);
GRANT SELECT ON public.emargement_feuilles_vides_archive TO authenticated;
GRANT SELECT, INSERT ON public.emargement_feuilles_vides_archive TO service_role;
ALTER TABLE public.emargement_feuilles_vides_archive ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins lisent les feuilles vides archivées" ON public.emargement_feuilles_vides_archive;
CREATE POLICY "Admins lisent les feuilles vides archivées" ON public.emargement_feuilles_vides_archive
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.emargement_feuilles_vides_archive_append_only() RETURNS trigger
 LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN RAISE EXCEPTION 'Archive des feuilles vides : ni modification ni suppression' USING ERRCODE='P0541'; END $$;
DROP TRIGGER IF EXISTS trg_emargement_feuilles_vides_archive_append_only ON public.emargement_feuilles_vides_archive;
CREATE TRIGGER trg_emargement_feuilles_vides_archive_append_only BEFORE UPDATE OR DELETE ON public.emargement_feuilles_vides_archive
  FOR EACH ROW EXECUTE FUNCTION public.emargement_feuilles_vides_archive_append_only();

CREATE OR REPLACE FUNCTION public.garde_emargement_fenetre()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE r jsonb; BEGIN
-- Seule exception au non-remplacement : l'image vierge archivée à l'identique, complétée par une signature
-- sur le même dossier / compte / date / créneau, créneau toujours prévu par l'inscription.
IF TG_OP='UPDATE' AND NOT coalesce(OLD.absent,false) AND NOT coalesce(NEW.absent,false) AND NOT coalesce(OLD.masque,false) AND NOT coalesce(NEW.masque,false)
 AND nullif(btrim(coalesce(OLD.signature_data_url,'')),'') IS NOT NULL AND nullif(btrim(coalesce(NEW.signature_data_url,'')),'') IS NOT NULL
 AND NEW.signature_data_url IS DISTINCT FROM OLD.signature_data_url
 AND NEW.apprenant_id IS NOT DISTINCT FROM OLD.apprenant_id AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id AND NEW.date_emargement IS NOT DISTINCT FROM OLD.date_emargement
 AND NEW.demi_journee IS NOT DISTINCT FROM OLD.demi_journee AND NEW.regularisation_id IS NOT DISTINCT FROM OLD.regularisation_id
 AND EXISTS(SELECT 1 FROM emargement_feuilles_vides_archive a WHERE a.emargement_id=OLD.id AND a.ancienne_empreinte=md5(OLD.signature_data_url) AND a.ancienne_signature_data_url=OLD.signature_data_url)
THEN
 r:=public.emargement_controle_creneau(NEW.apprenant_id,NEW.date_emargement,NEW.demi_journee);
 IF coalesce((r->>'autorise')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Signature refusée : créneau non prévu ou ouverture trente minutes avant le début réel non atteinte' USING ERRCODE='P0541'; END IF;
 NEW.signed_at:=clock_timestamp(); RETURN NEW;
END IF;
IF TG_OP='UPDATE' AND (nullif(trim(coalesce(OLD.signature_data_url,'')),'') IS NOT NULL OR coalesce(OLD.absent,false)) AND (
NEW.signature_data_url IS DISTINCT FROM OLD.signature_data_url OR NEW.absent IS DISTINCT FROM OLD.absent OR NEW.date_emargement IS DISTINCT FROM OLD.date_emargement OR NEW.demi_journee IS DISTINCT FROM OLD.demi_journee OR NEW.apprenant_id IS DISTINCT FROM OLD.apprenant_id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.signed_at IS DISTINCT FROM OLD.signed_at OR NEW.regularisation_id IS DISTINCT FROM OLD.regularisation_id
) THEN RAISE EXCEPTION 'Signature enregistrée conservée : remplacement refusé' USING ERRCODE='P0541'; END IF;
IF nullif(trim(coalesce(NEW.signature_data_url,'')),'') IS NULL AND NOT coalesce(NEW.absent,false) THEN RETURN NEW; END IF;
IF TG_OP='UPDATE' AND NEW.signature_data_url IS NOT DISTINCT FROM OLD.signature_data_url AND NEW.absent IS NOT DISTINCT FROM OLD.absent AND NEW.date_emargement IS NOT DISTINCT FROM OLD.date_emargement AND NEW.demi_journee IS NOT DISTINCT FROM OLD.demi_journee THEN RETURN NEW; END IF;
IF TG_OP='UPDATE' AND(nullif(trim(coalesce(OLD.signature_data_url,'')),'') IS NOT NULL OR coalesce(OLD.absent,false)) THEN RAISE EXCEPTION 'Signature enregistrée conservée : remplacement refusé' USING ERRCODE='P0541'; END IF;
IF NEW.regularisation_id IS NOT NULL AND EXISTS(SELECT 1 FROM emargement_regularisations e WHERE e.id=NEW.regularisation_id AND e.apprenant_id=NEW.apprenant_id AND e.auth_user_id=NEW.user_id AND e.expire_le>=now() AND e.creneaux @> jsonb_build_array(jsonb_build_object('date',NEW.date_emargement::text,'creneau',NEW.demi_journee)) AND NEW.date_emargement<(now() AT TIME ZONE 'Europe/Paris')::date) THEN NEW.signed_at:=clock_timestamp(); RETURN NEW; END IF;
r:=public.emargement_controle_creneau(NEW.apprenant_id,NEW.date_emargement,NEW.demi_journee);
IF coalesce((r->>'autorise')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Signature refusée : créneau non prévu ou ouverture trente minutes avant le début réel non atteinte' USING ERRCODE='P0541'; END IF;
NEW.signed_at:=clock_timestamp(); RETURN NEW; END $function$;

-- Appelée uniquement par save-emargement-apprenant (clé de service) APRÈS décodage de l'image :
-- p_image_vierge = image vierge exactement lue et décodée ; toute divergence (feuille changée entre-temps) = refus.
CREATE OR REPLACE FUNCTION public.emargement_completer_feuille_vide(
  p_emargement_id uuid, p_image_vierge text, p_signature text, p_auteur uuid,
  p_user_agent text, p_confirme_lieu boolean, p_confirme_identite boolean)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o emargements_fc; r jsonb; v_archive uuid;
BEGIN
 SELECT * INTO o FROM emargements_fc WHERE id=p_emargement_id FOR UPDATE;
 IF NOT FOUND OR coalesce(o.masque,false) OR coalesce(o.absent,false) OR nullif(btrim(coalesce(o.signature_data_url,'')),'') IS NULL
    OR o.signature_data_url IS DISTINCT FROM p_image_vierge THEN
  RAISE EXCEPTION 'Feuille différente de celle vérifiée : rien n''a été modifié' USING ERRCODE='P0541'; END IF;
 IF p_auteur IS NULL OR coalesce(p_confirme_identite,false) IS NOT TRUE OR p_signature IS NULL OR p_signature !~ '^data:image/png;base64,[A-Za-z0-9+/=]{200,}$' OR p_signature=o.signature_data_url THEN
  RAISE EXCEPTION 'Signature ou confirmation d''identité manquante' USING ERRCODE='P0541'; END IF;
 r:=public.emargement_controle_creneau(o.apprenant_id,o.date_emargement,o.demi_journee);
 IF coalesce((r->>'autorise')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Créneau non prévu ou pas encore ouvert' USING ERRCODE='P0541'; END IF;
 INSERT INTO emargement_feuilles_vides_archive(emargement_id,apprenant_id,date_emargement,demi_journee,ancienne_signature_data_url,ancienne_empreinte,ancien_signed_at,ancienne_ligne,pixels_traces,completee_par)
 VALUES(o.id,o.apprenant_id,o.date_emargement,o.demi_journee,o.signature_data_url,md5(o.signature_data_url),o.signed_at,to_jsonb(o),0,p_auteur) RETURNING id INTO v_archive;
 UPDATE emargements_fc SET signature_data_url=p_signature, user_agent=nullif(left(coalesce(p_user_agent,''),500),''),
   confirme_presence_lieu=coalesce(p_confirme_lieu,false), confirme_identite=true WHERE id=o.id;
 RETURN jsonb_build_object('complete',true,'archive_id',v_archive);
END $$;
REVOKE ALL ON FUNCTION public.emargement_completer_feuille_vide(uuid,text,text,uuid,text,boolean,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.emargement_completer_feuille_vide(uuid,text,text,uuid,text,boolean,boolean) TO service_role;
