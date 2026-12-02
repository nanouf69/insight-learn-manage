-- Bilans TAXI 9/203-204 et TA 27/250-251 : historique d'identités = sélection canonique nationale 64+34 / locale 29+29+22+25,
-- puis même projection depuis les cours du module 10 que l'écran (bilanTaxiNationaleSelection + projeterBilanDepuisCours).
ALTER TABLE public.bilan_projection_sources ADD COLUMN IF NOT EXISTS historique_canon text
  CHECK (historique_canon IS NULL OR historique_canon IN ('nationale', 'locale'));

CREATE OR REPLACE FUNCTION public.bilan_projection_selection_canon(_type text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_src text; v_sections int[]; v_cible int; v_attendus int[]; v jsonb; i int; v_tot int;
BEGIN
  IF _type = 'nationale' THEN v_src := 'reglementation-nationale'; v_sections := '{70,71}'; v_attendus := '{64,34}'; v_cible := 203;
  ELSIF _type = 'locale' THEN v_src := 'reglementation-locale'; v_sections := '{73,76,74,75}'; v_attendus := '{29,29,22,25}'; v_cible := 204;
  ELSE RAISE EXCEPTION 'Sélection canonique inconnue' USING ERRCODE = 'P0572'; END IF;
  FOR i IN 1 .. cardinality(v_sections) LOOP
    IF (SELECT count(*) FROM quiz_questions q WHERE q.quiz_id = v_src AND q.section_id = v_sections[i] AND q.active) <> v_attendus[i] THEN
      RAISE EXCEPTION 'Bilan TAXI % : décompte canonique différent de la sélection affichée', _type USING ERRCODE = 'P0573';
    END IF;
  END LOOP;
  SELECT sum(x) INTO v_tot FROM unnest(v_attendus) x;
  SELECT jsonb_agg(jsonb_build_object('id', (q.section_id * 1000 + q.legacy_question_id)::int, 'enonce', q.enonce,
                                      'question_id', q.question_id::text, 'sec', q.section_id, 'leg', q.legacy_question_id)
                   ORDER BY array_position(v_sections, q.section_id::int), q.position)
    INTO v FROM quiz_questions q WHERE q.quiz_id = v_src AND q.section_id = ANY (v_sections) AND q.active;
  IF (SELECT count(DISTINCT x->>'question_id') FROM jsonb_array_elements(v) x) <> v_tot
     OR (SELECT count(DISTINCT (x->>'sec') || ':' || (x->>'leg')) FROM jsonb_array_elements(v) x) <> v_tot
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(v) x WHERE NOT EXISTS (
          SELECT 1 FROM quiz_questions b WHERE b.quiz_id = 'bilan-exercices-taxi' AND b.section_id = v_cible
             AND b.legacy_question_id = (x->>'id')::bigint)) THEN
    RAISE EXCEPTION 'Bilan TAXI % : identité historique manquante ou doublon', _type USING ERRCODE = 'P0573';
  END IF;
  RETURN (SELECT jsonb_agg(jsonb_build_object('id', x->'id', 'enonce', x->'enonce') ORDER BY o) FROM jsonb_array_elements(v) WITH ORDINALITY t(x, o));
END $$;

-- L'écran n'applique aucune des deux sélections si l'une est incohérente : même règle ici.
CREATE OR REPLACE FUNCTION public.bilan_projection_historique_canon(_type text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_n jsonb; v_l jsonb;
BEGIN
  v_n := public.bilan_projection_selection_canon('nationale');
  v_l := public.bilan_projection_selection_canon('locale');
  RETURN CASE WHEN _type = 'nationale' THEN v_n ELSE v_l END;
END $$;
REVOKE ALL ON FUNCTION public.bilan_projection_selection_canon(text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.bilan_projection_historique_canon(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bilan_projection_selection_canon(text), public.bilan_projection_historique_canon(text) TO service_role;

CREATE OR REPLACE FUNCTION public.bilan_projection_questions(_module_bilan int, _exercice int)
RETURNS TABLE(ord int, question_id text, version text, corrige jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE cfg public.bilan_projection_sources; v_src jsonb; v_bil jsonb; v_hist jsonb; s int; e jsonb; q jsonb;
        v_del jsonb; v_used int[] := '{}'; v_hist_ids int[]; v_id int; v_h jsonb; n int := 0; v_any boolean; v_ref text;
BEGIN
  SELECT * INTO cfg FROM public.bilan_projection_sources c WHERE c.module_bilan = _module_bilan AND c.exercice_id = _exercice;
  IF NOT FOUND THEN RAISE EXCEPTION 'Projection Bilan non configurée' USING ERRCODE = 'P0572'; END IF;
  SELECT m.module_data INTO v_src FROM public.module_editor_state m WHERE m.module_id = cfg.module_cours;
  SELECT m.module_data INTO v_bil FROM public.module_editor_state m WHERE m.module_id = _module_bilan;
  IF v_src IS NULL OR v_bil IS NULL OR jsonb_typeof(v_src->'exercices') <> 'array' OR jsonb_typeof(v_bil->'exercices') <> 'array' THEN
    RAISE EXCEPTION 'Contenu source ou Bilan illisible' USING ERRCODE = 'P0573';
  END IF;
  IF cfg.historique_canon IS NOT NULL THEN
    -- Bilans TAXI/TA 203/204 et 250/251 : historique = sélection canonique affichée (port de selectBilanTaxiDisplayRows).
    v_hist := public.bilan_projection_historique_canon(cfg.historique_canon);
  ELSE
    SELECT coalesce(x->'questions', '[]'::jsonb) INTO v_hist FROM jsonb_array_elements(v_bil->'exercices') x WHERE x->>'id' = _exercice::text LIMIT 1;
  END IF;
  v_hist := coalesce(v_hist, '[]'::jsonb);
  IF jsonb_typeof(v_hist) <> 'array' THEN v_hist := '[]'::jsonb; END IF;
  SELECT coalesce(array_agg((h->>'id')::int), '{}') INTO v_hist_ids FROM jsonb_array_elements(v_hist) h WHERE (h->>'id') ~ '^\d+$';
  FOREACH s IN ARRAY cfg.sources LOOP
    SELECT x INTO e FROM jsonb_array_elements(v_src->'exercices') x WHERE (x->>'id') = s::text LIMIT 1;
    IF e IS NULL OR jsonb_typeof(e->'questions') <> 'array' THEN
      RAISE EXCEPTION 'Section source % absente', s USING ERRCODE = 'P0573';
    END IF;
    v_del := CASE WHEN jsonb_typeof(e->'deletedQuestionIds') = 'array' THEN e->'deletedQuestionIds' ELSE '[]'::jsonb END;
    v_any := false;
    FOR q IN SELECT t.q FROM jsonb_array_elements(e->'questions') WITH ORDINALITY t(q, o)
              WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_del) d WHERE (d #>> '{}') = (t.q->>'id')) ORDER BY t.o LOOP
      v_any := true;
      SELECT h INTO v_h FROM jsonb_array_elements(v_hist) WITH ORDINALITY hh(h, o)
       WHERE (h->>'source_exercice_id') = s::text AND (h->>'source_question_id') = (q->>'id') ORDER BY o LIMIT 1;
      IF v_h IS NULL AND public.bilan_normaliser_enonce(q->>'enonce') <> '' THEN
        SELECT h INTO v_h FROM jsonb_array_elements(v_hist) WITH ORDINALITY hh(h, o)
         WHERE public.bilan_normaliser_enonce(h->>'enonce') = public.bilan_normaliser_enonce(q->>'enonce')
           AND NOT ((h->>'id')::int = ANY (v_used)) ORDER BY o LIMIT 1;
      END IF;
      -- 3) ancienne entrée sans clé source : énoncé de référence (contenu embarqué versionné)
      IF v_h IS NULL THEN
        SELECT r.enonce_normalise INTO v_ref FROM public.bilan_projection_reference r
         WHERE r.module_cours = cfg.module_cours AND r.exercice_id = s AND r.question_id::text = (q->>'id');
        IF v_ref IS NOT NULL THEN
          SELECT h INTO v_h FROM jsonb_array_elements(v_hist) WITH ORDINALITY hh(h, o)
           WHERE public.bilan_normaliser_enonce(h->>'enonce') = v_ref
             AND NOT ((h->>'id')::int = ANY (v_used)) ORDER BY o LIMIT 1;
        END IF;
        v_ref := NULL;
      END IF;
      IF v_h IS NOT NULL THEN
        v_id := (v_h->>'id')::int;
      ELSE
        v_id := 900000 + s * 1000 + (q->>'id')::int;
        IF v_id = ANY (v_hist_ids) OR v_id = ANY (v_used) THEN
          RAISE EXCEPTION 'Collision d''identité Bilan pour la source %:%', s, q->>'id' USING ERRCODE = 'P0573';
        END IF;
      END IF;
      v_used := v_used || v_id;
      n := n + 1;
      ord := n; question_id := v_id::text;
      version := md5(jsonb_build_array(s, q->'id', q->'enonce', q->'choix')::text);
      corrige := (SELECT coalesce(jsonb_agg(c->>'lettre' ORDER BY c->>'lettre'), '[]'::jsonb)
                    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q->'choix') = 'array' THEN q->'choix' ELSE '[]'::jsonb END) c
                   WHERE c->>'correct' = 'true');
      RETURN NEXT;
      v_h := NULL;
    END LOOP;
    IF NOT v_any AND jsonb_array_length(v_del) = 0 THEN
      RAISE EXCEPTION 'Section source % vide sans suppression explicite', s USING ERRCODE = 'P0573';
    END IF;
    e := NULL;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.bilan_projection_questions(int, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bilan_projection_questions(int, int) TO service_role;

REVOKE ALL ON FUNCTION public.bilan_projection_questions(int, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bilan_projection_questions(int, int) TO service_role;

INSERT INTO public.bilan_projection_sources(module_bilan, exercice_id, module_cours, sources, motif, historique_canon) VALUES
 (9,203,10,'{70,71}','parité 02/12 : sélection nationale 64+34','nationale'),
 (9,204,10,'{73,76,74,75}','parité 02/12 : sélection locale 105','locale'),
 (27,250,10,'{70,71}','parité 02/12 : sélection nationale partagée TA','nationale'),
 (27,251,10,'{73,76,74,75}','parité 02/12 : sélection locale partagée TA','locale')
ON CONFLICT DO NOTHING;

-- Énoncés embarqués (TAXI_COURS_DATA, normaliserEnonce) des sections 70-76 : étape « référence » du client.
INSERT INTO public.bilan_projection_reference(module_cours, exercice_id, question_id, enonce_normalise) VALUES
(10,70,1,$r$le nombre maximal de personnes dans un taxi, conducteur compris :$r$),
(10,70,2,$r$le préfet délivre les ads dans toutes les communes de son département :$r$),
(10,70,3,$r$l'artisan taxi est :$r$),
(10,70,4,$r$le salarié taxi :$r$),
(10,70,5,$r$le coopérateur :$r$),
(10,70,6,$r$le locataire gérant :$r$),
(10,70,7,$r$la location d'une licence (ads) seule, sans le véhicule, est :$r$),
(10,70,8,$r$différences entre artisan taxi et locataire-gérant :$r$),
(10,70,9,$r$quelle autorité délivre l'ads ?$r$),
(10,70,10,$r$la délivrance d'une ads sur un aéroport est de la compétence :$r$),
(10,70,11,$r$les nouvelles ads sont attribuées par le maire :$r$),
(10,70,12,$r$l'ads délivrée après le 1er octobre 2014 est :$r$),
(10,70,18,$r$un candidat peut être inscrit sur combien de listes d'attente ?$r$),
(10,70,19,$r$la liste d'attente est-elle communicable (accessible au public) ?$r$),
(10,70,22,$r$peut-on vendre une ads délivrée avant octobre 2014 ?$r$),
(10,70,24,$r$délai minimum pour revendre une ads jamais revendue :$r$),
(10,70,25,$r$délai minimum pour revendre une ads déjà revendue au moins une fois :$r$),
(10,70,27,$r$en cas de décès du titulaire d'une ads, ses ayants-droit peuvent présenter un successeur pendant :$r$),
(10,70,36,$r$quelle autorité délivre la carte professionnelle de conducteur de taxi ?$r$),
(10,70,38,$r$quel organisme fabrique les cartes professionnelles taxi ?$r$),
(10,70,39,$r$la carte professionnelle doit être renouvelée tous les :$r$),
(10,70,40,$r$la carte professionnelle doit être apposée :$r$),
(10,70,46,$r$que doit faire un chauffeur de taxi qui cesse son activité ?$r$),
(10,70,58,$r$visites médicales : fréquence pour un conducteur de moins de 60 ans :$r$),
(10,70,59,$r$visites médicales : fréquence entre 60 et 76 ans :$r$),
(10,70,60,$r$visites médicales : fréquence au-delà de 76 ans :$r$),
(10,70,61,$r$la durée de validité de l'attestation de formation continue est de :$r$),
(10,70,62,$r$à compter du 3 octobre 2014, pour vous inscrire sur une liste d’attente communale, vous devez :$r$),
(10,70,63,$r$la délivrance, le renouvellement et le retrait de chaque autorisation de stationnement font l’objet :$r$),
(10,70,64,$r$la condition de l’exploitation effective et continue de l’autorisation de stationnement est justifiée par :$r$),
(10,70,65,$r$je suis titulaire d’une autorisation de stationnement délivrée par un maire le 27 août 2015. à compter du 1er janvier 2017,$r$),
(10,70,66,$r$la mairie m’a attribué une autorisation de stationnement le 15 janvier 2015. pour combien de temps est-elle accordée ?$r$),
(10,70,67,$r$quand renouveler une autorisation de stationnement délivrée après 2015 ?$r$),
(10,70,68,$r$je souhaite m’inscrire sur une liste d’attente dans une commune. quelles sont les conditions ?$r$),
(10,70,69,$r$la mairie m’a attribué une autorisation de stationnement le 03 janvier 2011. le 22 mars 2016, je souhaite présenter un successeur à titre onéreux.$r$),
(10,70,70,$r$les conditions que doit remplir le demandeur d’une nouvelle autorisation de stationnement (postérieurement au 1er octobre 2014) sont :$r$),
(10,70,71,$r$un artisan taxi qui est titulaire de quatre autorisations de stationnement de taxi doit utiliser combien de véhicules équipés en taxi ?$r$),
(10,70,72,$r$les autorisations de stationnement délivrées avant le 1er octobre 2014 peuvent être exploitées :$r$),
(10,70,73,$r$en cas d’immobilisation d’origine mécanique du véhicule, le taxi peut être remplacé temporairement par un véhicule disposant des équipements. l’autorisation de stationnement et la plaque portant le numéro de l’autorisation seront :$r$),
(10,70,74,$r$les transactions prévues par l’article l. 3121.2 du code des transports sont répertoriées dans un registre tenu par l’autorité administrative compétente pour délivrer l’autorisation de stationnement. doit figurer sur ce registre :$r$),
(10,70,75,$r$dans quelle circonstance pouvez-vous céder à titre onéreux une autorisation de stationnement délivrée avant le 1er septembre 2014 sans attendre les délais réglementaires ?$r$),
(10,70,76,$r$une autorisation de stationnement m’a été délivrée le 30 décembre 2014. le maire peut m’imposer une ou plusieurs conditions d’exploitation. lesquelles ?$r$),
(10,70,77,$r$vous êtes titulaire de plusieurs autorisations de stationnement. sachant qu’elles doivent être exploitées de façon effective et continue, quelles sont les possibilités prévues par la réglementation des taxis vous permettant de respecter cette obligation ?$r$),
(10,70,78,$r$dans le cas d’une location de l’autorisation de stationnement, celle-ci est répertoriée dans un registre contenant les informations relatives à l’état-civil du locataire et son n° de carte professionnelle. qui tient ce registre ?$r$),
(10,70,79,$r$dans quel cas les demandes de délivrance d’autorisation cessent de figurer sur la liste d’attente d’une zone géographique ?$r$),
(10,70,80,$r$quels sont les documents à fournir pour justifier de l’exploitation effective et continue de l’autorisation de stationnement ?$r$),
(10,70,81,$r$lorsqu’un titulaire ne peut exploiter lui-même son autorisation de stationnement, quelles sont les deux possibilités qui s’offrent à lui pour que son entreprise reste active ?$r$),
(10,70,82,$r$en cas de vol des équipements spéciaux du véhicule taxi, peuvent-ils être remplacés ?$r$),
(10,70,83,$r$le nombre maximum de taxis autorisés sur une commune est fixé par :$r$),
(10,70,84,$r$l’inscription au registre des transports de personnes dans le cadre d’une activité accessoire de transport de personnes permet d’exploiter :$r$),
(10,70,85,$r$le préfet du département est l’autorité compétente pour :$r$),
(10,70,86,$r$quels animaux les conducteurs de taxi sont-ils tenus d’autoriser à monter dans leur véhicule ?$r$),
(10,70,87,$r$dans quels cas est admis un refus de prise en charge pour les taxis ?$r$),
(10,70,88,$r$le préfet dans le département peut définir des modalités particulières de mise en œuvre ?$r$),
(10,70,89,$r$quelles sont les conditions à satisfaire pour s’inscrire au registre des transports routier de personnes en activité ?$r$),
(10,70,90,$r$nul ne peut exercer la profession de conducteur de taxi si figure sur le bulletin n°2 de son casier judiciaire :$r$),
(10,70,91,$r$quelles sont les conditions pour un chauffeur de taxi, lors d’un changement de département pour poursuivre son activité ?$r$),
(10,70,92,$r$auprès de quel organisme demander sa carte professionnelle taxi ?$r$),
(10,70,93,$r$quelles sont les obligations du titulaire de la carte professionnelle de conducteur de taxi ?$r$),
(10,70,94,$r$le délai de remise de la carte professionnelle par l’autorité administrative compétente est de :$r$),
(10,70,95,$r$quel élément de la carte professionnelle taxi ne figure pas au verso ?$r$),
(10,70,96,$r$quelle est la durée de validité d’un agrément d’exploitation d’un centre de formation en vue de la formation, initiale ou continue, des chauffeurs de taxi ?$r$),
(10,70,97,$r$l’attestation de formation continue est délivrée par :$r$),
(10,70,98,$r$qu’est-ce qui empêcherait un candidat à s’inscrire à l’examen en vue de la délivrance de la carte professionnelle de conducteur de taxi ?$r$),
(10,71,1,$r$non-respect de l'obligation tpe pour un taxi — sanction :$r$),
(10,71,2,$r$les espèces sont un moyen de paiement :$r$),
(10,71,3,$r$la carte bancaire est un moyen de paiement :$r$),
(10,71,4,$r$le refus de paiement par chèque est :$r$),
(10,71,5,$r$le psc1 est :$r$),
(10,71,7,$r$calculez la détaxe ticpe pour 3 000 litres de gazole (ticpe = 30,28 €/hectolitre) :$r$),
(10,71,8,$r$la demande de remboursement ticpe est :$r$),
(10,71,9,$r$jusqu'à quelle date déposer la demande ticpe pour le carburant 2024 ?$r$),
(10,71,10,$r$la demande ticpe est adressée :$r$),
(10,71,14,$r$le transport de malade assis peut être effectué par :$r$),
(10,71,15,$r$délai d'exploitation de l'ads avant conventionnement cpam (avant 31/01/2019) :$r$),
(10,71,16,$r$délai d'exploitation de l'ads avant conventionnement cpam (après 01/02/2019) :$r$),
(10,71,17,$r$délai pour informer la cpam de tout changement :$r$),
(10,71,21,$r$que signifie l.o.t.i. ?$r$),
(10,71,22,$r$le régime loti concerne le transport de groupes d'au moins :$r$),
(10,71,30,$r$tarif maximum de la prise en charge au niveau national :$r$),
(10,71,31,$r$tarif maximum du kilomètre parcouru au niveau national :$r$),
(10,71,37,$r$le fait d'exercer sans ads est puni de :$r$),
(10,71,40,$r$exercer sans carte pro en cours de validité = contravention de :$r$),
(10,71,42,$r$montant d'une contravention de 1ère classe :$r$),
(10,71,43,$r$montant d'une contravention de 4ème classe :$r$),
(10,71,44,$r$le préfet dispose du pouvoir de délivrer les autorisations de stationnement taxi (ads) dans toutes les communes du département qui relève de sa compétence :$r$),
(10,71,45,$r$l’autorisation de stationnement délivrée après le 1er octobre 2014 est :$r$),
(10,71,46,$r$la délivrance d’une autorisation de stationnement sur un aéroport est de la compétence :$r$),
(10,71,47,$r$les nouvelles autorisations de stationnement sont attribuées par le maire :$r$),
(10,71,48,$r$la liste d’attente établie par l’autorité compétente pour délivrer les autorisations de stationnement est-elle communicable ?$r$),
(10,71,49,$r$en cas de décès du titulaire d’une autorisation de stationnement :$r$),
(10,71,50,$r$aux termes de l’article l 3121-5 de la loi n° 2014-1104 du 01/10/2014, un candidat pour une autorisation de stationnement peut être inscrit sur :$r$),
(10,71,51,$r$quelles sont les principales différences entre un artisan taxi et un conducteur locataire-gérant ?$r$),
(10,71,52,$r$quel est le nombre maximal de personnes admises dans un véhicule taxi, conducteur compris ?$r$),
(10,71,53,$r$vous êtes artisan taxi, une personne à mobilité réduite propose de vous régler sa course au moyen d’un chèque emploi service universel (cesu). pouvez-vous accepter ce mode de paiement ?$r$),
(10,71,54,$r$que doit faire un chauffeur de taxi qui cesse son activité professionnelle ?$r$),
(10,71,55,$r$quelle autorité délivre l’autorisation de stationnement de taxi ?$r$),
(10,71,56,$r$quelle autorité délivre la licence de transport routier public collectif de personnes ?$r$),
(10,71,57,$r$la nouvelle carte professionnelle sécurisée de conducteur de taxi mise en place depuis 2018 doit être renouvelée :$r$),
(10,73,1,$r$quelles sont les obligations du conducteur en service concernant sa carte professionnelle (art. 6) ?$r$),
(10,73,2,$r$quel est le délai pour déposer un objet trouvé dans le véhicule au guichet de l'unité taxis de la métropole ?$r$),
(10,73,3,$r$quelles sont les interdictions formelles pour le conducteur pendant le trajet (art. 6) ?$r$),
(10,73,4,$r$dans quels cas le conducteur peut-il refuser une course ?$r$),
(10,73,5,$r$quel document remplace le permis de circuler selon l'arrêté métropolitain de novembre 2024 ?$r$),
(10,73,6,$r$combien de documents doivent être présentés lors du contrôle annuel (art. 8) ?$r$),
(10,73,7,$r$sur les stations de taxi ≥ 6 places, quelles sont les règles pour les pauses ?$r$),
(10,73,8,$r$quelles sont les caractéristiques obligatoires du véhicule taxi (art. 7) ?$r$),
(10,73,9,$r$combien de communes composent la zupc ?$r$),
(10,73,10,$r$concernant genas, quelle affirmation est correcte ?$r$),
(10,73,11,$r$qui gère les licences de l'aéroport saint-exupéry ?$r$),
(10,73,12,$r$le tarif a s'applique de 7h à 19h (course de jour avec retour en charge). vrai ou faux ?$r$),
(10,73,13,$r$quel tarif pour une course de nuit avec retour à vide à la station ?$r$),
(10,73,14,$r$quel tarif pour une course de jour en semaine avec retour à vide à la station ?$r$),
(10,73,15,$r$course le jeudi 1er novembre (jour férié) à 9h, retour à vide. quel tarif ?$r$),
(10,73,16,$r$quel est le montant maximum de la prise en charge ?$r$),
(10,73,17,$r$quel est le prix maximum de l'heure d'attente ?$r$),
(10,73,18,$r$quel est le tarif minimum d'une course ?$r$),
(10,73,19,$r$quels sont les montants des suppléments ?$r$),
(10,73,20,$r$quel supplément pour le chien d'un non-voyant ?$r$),
(10,73,21,$r$quelles conditions pour appliquer le tarif « neige-verglas » ?$r$),
(10,73,22,$r$quelles communes n'appartiennent pas à la zupc ?$r$),
(10,73,23,$r$quelle autorité délivre l'ads pour les gares part-dieu et perrache ?$r$),
(10,73,24,$r$conséquence d'une non-exploitation d'ads pendant plus de 12 mois ?$r$),
(10,73,25,$r$quels sont les deux niveaux de sanctions disciplinaires ?$r$),
(10,73,26,$r$le conducteur doit emprunter quel itinéraire pendant la course ?$r$),
(10,73,27,$r$le conducteur est tenu de référencer son véhicule sur quel registre ?$r$),
(10,73,28,$r$qu'est-ce qu'un taxi-relais (art. 10, nouveau 2024) ?$r$),
(10,73,29,$r$la carte grise du véhicule taxi doit-elle être au nom du titulaire de l'ads ?$r$),
(10,73,30,$r$quel est le montant minimum qu'un chauffeur taxi peut accepter pour un paiement ?$r$),
(10,76,1,$r$selon l'arrêté préfectoral n°69-2026-02-19-00002 du 19 février 2026, quel est le montant maximal de la prise en charge dans le département du rhône ?$r$),
(10,76,2,$r$quel est le montant maximal de l'heure d'attente selon l'arrêté tarifaire 2026 du rhône ?$r$),
(10,76,3,$r$quel est le prix maximum du kilomètre parcouru pour le tarif a en 2026 ?$r$),
(10,76,4,$r$pour le tarif d (nuit/dimanche/fériés + retour à vide), quel est le prix maximum du kilomètre en 2026 ?$r$),
(10,76,5,$r$à quelle distance la chute de 0,10 € s'applique-t-elle pour le tarif b (1,50 €/km) ?$r$),
(10,76,6,$r$quelle est la valeur de l'attente marche (chute de 0,10 €) en secondes pour tous les tarifs a, b, c et d ?$r$),
(10,76,7,$r$la majoration pour course de nuit est plafonnée à quel pourcentage du prix du kilomètre ?$r$),
(10,76,8,$r$la majoration pour retour à vide est plafonnée à quel pourcentage du prix du kilomètre ?$r$),
(10,76,9,$r$la majoration pour route enneigée ou verglacée peut-elle être cumulée avec la majoration de nuit ?$r$),
(10,76,10,$r$quelles sont les deux conditions cumulatives pour appliquer la majoration « route enneigée ou verglacée » ?$r$),
(10,76,11,$r$selon l'arrêté 2026, quel est le montant du supplément pour un passager supplémentaire à partir du 5ème passager ?$r$),
(10,76,12,$r$le supplément bagages de 2 € s'applique dans quels cas ?$r$),
(10,76,13,$r$le supplément de réservation immédiate (2 €) s'applique dans quel périmètre géographique ?$r$),
(10,76,14,$r$pour une réservation à l'avance dans la zupc, à quel moment le taximètre est-il enclenché ?$r$),
(10,76,15,$r$le chauffeur peut-il facturer les frais de péage au client pour le trajet en charge ?$r$),
(10,76,16,$r$les frais de retour à vide (péage ou carburant du trajet retour) peuvent-ils être réclamés au client ?$r$),
(10,76,17,$r$lorsque le client prend un taxi en station ou le hèle dans la rue, quand le taximètre est-il mis en route ?$r$),
(10,76,18,$r$pour une prise en charge hors de la zupc (suite à réservation), où peut être mis en route le taximètre ?$r$),
(10,76,19,$r$quel tarif doit être utilisé pendant la course d'approche pour une prise en charge hors zupc ?$r$),
(10,76,20,$r$à partir de quel montant la remise d'une note est-elle obligatoire ?$r$),
(10,76,21,$r$combien d'exemplaires comprend la note remise au client ?$r$),
(10,76,22,$r$combien de temps le double de note doit-il être conservé par le prestataire ?$r$),
(10,76,23,$r$parmi les éléments suivants, lesquels sont obligatoirement imprimés sur la note via l'imprimante connectée au taximètre ?$r$),
(10,76,24,$r$quels éléments sont inscrits manuellement (ou imprimés) sur la note, dont la somme totale ttc ?$r$),
(10,76,25,$r$quelles informations doivent être affichées de manière visible et lisible dans le véhicule taxi (art. 9) ?$r$),
(10,76,26,$r$quelle lettre de couleur verte doit être apposée sur le taximètre après adaptation aux tarifs 2026 ?$r$),
(10,76,27,$r$dans quel délai le taxi doit-il faire modifier la table tarifaire de son taximètre après l'entrée en vigueur de l'arrêté 2026 ?$r$),
(10,76,28,$r$quel arrêté préfectoral l'arrêté du 19 février 2026 abroge-t-il ?$r$),
(10,76,29,$r$quel équipement doit porter la mention « taxi » et s'illumine en vert quand le taxi est libre ?$r$),
(10,76,30,$r$quelle affirmation est vraie concernant le supplément « réservation » hors zupc ?$r$),
(10,74,1,$r$à quel moment le taximètre peut-il être mis en marche hors zupc ?$r$),
(10,74,2,$r$quelles sont les 6 mentions obligatoires de l'affichette taxi ?$r$),
(10,74,3,$r$quelles sont les mentions imprimées obligatoires sur la note de course ?$r$),
(10,74,4,$r$à partir de quel montant la remise de la note est-elle obligatoire ?$r$),
(10,74,5,$r$quelle est la durée de conservation des doubles des notes ?$r$),
(10,74,6,$r$si le client le demande, quelles mentions supplémentaires doivent figurer sur la note ?$r$),
(10,74,7,$r$quelles sont les caractéristiques de la lettre apposée sur le cadran du taximètre après adaptation tarifaire ?$r$),
(10,74,8,$r$quel est le délai pour modifier la table tarifaire du taximètre ?$r$),
(10,74,9,$r$quel est l'objet de l'imc (instance métropolitaine de concertation) ?$r$),
(10,74,10,$r$qui préside l'imc et à quelle fréquence se réunit-elle ?$r$),
(10,74,11,$r$qui est le seul habilité à gérer, attribuer, suspendre ou retirer les ads sur la métropole ?$r$),
(10,74,12,$r$qu'est-ce que le « bissage » et est-il autorisé ?$r$),
(10,74,13,$r$quel document un salarié doit-il présenter lors de tout contrôle ?$r$),
(10,74,14,$r$quelle est la validité du permis de circuler et par qui est-il établi ?$r$),
(10,74,15,$r$quel est le délai pour signaler un changement de contenu du permis de circuler ?$r$),
(10,74,16,$r$quelles sont les couleurs autorisées pour les véhicules taxi ?$r$),
(10,74,17,$r$quelles sont les règles concernant le covering publicitaire sur un véhicule taxi ?$r$),
(10,74,18,$r$qui peut disposer de véhicules de remplacement ?$r$),
(10,74,19,$r$combien de véhicules de remplacement sont autorisés au maximum ?$r$),
(10,74,20,$r$quelle est la date limite pour les demandes de renouvellement de véhicules de remplacement ?$r$),
(10,74,21,$r$comment s'inscrire sur la liste d'attente pour une ads gratuite ?$r$),
(10,74,22,$r$quelle condition d'exercice est requise pour l'inscription sur liste d'attente ?$r$),
(10,74,23,$r$quand doit être effectuée la demande de renouvellement d'inscription sur liste d'attente ?$r$),
(10,74,24,$r$quels documents sont nécessaires pour une 1ère inscription sur liste d'attente (ads gratuite) ?$r$),
(10,74,25,$r$les droits de stationnement sont fixés et perçus par qui ?$r$),
(10,74,26,$r$quelle est la conséquence d'un défaut de paiement des droits de stationnement ?$r$),
(10,74,27,$r$la location-gérance exonère-t-elle le titulaire de sa responsabilité sur l'exploitation de l'ads ?$r$),
(10,74,28,$r$dans quels cas est-il possible de suspendre une ads délivrée avant le 1er octobre 2014 ?$r$),
(10,74,29,$r$à qui doit être adressé le contrat de location-gérance avant enregistrement au service taxis ?$r$),
(10,75,1,$r$quelles sont les pièces à fournir pour le conventionnement cpam ?$r$),
(10,75,2,$r$quel est le forfait de prise en charge pour un transport sanitaire ?$r$),
(10,75,3,$r$combien de kilomètres sont inclus dans le forfait de prise en charge ?$r$),
(10,75,4,$r$quel est le prix du kilomètre au-delà des 4 premiers km (transport sanitaire de jour) ?$r$),
(10,75,5,$r$comment est calculé le tarif de jour pour un transport sanitaire en charge ?$r$),
(10,75,6,$r$comment est calculé le tarif de nuit/dimanche/fériés pour un transport sanitaire ?$r$),
(10,75,7,$r$le tarif d (route enneigée/verglacée) s'applique-t-il aux transports sanitaires ?$r$),
(10,75,8,$r$à partir de quel moment le kilométrage est-il pris en compte pour un transport sanitaire ?$r$),
(10,75,9,$r$quel est l'abattement pour le transport simultané de 2 patients ?$r$),
(10,75,10,$r$quel est l'abattement pour le transport simultané de 3 patients ?$r$),
(10,75,11,$r$quel est l'abattement pour 4 patients ou plus ?$r$),
(10,75,12,$r$quel abattement s'applique en cas de longue distance (≥ 30 km seul) dans un transport partagé ?$r$),
(10,75,13,$r$quelle majoration s'applique pour une hospitalisation avec retour à vide, distance en charge < 50 km ?$r$),
(10,75,14,$r$quelle majoration s'applique pour une hospitalisation avec retour à vide, distance en charge ≥ 50 km ?$r$),
(10,75,15,$r$quel est le montant du supplément pmr pour le transport sanitaire ?$r$),
(10,75,16,$r$les frais de péage sont-ils remboursables pour les transports sanitaires ?$r$),
(10,75,17,$r$combien de temps le transporteur doit-il conserver les relevés de péage ?$r$),
(10,75,18,$r$quels cas nécessitent la majoration hospitalisation retour à vide ?$r$),
(10,75,19,$r$quels transports sont soumis à accord préalable de la cpam ?$r$),
(10,75,20,$r$qui doit signer la facture de transport sanitaire ?$r$),
(10,75,21,$r$si le patient n'est pas en état de signer la facture, que doit faire le transporteur ?$r$),
(10,75,22,$r$dans quels cas l'entreprise peut-elle voir son conventionnement cpam suspendu ?$r$),
(10,75,23,$r$de quel délai dispose l'entreprise pour présenter ses observations suite à une constatation de non-respect ?$r$),
(10,75,24,$r$quelle est la durée maximale d'un déconventionnement ?$r$),
(10,75,25,$r$que doit comporter la trousse de secours obligatoire ? (10 éléments)$r$)
ON CONFLICT DO NOTHING;
