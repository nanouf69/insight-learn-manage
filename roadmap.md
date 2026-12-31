# Roadmap — chantiers ouverts (13/11/2026)
## Sessions JEBABLI — 29/12/2026
- [x] Fusion depuis l'alerte de doublon (accord 17:34, activée par la migration 0388) : bouton « Fusionner avec… », choix du compte à garder, séparation possible ; aucune fiche réelle fusionnée par l'activation. Publication de l'écran par le dirigeant.
- [x] Diagnostic réel en lecture seule : novembre sur Haythem JEBABLI, décembre sur hayhem jebabli ; deux dossiers sans lien, deux comptes, adresses différentes, dates de naissance non confirmées. Les droits de lecture administrateur existent ; aucune inscription modifiée. Contrôle écran réel refusé par le compte disponible (accès cours expiré).
- [x] Attestation FC JEBABLI (réponse 17:28) : refus de modifier les signatures et la règle serveur ; produire l'attestation PDF datée du 17/11/2026 et du 24/12/2026, jours où il a signé, sans écriture en base ni mail.
- [ ] Identité non confirmée (29/12 à 17:23 UTC, « atten je sais pas si c la mem eperosnnes ») : les deux fiches restent séparées, aucune liaison ni fusion. Preuves lues : même nom et même téléphone 0609385289, e-mails différents (haythem_jebabli@hotmail.fr / haithem_jebabli@hotmail.fr), prénoms orthographiés différemment, aucune date de naissance sur aucune des deux fiches.
- [ ] Afficher ensemble les sessions novembre/décembre : le regroupement existant refuse deux comptes et deux adresses. Une liaison administrative de consultation distincte nécessite un accord spécifique ; ne pas fusionner ni désactiver les comptes, ne pas ajouter une inscription fictive ni coder une exception nominative.
## Plusieurs formations pour un même compte — 24/12/2026
- [x] Base (0384, additive) : lien entre dossiers d'une même personne, ajout d'une formation sans compte ni mail, rejeu/doublon/concurrence, bascule élève et administrateur, adresse unique ; 16 contrôles sur base jetable PASS ; fiches réelles relues identiques avant/après.
- [x] Écrans : « Ajouter une formation » et liste des formations sur la fiche CRM, « Mes formations » dans l'espace élève ; 8 parcours navigateur fictifs PASS, 10 tests + 111 voisins PASS, build OK. Envoi automatique des accès et fermeture après attestation adaptés et déployés.
- [ ] Non fait : essai avec le compte réel du dirigeant et un vrai compte élève ; rattachement des anciens dossiers en double (décision un par un) ; relances automatiques et listes/statistiques qui comptent par dossier (à revoir avec le dirigeant) ; bouton « Créer un compte » encore affiché sur un dossier dont le compte est actif ailleurs ; publication.
## Jalons Franck SAINT-FELIX — 14/12/2026
- [x] Validation serveur du module 7 respectée en live, sans fausse équivalence entre quiz ; 45 tests PASS (preuves absentes/refusées, gel inchangé), fiche réelle à 100 % vérifiée à 1280/390 px, build OK ; aucune écriture élève ni publication.
## Résolution automatique du suivi pédagogique — 11/12/2026 17:11 UTC
- [x] Une reprise « Refaire les fausses » à 80 % ou plus marque « Résolu automatiquement », sort la ligne des éléments à traiter sans « Vu, traité », et conserve l'historique écran/PDF ; erreur de typage corrigée, 20 tests ciblés + 16 contrats SQL jetables PASS, contrôle écran fictif 1280/390 px et PDF relu PASS, build OK ; sans publication ni modification des données réelles.
## Test de positionnement : commentaire automatique — 09/12/2026
- [x] Boutons « Tout cocher » retirés ; commentaire par rubrique, alertes et conclusion enregistrés avec les nouveaux tests seulement, affichés dans Contrôle qualité et le PDF ; 10 tests, PDF fictif et parcours PC/mobile fictifs PASS. Non publié, CRM réel non vérifié.
- [ ] Anciens tests : aperçu remis (262 commentaires possibles, 16 tests incomplets), rien modifié — attend la décision du dirigeant.
- [ ] Codes RS : répertoire officiel RS5635 = TAXI / RS5637 = VTC, inversion demandée non appliquée — attend sa confirmation.
## Choix du candidat dans la grille conduite — 09/12/2026
- [x] Menu des apprenants de la même formation/session, reprise de leur propre grille, protection des saisies non enregistrées ; 12 tests et parcours PC/mobile fictifs PASS. Aucun envoi ni écriture réelle ; consultation CRM réelle non prouvée, non publié.
## Import multiple des documents d’inscription CRM — 07/12/2026
- [x] Sélection multiple et glisser-déposer, aperçu, proposition prudente et classement manuel de chaque fichier.
- [x] Enregistrement individuel 10 Mo maximum, succès/échec/reprise sans doublon ni remplacement, progression immédiate et plusieurs fichiers par catégorie ; signature et complétude non fabriquées.
- [x] 40 tests PASS ; trois parcours CRM fictifs 390/768/1280 avec erreur partielle, reprise, rechargement et non-régression ; typecheck/build OK. Rapport docs/import-documents-multiples-crm-2026-12-07.md.
- [ ] Publication et essai administrateur réel : non effectués ; aucune donnée réelle modifiée, réseau des parcours navigateur simulé.
## Finalisation nouveau parcours administratif — 07/12/2026
- [x] Contenu pédagogique + 11 tables de progression/examen protégés côté serveur ; sauvegarde hors ligne vérifiée avant persistance, formulaires non bloqués, anciens/EDOF intacts.
- [x] PNG/JPEG réellement décodés, image non réutilisable entre types de documents, reconnaissance email/anciennes fiches visible sans doublon d’archive, PDF et cases de bienvenue vérifiés.
- [x] 20 SQL + 9 images + 23 autres circuits + 56 frontend PASS ; 6 parcours Chromium fictifs 390/768/1280 et typecheck PASS. Rapport docs/parcours-prerequis-protections-finales-2026-12-07.md. Réel relu : activation false, 0 fiche versionnée, 0 preuve écrite ; fonctions déployées.
- [ ] Publication frontend et revue réelle CRM administrateur : non effectuées ; activation maintenue désactivée. Tests production volontairement non exécutés, aucune mutation réelle.
## Contrôle exhaustif des factures CPF — 04/12 19:24 UTC
- [x] Quatrième onglet : chaque numéro FACTURE distinct sélectionné, originaux, preuves, constats prudents, filtres et CSV ; aucune écriture financière.
- [x] 112 tests PASS ; quatre onglets, 336/336 factures fictives, filtres/CSV et dernières colonnes à 320/390/768/1280 PASS ; parcours existant PASS. Rapport docs/controle-toutes-factures-cpf-2026-12-04.md ; frontend non publié, données réelles et session admin non revérifiées.
## Fenêtre comparateur CPF — 04/12 19:19 UTC
- [x] Fenêtre 98vw/95vh, plein écran/restaurer, défilement haut synchronisé avec flèches, en-têtes fixes et toutes colonnes accessibles ; affichage seul.
- [x] Trois onglets et chaque colonne jusqu’à CRM testés à 320/390/768/1280 px, plein écran/restaurer et en-têtes au bas des longues listes PASS ; 91 tests PASS, build OK. Contrôle sécurité actualisé : aucun critique, deux avertissements préexistants sur supports de cours ; publication demandée après tests.
## Identités et numéros CPF / CRM — 04/12 19:12 UTC
- [x] Colonnes destinataire/apprenant et numéros CRM/CPF/dossier séparées, originaux et CSV intacts ; rapprochement exact seulement.
- [x] Audit réel lecture seule : compteurs 79/54/465 reproduits, absences inchangées, aucune paire de format expliquant les absences ; 132 tests PASS et navigateur fictif 320/390/768/1280 PASS. Rapport docs/cpf-identites-numeros-2026-12-04.md ; consultation UI réelle refusée, frontend non publié.
## Vidéos MP4 dans les cours — 04/12 18:54 UTC
- [x] Dépôt MP4 privé, support additionnel dans fichiers et lecture intégrée admin/apprenant ; lecture sans preuve de progression, original vidéo conservé si retiré du cours, supports existants inchangés.
- [x] Format/limite 50 Mo, 23 tests PASS, dépôt/sauvegarde/lecture T3P fictifs à 390/1280 PASS ; aucun cours réel modifié. Consultation admin réelle non prouvée (session reçue redirigée vers accès cours expiré) ; frontend à publier. Rapport docs/videos-mp4-cours-2026-12-04.md.
## Correction manuelle des liens CMA — 04/12 18:39 UTC
- [x] Journal append-only et projection effective partagée ; action sur lignes déjà liées et alertes, confirmation et readback ; sauvegarde future enrichie sans changer les anciens curseurs.
- [x] SQL jetable PASS, 94 tests PASS, parcours fictif complet et consultation BENACHOUR réelle à 390/1280 PASS ; zéro correction réelle, date/heure/lien intacts. Site publié : 23 fichiers JS inspectés, nouveau circuit absent ; frontend à publier. Rapport docs/rapprochement-cma-2026-12-04.md.
## Paiements personnels et autres financements — 04/12 18:30 UTC
- [x] Onglet principal lecture seule, preuves exactes et soldes hors CPF, filtres facturation/encaissement, détails et CSV. Mixte/avoirs sans allocation restent non quantifiés ; déclarations sans reçu non comptées.
- [x] 128 tests PASS, parcours fictifs 320/390/768/1280 PASS ; rapport docs/paiements-personnels-2026-12-04.md. Aperçu non publié, session admin/pièces réelles non vérifiées ; aucune écriture financière.
## Périmètre CPF client facturé — 04/12 18:25 UTC
- [x] Client Caisse des Dépôts partagé par les trois onglets, trois variantes réelles vérifiées ; 132 lignes classées professionnel précédemment omises. Aucun identifiant client fiable ni dossier CPF dédié trouvé ; ambiguïtés explicites, identité non inventée, aucune écriture financière.
- [x] 90 tests PASS et navigateur fictif 320/390/768/1280 PASS ; rapport docs/perimetre-cpf-caisse-depots-2026-12-04.md. Aperçu non publié, fichier et session admin réels non vérifiés.
## Complément écarts CPF / CRM — 04/12 18:18 UTC
- [x] Troisième onglet détaillé, comparaisons de même nature au centime, catégories et export ; aucune écriture financière. Dossier CPF dédié absent = différence non quantifiée, jamais inventée.
- [x] 73 tests PASS, parcours fictifs 320/390/768/1280 PASS, deux listes préservées ; rapport docs/ecarts-facturation-cpf-2026-12-04.md. Aperçu non publié ; fichier et session admin réels non fournis.
## Contrôle factures CPF par export de règlements — 04/12 18:00 UTC
- [x] Import UTF-8 « ; », périodes explicites et originaux immuables administrateur/SIRET ; migrations 0349/0350 appliquées et relues, zéro export réel ; doublons/chevauchements non destructifs.
- [x] Deux listes, année/date émission, avances/écarts distincts et export CSV ; aucune facture/paiement modifié. Identité reste Non identifié sans référence CPF CRM dédiée ; autre SIRET non comparé sans périmètre prouvé.
- [x] 72 tests ciblés, 17 contrôles PostgreSQL jetable, parcours fictifs 320/390/768/1280 et entrée page 390/1280 PASS ; originaux CSV identiques octet pour octet, compilation OK. Rapport docs/controle-factures-cpf-2026-12-04.md ; frontend non publié, fichier/session admin réels non vérifiés.
## Rapprochement par nom ou prénom — 04/12 17:53 UTC
- [x] Proposer les fiches de même nom ou prénom et permettre une recherche sur les deux champs, sans choix ni rattachement automatique ; erreurs de lecture bloquantes.
- [x] 23 tests ciblés PASS ; recherche, choix et confirmation sur fiches fictives à 390/1280 px PASS ; aucun débordement ni écriture réelle. Compilation automatique OK ; aperçu uniquement, sans publication.
## Planning pratique responsive — 04/12
- [x] Carte pleine largeur et navigation par date sur mobile/tablette ; grille desktop et fonctionnalités inchangées.
- [x] Tests isolés PASS à 320, 375, 390, 430, 768 et 1280 px ; navigation/champs/émargement/ajout fictifs et grille 7 colonnes vérifiés, 58 tests ciblés PASS, aucune donnée réelle modifiée.
## Engagement modules e-learning du dossier de bienvenue — 04/12
- [x] Case obligatoire avant signature, source commune et archivage texte/version/date/signature dans le dossier existant ; lecteurs CRM/PDF fidèles, aucun ancien dossier réel modifié.
- [x] 34 tests ciblés PASS ; mobile/tablette avec transport fictif, signature dessinée, archive unique et téléchargement sans deuxième dépôt PDF ; PDF rendu inspecté.
- [ ] Déploiement du contrôle de sauvegarde et publication : non effectués sans autorisation ; lecture CRM connectée réelle bloquée par session demandeur redirigée vers compte cours expiré. Rapport docs/bienvenue-obligation-elearning-2026-12-04.md.
## Matrice officielle Qualiopi I7 — 02/12 18:14 UTC
- [x] Référentiel consolidé + annexes CMA relues ; 108 entrées de transcription (pas compétences indépendantes), 78 fichiers/1 346 pages-diapos extraits, périmètres TAXI/VTC/TA/VA identifiés.
- [x] 270 lignes : 100 complètes, 148 partielles, 22 non vérifiées, aucun manque absolu établi ; 648 références de questions ; versions propres aux passerelles et limites graphiques/pratiques explicites.
- [x] Nouvelle preuve I7, 11 fichiers privés et 270 lignes enregistrés/relus exactement ; 54 anciennes lignes et statut I7 intacts, 62 états de cours inchangés ; écran filtres/export et discours préparés sans publication. Rapport docs/qualiopi-i7-matrice-2026-12-02.md.
- [x] 11 tests ciblés, filtres PC/mobile et exports isolés PASS ; Excel relu et 83 pages PDF rendues/inspectées ; nouvelles pièces contrôlées par taille/ETag, archives préalables relues octet par octet.
- [ ] Ouverture finale I7, liens privés et impression discours depuis vraie session admin : bloqués par accès demandeur redirigé vers compte cours expiré au 30/04/2026 ; aucun droit élargi. Publication nouvelle interface non effectuée.
## Signatures obligatoires documents importants — 02/12 18:03
- [x] Expliquer la protection supplémentaire après « pas compris » ; aucun accord serveur déduit.
- [x] Zones de signature propre sur projet professionnel, test, évaluation et CGV/RI ; analyse/public/dossier contrôlés, brouillons autorisés, anciens intacts.
- [x] Refus vide/clic et acceptation tracé souris/tactile vérifiés sur formulaire isolé PC/mobile, contrôles client et autosave testés ; correctif aperçu, aucune remise élève réelle ni publication. Inventaire docs/signatures-documents-importants-2026-12-02.md.
- [ ] Protection anti-contournement serveur : attend autorisation explicite, aucune migration ni activation effectuée.
## Consolidation Qualiopi I8/I22/I27 — 01/12/2026 23:14 UTC
- [x] I8 : session du 29/06 et pré-informations retrouvées ; 46 tests avant entrée mais aucune validation avant début, trois `signatureAdmin=false` ; statut corrigé à documenté, 242 liens relus.
- [x] I22 : évaluation dirigeant, plan Meryem, compétences Albert et deux exploitations de veille reliés ; aucune participation externe inventée, statut conforme interne maintenu, 13 liens.
- [x] I27 : mail de septembre avec pièce jointe et cinq DOCX privés de mars retrouvés ; 800 €/16 h rapprochés de l'agenda sans preuve complète des heures, statut conforme interne avec réserves, 29 liens.
- [x] Relecture sans doublon ; I3/I30/I31, autres modules, site, emails et historique Rim inchangés. Rapport `docs/qualiopi-consolidation-i8-i22-i27-2026-12-01.md`.
## Quatre défauts de l'audit — 27/11
- [x] Préserver les ajouts pendant un flush Bilan et leur reprise après reload ; ancienne réponse remplacée non renvoyée.
- [x] Confirmation tardive du quiz : même compte/brouillon/version/réponses, une seule remise ; saisie plus récente protégée.
- [x] Révision archivée proposée uniquement sur choix explicite, résultat initial conservé.
- [x] Feuille masquée refusée explicitement sans mutation ; conflit relu, aucun faux succès lié au masquage.
- [x] 32 régressions PASS, PC/mobile fictifs PASS, Deno check et build automatique OK ; 312 fichiers exécutés, quatre assertions textuelles de l'audit toujours en échec, découpage d'un cinquième test ajusté puis 51/51 ciblés PASS ; diffs inspectés, aucun SQL, donnée réelle ni déploiement.
## Feuille pratique sans après-midi — 26/11 17:13
- [x] Suppression du créneau après-midi inventé dans le résumé et les nouveaux PDF du planning quand le champ est vide ; signatures historiques et données enregistrées conservées.
- [x] Revue des autres lecteurs : calendrier, feuille session pratique, individuel/lot, ZIP et feuille élève corrigés ; PC/mobile et PDF fictif vérifiés, 48 tests ciblés. Inventaire dans docs/emargement-matin-seul-2026-11-26.md ; aucun envoi/publication/écriture réelle.
- [ ] Autorisation serveur inscription pratique sans réservation : SQL peut reprendre l'après-midi de la session ; migration et tests de droits dédiés attendent accord distinct, aucune activation ni changement de droits.
## Adresse facture Farouk — 26/11 16:49
- [x] Demande 17:10 : confirmation de suppression distingue mail du dossier existant et destinataire facture non enregistré ; lecture seule et accès direct à la vérification, aucun enregistrement/envoi automatique.
- [x] Demande 17:01 : mail financeur confirmé sans attente inutile du dossier, relecture explicite après erreur, saisie manuelle protégée des alertes tardives ; tests PC/mobile fictifs et 59 Vitest PASS. Aucune nouvelle confirmation demandée, aucune activation présumée.
- [x] Adresse enregistrée de la facture retrouvée en lecture seule ; champ postal ajouté dans Modifier la facture sans mutation ni remplacement par les coordonnées actuelles du dossier.
- [x] 14 tests et formulaire fictif PC/mobile vérifiés, build OK ; accès réel au formulaire non prouvé. Audit des autres lecteurs dans docs/facture-adresse-postale-2026-11-26.md.
- [x] Accord 16:53 : prochaines créations individuelles/FC, brouillons locaux, aperçus et PDF/envois partagent l'adresse du destinataire ; PDF FC futurs utilisent la ligne enregistrée, anciens adaptateurs inchangés. Tests JS/SQL jetables, PDF extraits et parcours fictif PC/mobile vérifiés ; sans envoi/publication.
- [ ] Activation ciblée collective/électronique : candidat SQL sans modification de lignes + fonction électronique préparés/testés, attend autorisation explicite ; aucune migration/déploiement appliqué. Accès réel de création non prouvé, aucun dossier réel créé.
## SIRET centre — 26/11 15:57
- [x] Mentions du centre corrigées dans les modèles devis/documents futurs ; générateurs facture déjà corrects, clients/financeurs et historiques conservés. Quatre anciennes signatures de modèles de convocation retirées par le rendu existant, aucune écriture en base.
- [x] Tests ciblés et extraction des PDF fictifs ; état aperçu vérifié, sans publication. Rapport docs/siret-centre-2026-11-26.md.
- [ ] Pied de mail send-notification-admin corrigé dans le code, activation attend autorisation de déploiement ; neuf anciennes adresses d’offres CPF hors correction des mentions documentaires, destinations à vérifier séparément.
## Exhaustivité lettre CMA — 26/11 15:44
- [x] Source partagée avant rendu lettre/liste, union par ID, VA conservé et inconnu visible ; Ayoub BENAKKI admis retrouvé, ajout CMA déjà enregistré conservé. Aucun dossier/envoi/publication modifié.
- [x] 33 tests PASS et PC/mobile simulés 50/50 noms dans les deux listes, build OK ; consultation réelle refusée par le rôle disponible, aucune permission élargie. Rapport docs/cma-lettre-exhaustivite-2026-11-26.md ; territoire/inscription à vérifier toujours bloquants.
## Autorité serveur après relecture BENTAYEB — 26/11 15:36
- [x] Carte sans second veto, compteur partagé RPC prioritaire, parent incomplet non contourné, projection CRM stricte ; aucun SQL/contenu/ticket modifié.
- [x] 98 tests ciblés et PC/mobile simulé : Terminé 12/15, Formules ouvert à 4 %, build OK ; lectures réelles inchangées. RPC et connexion réelle BENTAYEB non revérifiés (rôle SQL refusé/session élève absente). Rapport docs/bentayeb-progression-2026-11-26.md, sans publication.
## Prestations et notifications des factures — 26/11 15:26
- [x] Neuf prestations dans Modifier la facture et PDF ; sauvegarde CAS + versions privées, original/rattachements/paiements conservés. Migration 0296 et service d’envoi dédiés actifs, interface en aperçu non publiée.
- [x] 19 Vitest, contrats PostgreSQL versions/rattachements et deno check PASS ; PC/mobile sauvegarde/relecture/erreur/réessai/annulation/historique simulés PASS, build OK. Aucun mail ni facture réel de test ; réception réelle non vérifiée, destinataire à confirmer. Rapport docs/factures-prestations-notifications-2026-11-26.md.
## Cohérence progression BENTAYEB — 26/11 15:08
- [x] Cause reproduite : journal historique admin masqué par RLS côté apprenant (657/842 contre 839/839 centre). Migration 0295 lecture seule appliquée, journal privé ; projection commune et reprise visible après erreur, aucun dossier/contenu/ticket écrit.
- [x] 79 Vitest PASS, parité PostgreSQL jetable PASS ; contrat validation 25 scénarios, 17 exécutés PASS/8 anciens candidats ignorés. Build OK ; dossier avant/après inchangé. Parcours réel non prouvé : session disponible rôle user, pas admin ; rôle SQL authenticated non assumable. Rapport docs/bentayeb-progression-2026-11-26.md.
## Rattacher d’autres apprenants à une facture — 26/11 14:48
- [x] Ajouts multiples persistants dans Modifier la facture, sans remplacer l’apprenant initial ni modifier montants/paiements ; contrôles admin et confirmation par relecture.
- [x] 9 Vitest PASS, contrat PostgreSQL jetable PASS, PC/mobile et réessai/rechargement simulés PASS, build OK ; aucune écriture réelle exécutée par les tests ni publication. Lecture finale : Farouk BENABBAD réellement rattaché par un autre compte admin à 15:01 UTC, facture 20260724001 toujours 200 € et apprenant initial conservé.
## Facture commune — 26/11 14:36
- [x] Brouillon distinct pour au moins deux apprenants sélectionnés, destinataire confirmé, lignes figées et total exact ; factures existantes séparées, création/réessai atomiques et réservés à l’admin.
- [x] Session, Comptabilité et PDF complet : 8 Vitest + 14 scénarios PostgreSQL jetables PASS ; formulaire PC/mobile vérifié, sauvegarde/relecture et PDF simulés. Aucune facture réelle créée ni envoi/publication ; parcours réel non testé. Structure additive appliquée au service partagé.
## Pratique VTC — PDF Lyon et QCM 2 (26/11)
- [x] Règle 10:52 préparée : seuil 138 nouvelle cohorte, historique 99 ; 61 Vitest et 10 SQL jetables PASS, garde client/serveur, acquis/source intacts. Rapport docs/quiz-lyon-cohorte-publication-2026-11-26.md.
- [ ] Publication ciblée : bloquée par absence de promotion d’un candidat isolé et commit public non fourni ; base locale provisoire 7880b5850, delta huit fichiers + SQL préparé, HEAD conservé. PDF authentifié actuel non revalidé (403 direct) ; aucune activation/publication globale.
- [x] Rectification 09:46 : accès/imports/exception QCM retirés du module 8 ; banque et revue conservées non intégrées, aucune route pour l’ouvrir ; PDF seul sur cours existant. 58 tests PASS, PC/mobile PDF et absence QCM vérifiés, build OK ; zéro production/publication.
- [x] Rectification 09:41 : PDF sur cours existant ; QCM 2 séparé en mémoire, hors pages/jalons, sans tentative ni écriture ; 59 tests PASS, PC/mobile vérifiés, HTTP 200 PDF exact, build OK. Historique et autres lots conservés, aperçu uniquement.
- [x] 76 questions comparées au quiz serveur de 99 questions : 39 QCM nouveaux, 37 objectifs déjà couverts exclus, ancien quiz intact.
- [x] Rattachement source/projection préparé, PDF HTTP 200 identique ; PC/mobile lecture/download et 39/39 réponses fictives remises/rechargées ; 57 tests PASS, build OK.
- [ ] Publication désormais demandée au tour 10:52 : blocage technique ci-dessus ; outil publie tout HEAD dont correctifs du bilan non autorisés. Parcours authentifié officiel reste non prouvé. Rapport actuel docs/quiz-lyon-cohorte-publication-2026-11-26.md.
## Corrections techniques du bilan — 26/11/2026
- [x] Suite du lot après 09:05 : quatre protections stockage ajoutées (JSON/entrée illisible, conservation octets, quota avant ACK) ; 148/148 Vitest PASS.
- [x] Restauration fidèle types/NULL/PK : 39 tables, 478 colonnes capturées, index UNIQUE module_id vérifié, chaque SHA-256 et lignes restaurées comparés ; transport fictif, pas de restauration réelle.
- [x] Candidats testés avec gardes capturés : lot505-catalogue 2/2, sync-identite-catalogue 3/3 ; activation off, aucune réponse/remise réelle.
- [x] Six RPC 7/7 ; sync 11/11 dont 7 hérités ; import admin/service réellement parcouru sur fictifs, même tentative et réponses exactes.
- [x] I21 souris/tactile PC/mobile : refus sans preuve, même opération au réessai, PDF/download identiques ; débordement lecteur corrigé et contrôlé.
- [x] Sauvegarde : reprise bornée et curseur composé, couverture additive, export/restauration PostgreSQL jetables (16 tests) ; aucun export réel lancé.
- [x] Réponses : refus figés/backoff/propriété préservés, opérations durables et Web Lock ; tests réseau, expiration/reconnexion et rechargement, sans purge.
- [x] Examens : null.nonPassee et helper de statut sécurisés, absence de version distincte d'expiration ; EB1/3/5 PC/mobile, aucune note inventée.
- [x] Sécurité : candidat six RPC et matrice SQL jetable 6/6 ; aucune ACL réelle modifiée.
- [x] Quatre copies 505 : SELECT avant/après identiques ; tests catalogue 9/9, activation 8/8, parcours fictifs A–F 6/6 ; candidat append-only avec préconditions, aucune remise fabriquée.
- [x] Corrections partagées : 290 liens équivalents, 167 attentes équivalentes/43 différentes ; 2 références désalignées localisées, candidat ciblé ; suite SQL 10/10 (6 hérités + 4 spécifiques), aucun lien réel créé.
- [x] I21 : readback/PDF/preuve et garde clic concurrent ; 3 tests UI + PC/mobile fictifs, signatures existantes intactes.
- [x] Rapport exact : docs/incident-bilan-2026-11-26.md ; 144/144 tests ciblés et build OK.
- [ ] Activation serveur/cron/écrans : attend l'accord sur le delta précis ; export réel complet et accès authentifiés réels non prouvés avant activation, aucune publication globale permise.
- [x] Deux vrais onglets Chromium : 2 opérations exactes, une seule requête simultanée, ACK conservé après reload ; aucun trafic backend réel.
- [ ] Activation 505/références : attend revue du delta ; tests avec paramètres fictifs et gardes capturés PASS, relecture des préconditions exactes requise à l'activation ; reprise exige le clic/revue de l'élève concerné, jamais une remise administrative.
- [ ] Safari sans Web Locks/stockage privé et capture physique iPhone : non prouvés ; limites d'activation documentées.
## Preuves Qualiopi I22/I32 — 25/11/2026 18:14 UTC
- [x] Enregistrer sans doublon « 32.docx » (I32) et « CCF_000546(1).pdf » (I22) comme pièces reçues/inspectées dans ChatGPT, originaux binaires non transférés, avec réserves et métadonnées complètes.
- [x] Rattacher uniquement des exemples CRM réels à I32, conserver les deux exemples existants et expliciter l'absence de preuve d'analyse ou d'efficacité lorsqu'elle n'est pas démontrée.
- [x] Prévoir le dépôt privé append-only des deux originaux et le suivi trimestriel dans l'outil existant, sans date arbitraire ni changement automatique de conformité.
- [x] Relire les enregistrements, tester les contrôles ciblés et fournir le bilan précis des preuves, réserves et limites : 19 tests PASS, build OK ; dépôt réel non effectué faute de binaires.
- [ ] Dépôt réel des deux originaux et confirmation de la date manuscrite : bloqué par les binaires non transmis ; bilans trimestriels et justificatifs à enregistrer lorsqu'ils existeront.
## Frais CMA TAXI/VTC 2027 — 25/11
- [x] 28/11 : trois tarifs datés dans les six introductions (246 €, 171 €, 120 € dès le 01/01/2027) ; seuls les textes Cloud 1/32 enregistrés avec CAS/readback, quiz de repassage et corrigés inchangés, historiques/progression préservés ; 17 tests, typecheck/build PASS, rapport docs/cma-tarifs-2027-introductions-2026-11-28.md ; aucune publication. Écran élève réel non prouvé (compte expiré).
- [x] Inventaire code/Cloud et 192 documents locaux ; 241 historiques/identifiants distingués, repassages environ 240 € non assimilés à l'examen complet.
- [x] 246 € daté préparé introductions 1/26, étapes 4/5, estimation CRM et trois modèles mails ; cours bienvenue Cloud 1 ajouté avec journal avant/après ; aucun paiement/document signé/publication.
- [x] 26 tests ciblés PASS, huit vues Introduction fictives PC/mobile, étapes 4/5 et build OK ; 62 modules comparés (seul 1 change), 383 versions inchangées. Bilan docs/cma-tarif-2027-2026-11-25.md.
- [ ] Repassages environ 240 € : preuve d'application du tarif 246 € au repassage manquante ; aucun corrigé inventé. Vues CRM/apprenant réelles : session disponible expirée ; emails préparés non déployés, médias externes non exhaustivement OCRisés, aucune publication autorisée.
## Candidats à former — date théorique et pratique signée (25/11)
- [x] Date d’examen théorique modifiable par candidat dans les tableaux VTC/TAXI, enregistrement relu ; 8 tests ciblés, 40 tests avec règles voisines et choix simulé connecté PASS, aucun dossier réel modifié.
- [x] Pratique effectuée seulement avec signature d’émargement valide à la date de la session ; présence seule insuffisante. Session réelle relue PC/mobile : 70 à former, 1 pratique signée, aucune donnée historique modifiée ni publication.
## Parcours de signature Albert AKONO — 24/11 19:15
- [x] Troisième document confirmé : enquête de satisfaction formateur (I30), sans validation automatique de l’indicateur.
- [x] Réutiliser le lien sécurisé existant sans écraser la justification ni les signatures ; un seul nouvel email regroupant les trois documents, sans doublon de justificatif isolé.
- [x] Préparer le contrat-cadre avec identités/tarif/clauses confirmés, collaboration depuis 2021 à confirmer et aucune heure historique attestée.
- [x] Préparer signatures manuscrites séparées, consentements, horodatage serveur, PDF immuables, intégrité, audit, statuts et accès privé/idempotent.
- [x] Préparer remontée CRM Albert et rattachements Qualiopi 21/27/30 pertinents sans conformité automatique.
- [x] Tester mobile/souris, erreurs, idempotence et immuabilité ; fournir lien/aperçu avant envoi, sans nouvelle publication ni modification cours/élèves.
- [x] Contenu validé ; 9 règles Vitest, 8 scénarios Deno, 12 tests compétences, 6 tests email et 9 protections SQL/restauration indépendante jetable PASS ; parcours fictif PC/mobile et reprise après erreur PASS. Migration 0282 appliquée, fonction déployée, trois documents réels préparés sans signature, invitation inchangée.
- [x] Publication vérifiée PC/mobile : trois documents actifs, aucun envoi de test. Un seul email fournisseur confirmé le 24/11 à 19:32 UTC ; CRM et audit vérifiés. Aucune signature créée par les tests.
## Audit Qualiopi I27–I29 — 24/11 17:58
- [x] Guide officiel V10 et décret relus : I27 sous-traitance/portage, I28 réseau pour périodes en situation de travail, I29 insertion/poursuite d’études spécifique CFA ; décalage des libellés CRM confirmé, aucun code modifié.
- [x] I27 À compléter : intervenants externes et affectations vérifiés, contrats/traçabilité RNQ et pilotage manquants ; franchise non assimilée, original non relu, 15 preuves distinctes.
- [x] I28 Non applicable : programmes et conduite avec formateur vérifiés sans stage/AFEST/PFMS ; TA/VA = passerelles, 97 sessions pratiques non assimilées à des périodes en entreprise, 9 preuves.
- [x] I29 Non applicable confirmé : indicateur CFA, emploi éventuel d’une alternante distinct ; candidature web non probante d’embauche, 4 preuves.
- [x] Statuts et compteurs relus, zéro doublon/orphelin, sources avant/après identiques ; rapport docs/qualiopi-27-29-audit-2026-11-24.md. Aucun cours/élève modifié, envoi ni publication.
## Qualiopi après 21 — 24/11 16:49
- [x] I26 — 24/11 17:41 : Conforme créé sur référent + réseau actuel vérifié ; PDF déclaré non détenu, cinq preuves, coordonnées publiques MDPH/RHF/FIPHFP obsolètes signalées et références officielles actuelles enregistrées. Rapport docs/qualiopi-26-reseau-handicap-2026-11-24.md.
- [x] I25 — 24/11 17:38 : Conforme créé après revue du guide p32 ; déclaration formalisée, usages IA/e-learning/chronométrage/multimédia/relances prouvés, remédiation intégrée et projets non publiés distingués. 13 preuves distinctes ; rapport docs/qualiopi-25-innovations-pedagogiques-technologiques-2026-11-24.md.
- [x] I24 — 24/11 17:35 : Conforme créé après revue ; déclaration formalisée, 7 liens initiaux conservés, 6 nouvelles fiches et 3 références existantes rattachées ; rapport docs/qualiopi-24-veille-metiers-competences-2026-11-24.md.
- [x] I23 — 24/11 17:29 : déclaration dirigeant et trois références supports enregistrées ; deux avant/après prouvés (Gestion seuils 2026, Sécurité amendes 2025), T3P registre présent sans changement précis revendiqué. 16 preuves distinctes, aucun doublon, modules 2/10 inchangés. Statut À compléter conservé uniquement pour le justificatif de dépôt des comptes annuels ou exemption applicable ; aucun export ChatGPT exigé. Rapport docs/qualiopi-23-exemples-veille-2026-11-24.md.
- [x] 32 statuts relus ; 22/23 approfondis et enregistrés À compléter avec 7/5 références ; première passe 24–32, 93 nouvelles fiches/104 liens, sources avant/après identiques, aucun envoi/publication. Rapport docs/qualiopi-22-32-revue-2026-11-24.md ; ordre officiel 27/28 différent des libellés app signalé, non modifié.
- [ ] Conclusions finales : 22 attend traces réelles de professionnalisation et périmètre social ; 23 attend seulement le justificatif de dépôt des comptes annuels ou le fondement d’exemption applicable ; 24, 25 et 26 Conforme avec réserves conservées ; 27 À compléter, 28 et 29 Non applicables ; 30–32 à approfondir selon sources disponibles. Aucune nouvelle pièce arbitraire imposée.
## Envoi individuel Albert — 24/11 16:47
- [ ] Envoi réel autorisé mais refusé HTTP 401 : aucune session jointe ; session propre du demandeur retrouvée, rôle user et non admin. Nécessite session CRM administrateur autorisée ; aucune élévation, aucun fournisseur contacté ni publication. Trace d’échec rattachée I21, rapport docs/albert-envoi-2026-11-24-1647.md.
## Preuves Qualiopi systématiques — 24/11 16:44
- [x] Règle durable enregistrée et relue ; I12 175 références, I21 18 après ajout idempotent de l’invitation Albert vérifiée/non remise/non validée ; deux statuts À compléter conservés, aucun envoi ni donnée élève modifiés. Limites des circuits consignées dans docs/qualiopi-preuves-systematiques-2026-11-24.md.
## Règlement prospectif — décision 24/11 16:41 UTC
- [x] Décision consignée, projet d’information abandonné et conservé ; aucun mail/notification/nouvelle confirmation aux inscrits actuels. Version selon création du dossier, ancien non signé = vingt articles ; 11 tests PASS. I12 réévalué À compléter, réserve de mise en œuvre effective et aucune nouvelle signature obligatoire.
- [ ] Mise en ligne du filtre prospectif : publication contrôlée requise, publication globale non autorisée ; aucune modification de l’autorisation Albert.
## Demandes annuelles de compétences formateurs (24/11 16:30)
- [x] Moteur préparé : 12 mois calendaires après validation responsable, première demande sans validation, contrats tous couverts, inactifs/inconnus exclus ; 13 tests Vitest PASS.
- [x] Suivi annuel CRM aperçu lecture seule, modèle mail + transport injecté, SQL candidat atomique/append-only non appliqué ; 8 tests PostgreSQL jetable et PC/mobile fictifs PASS, aucune écriture réelle/envoi/publication.
- [x] Lien Albert relu GET réel 200, brouillon et échéance 24/12 inclus ; docs/competences-annuelles-preparation-2026-11-24.md.
- [ ] Installation/activation réelle : restauration indépendante et accord de publication/activation requis ; adaptateur email, tâche quotidienne et révocation persistante non installés. Activité non représentée en base : décisions responsables à enregistrer lors de l’installation, aucune déduction automatique des anciens créneaux.
## Règlement SERVICES PRO article 21 / compétences Albert (24/11)
- [x] RI v2 avec article 21 seul, vingt articles/CGV exactement conservés ; snapshot et relecture nouveaux formulaires, anciens inchangés, message non envoyé. 133 acceptations/MD5 identiques, 8 tests règlement et PC/mobile fictifs PASS.
- [x] Preuve f1c4cfc9 rattachée et relue indicateur 12 ; manque documentaire levé, À compléter maintenu faute de publication/diffusion, sources intactes.
- [x] Invitation Albert AKONO créée sans mail, service dédié actif, token expirant 25/12 00h Paris, fichiers privés, CAS/remise et avis responsable séparé. 12 Deno + 33 signatures régression PASS ; GET réel 200, refus 400/401/404, vrai formulaire PC/mobile chargé. Aucun dossier rempli ni compétence validée, rapport docs/reglement-services-pro-albert-2026-11-24.md.
- [x] Information des inscrits annulée par décision 24/11 16:41 UTC ; projet conservé mais non exécutable, aucune diffusion présumée. Page Albert vérifiée sur site publié au tour précédent, autorisation mail individuelle conservée (aucun envoi réalisé).
- [ ] Dépôt/remise Albert et décision responsable réels : attend déclaration/pièces réelles et session administrateur existante ; compte disponible rôle user, accès refusé, aucun droit élargi.
## Actualisation des fiches élèves (24/11)
- [x] Fiche et indicateurs relus après invalidation/enregistrement confirmé, reprise et événements existants ; rafales regroupées, ancien dossier ignoré, saisie modules conservée. 9 tests PASS, build OK, fiche réelle Mohamed HAMID ARGA PC/mobile : retour écran → nouvelles lectures HTTP 200, zéro erreur ni débordement. Aucun dossier écrit ni publication ; changement réel inter-appareils non testé.
- [ ] Actualisation immédiate des signatures/informations depuis un autre appareil : tables absentes de la publication temps réel ; activation serveur bloquée par la restauration indépendante non vérifiée, aucune migration automatique.
## Supports TAXI — Cours et exercices, partie Locale (24/11)
- [x] Trois PowerPoint « corrigé » Locale 1/2/3 (17/15/17 diapositives) remplacés en affichage module 10 (cours 10016–10018), PDF régénérés fidèles une page par diapositive, pointeurs 20261124 ; fichiers du 27/10 conservés. 19 tests PASS, build OK, six fichiers relus en HTTP 200, vue apprenant réelle controlée sur les trois parties ; aucune publication.
## Sécurité — cinq alertes RLS (23/11)
- [x] Revue transversale complémentaire : écrans/services et 34 fonctions directes + chaîne replay/import relus ; écarts graves publication/finalisation/import/purge/replay signalés, aucune opération dangereuse appelée, rapport sécurité actualisé.
- [x] Migration 0281 réellement appliquée après tests : propriétaire QRC/colonnes, audit serveur, refus admin/colonnes, flags minimaux, version admin ; 10 tests RLS + 15 EB3 PASS, lectures API réelles, cinq empreintes avant/après identiques, cinq alertes absentes, aucune publication. Rapport docs/securite-cinq-alertes-rls-2026-11-23.md.
- [ ] Vérification écrite réelle après migration : non effectuée pour préserver dossiers/preuves ; comptes techniques isolés autorisés nécessaires, matrice écriture prouvée sur copie jetable.
- [ ] Audit hors cinq politiques : 3 alertes scanner + 287 observations linter, notamment chaîne SECURITY DEFINER finalisation/propriété ; périmètre supplémentaire et tests isolés requis, aucun élargissement automatique.
## Planning pratique — choix 3 ou 4 candidats (23/11)
- [x] Mail test VTC/TAXI : adresse unique saisie, aperçu fictif sans lien candidat/ID dossier, transport existant, confirmation réelle exigée. 6 tests + 2 parcours fictifs PC/mobile PASS, build OK ; aucun mail réel envoyé, réception et écran CRM connecté non vérifiés (compte disponible expiré), aucune publication.
- [x] Dernière session passée par défaut dans Examen et Réussite (17 novembre au 23/11), présente dans les deux sélecteurs ; inscriptions futures inchangées. 12 tests PASS, build OK ; écran réel non vérifié (compte disponible expiré), aucune donnée modifiée ni publication.
- [x] Numérotation indépendante VTC/TAXI (mercredi 18 novembre = 1er VTC), date en toutes lettres, confirmation du retour serveur et erreur visible ; 17 tests PASS, build OK. Lecture réelle confirme les choix VTC/TAXI et capacité 4 déjà stockés. Vérification écran/sauvegarde réelle bloquée par le compte disponible expiré ; aucune date/réservation modifiée, aucune publication.
- [x] Détail visuel des journées en trop/manquantes par TAXI/VTC et journées libres séparées, sans modification des dates/réservations : 12 tests PASS, build OK ; vérification écran admin bloquée par le compte disponible redirigé vers cours-public (accès expiré), aucune publication.
- [x] Choix 3/4 partagé Candidats/Planning, journées/places et portail candidat alignés, réservations inchangées ; 16 tests + PC/mobile fictifs PASS, build OK, aucune publication. Rapport docs/planning-capacite-3-4-2026-11-23.md.
- [ ] Vérification réelle choix/sauvegarde/relecture CRM : compte demandeur redirigé vers cours-public, accès administrateur nécessaire ; aucun réglage réel écrit.
## Émargements Thomas FC VTC (23/11)
- [x] Accord explicite 16:18 UTC : compte existant rattaché au dossier novembre, lien append-only de consultation des preuves octobre, journal avant/après ; vues réelles compte Thomas PC/mobile et actualisation affichent uniquement 17–18 novembre. Quatre preuves octobre inchangées ; deux preuves novembre toujours non retrouvées, aucune publication. Rapport docs/emargement-thomas-rattachement-2026-11-23.md.
- [x] Relecture transversale après rectification : sources de 60 fichiers et 12 fonctions actives relues, tâches inventoriées ; écarts/limites actualisés dans docs/emargements-revue-lecteurs-2026-11-23.md, aucune correction hors périmètre ni publication.
- [x] Rectification 23/11 15:37 : vraie formation uniquement 17–18 novembre, jamais octobre ; relecture de tous les créneaux, masqués inclus, compte/deux dossiers/papier/documents/journaux : aucune preuve novembre retrouvée ; quatre images sous octobre intactes, rapport docs/emargement-thomas-rectification-2026-11-23-1537.md, aucun changement fonctionnel/publication.
- [ ] Deux signés/deux manquants novembre : bloqué par les deux preuves non retrouvées ; capture/feuille originale des deux créneaux nécessaires, aucune réattribution déduite des horodatages.
- [x] Revue lecteurs hors module en lecture seule : écrans/exports/relances/fonctions inventoriés ; écarts et limites dans docs/emargements-revue-lecteurs-2026-11-23.md, aucun autre correctif appliqué.
- [ ] Alignement hors module (tableaux de bord, relances, PDF hebdomadaires/ZIP, papier, libellés) : attend accord ciblé car demande initiale limitée au module ; aucun historique/droit/mail modifié.
- [x] Deux dossiers distincts prouvés ; affichage/PDF partagés, consultation admin sans re-signature, erreurs explicites : 31 tests + 8 parcours fictifs PC/mobile, PDF identiques, quatre empreintes historiques inchangées. Aperçu non publié ; rapport docs/emargement-thomas-parite-2026-11-23.md.
- [x] Vérification connectée apprenant Thomas PC/mobile après rattachement : dossier novembre et actualisation confirmés ; vue administrateur réelle non vérifiée.
- [x] Vraie session novembre dans le compte historique : rattachement autorisé effectué, deux dossiers conservés, dates historiques et signatures inchangées.

Légende : PROD = en ligne · APERÇU = prêt non publié · BLOQUÉ = raison indiquée.
Prérequis global des lots serveur à risque : export de la base fait par l'utilisateur (More → Database → Settings → Export) + restauration test sur un projet distinct.

## Devis FC TAXI format original (20/11 17:58)
- [x] Téléchargement et envoi par mail = Word original « DEVIS ET INSCRIPTION », prix CRM et dates de session injectés ; 15 tests PASS, exemple fictif vérifié visuellement. Aucun mail réel envoyé, non publié.

## Doublons Bilan exercices tous médias (20/11 13:34 UTC)
- [x] Six couples/parcours relus : quatre variantes illustrées exclues ; seuls 1066/2077 (E100) et 62031/62050 (E101) identiques tous médias. Aucun retrait : secondes réponses indépendantes attendues, refus prouvé sur huit parcours PC/mobile fictifs, puis réponses explicites/sauvegarde/remise/correction/relecture 122/122 et 146/146. 102 tests PASS ; 2/4/9/10 identiques avant/après, totaux actifs VTC734/TAXI838 inchangés. Aucun fichier fonctionnel, dossier/mail/publication modifié. Rapport docs/bilan-exercices-doublons-tous-medias-2026-11-20.md ; blocage = retrait sûr impossible sans changer obligations/dénominateurs ou conserver une saisie indépendante.

## Attribution de modules depuis une session (20/11 13:28 UTC)
- [x] Bouton « Ajouter des modules » en aperçu : toute la session ou personnes cochées, plusieurs modules, confirmation, conservation de l’ordre/IDs existants, CAS et relecture individuelle. Comptes absents/archivés et EDOF validé ou illisible refusés ; aucune date ni preuve modifiée. 21 tests et deux parcours PC/mobile avec écritures interceptées réussis ; écran session authentifié réel consulté sans mutation, build OK. Aucune attribution réelle, aucun mail/publication. Persistance réelle non vérifiée ; détails docs/session-ajout-modules-2026-11-20.md.

## Réexamen Qualiopi sur preuves existantes (20/11 12:20 UTC)
- [x] Inventaire complet et réexamen des preuves existantes : 11 Conforme (barème figé 194/194 réponses, 106/194 concordant), 29 Non applicable sur déclaration antérieure ; autres états conservés, réserves excessives écartées et lacunes détaillées. Base relue, aucune source élève/mail/publication ; rapport docs/qualiopi-reexamen-preuves-existantes-2026-11-20-1220.md.
- [ ] Exigences résiduelles non démontrées : cohérence/couverture/adaptations 6–10, prévention et traitement 12, recevabilité 16, modalités FOAD et intervenants 19, compétences vérifiées 21 ; autres sans état : application réelle restant à rapprocher. Blocage probatoire détaillé au rapport, aucune recollecte générale requise.

## Doublons stricts locaux TAXI/VTC (20/11 10:22 UTC)
- [x] 508 questions/parcours, 16 parties, 35 838 comparaisons intra-partie et parité vérifiées : trois couples stricts, deux avec image utile distincte. Aucun retrait : obligations indépendantes, Q50 non répondue bloque effectivement la remise. Sources/affichage intactes, rapport docs/doublons-stricts-cours-2026-11-20.md.
- [x] 59 Vitest et 12 parcours fictifs PC/mobile PASS, sauvegardes/remises/reprises et absence de réponse automatique prouvées ; aucune publication. Déduplication permanente arrêtée selon demande, option future = repli réouvrable avec saisie indépendante, pas changement de dénominateurs.

## Revue probatoire Qualiopi prioritaire (20/11 10:10 UTC)
- [x] Assistance présente dans le commit public observé, mais zéro mail avec encadré retrouvé ; 19 reste À compléter (18 références). 9–12/16 désormais À compléter (803/758/735/171/496), 21 maintenu (15), 13–15/20 Non applicables conservés. Deux synthèses/sept liens ajoutés, versions contrôlées et base relue ; cinq empreintes sources inchangées, neuf tests PASS, aucun envoi/publication.
- [x] Bilan par indicateur et actions probatoires concrètes : docs/qualiopi-revue-prioritaire-2026-11-20.md. Aucun compte test exigé pour conclure ; interface connectée actuelle non vérifiée.
- [ ] Compléments nécessaires : communication réelle assistance/issue incidents/intervenants (19), vérifications de maîtrise/missions et grille originale (21), chaîne absence-contact-issue et prévention violences (12), informations préalables/adaptations/évaluations/recevabilité CMA (9–11/16). Bloqués par preuves réelles non présentes dans le corpus, pas par compte fictif.

## Devis signé dans Formulaires (20/11)
- [x] Affichage des devis signés/non signés/à vérifier, préparation locale du contrat personnel (FC incluse), aperçu mail/PDF figé et confirmation explicite ; 72 tests PASS, fiche réelle PC/mobile vérifiée sans envoi, build OK. Aperçu uniquement. Annexes et références à compléter ; formation passée = brouillon uniquement, financements tiers hors contrat individuel. Rapport docs/devis-formulaires-signature-2026-11-20.md.

## Assistance dans les convocations (20/11)
- [x] Paragraphe confirmé ajouté à la génération des futures convocations initiales (quatre modèles TAXI, TA, VTC, VTC soir ; VA utilise le modèle VTC existant). 51 tests et huit aperçus PC/mobile vérifiés sans envoi ; preuve prospective dans docs/qualiopi19-convocations-assistance-2026-11-20.md. FC/examen et modèles/historiques en base inchangés ; aucun déploiement/publication.

## Gestion / Sécurité routière — présentation locale (20/11)
- [x] Six PPT actifs/168 diapositives et 386 questions affichées par parcours audités, exclusions historiques et médias candidats vérifiés; annexes exhaustives, propositions URSSAF P2 rejetées après contre-vérification.
- [x] 14 réaffectations locales par parcours (Gestion5/Sécurité9), supports/contenu exacts gardés; 69 Vitest + 12 parcours fictifs PC/mobile PASS, 8 empreintes modules et 1319 copies inchangées. Aperçu seul, aucun déploiement. Rapport docs/gestion-securite-presentation-locale-2026-11-20.md.

## P0 — Diagnostic synchronisation emails CRM (20/11)
- [x] Capture « Emails & contacts » : synchronisation réelle mesurée à 112,57 s avant correction, puis 1,85 s après activation ciblée du service. Recherche Outlook from/to au lieu de 12 pages de contenus complets, dossiers en parallèle, délai maximal et erreurs sans faux succès ; 6 tests Deno réussis. Même fiche : 2 reçus/3 envoyés, 2 IDs Outlook distincts, aucun doublon ni email envoyé, publication globale non effectuée.

## P0 — Présence
- [x] 20/11 08:19 — Bouton « Envoyer les signatures manquantes par mail » directement dans la liste, relié au circuit habituel aperçu/relecture/confirmation ; 19 tests réussis, build OK, aucun mail envoyé. Contrôle visuel CRM reste bloqué par accès administrateur (ci-dessous).
- [x] 20/11 — Bloc signatures conservé dans Formulaires même sans document déposé ; absence de documents explicite et erreurs distinctes des manques. 29 tests réussis, sept parcours fictifs, build OK ; aucune donnée ni publication modifiée.
- [ ] 20/11 — Contrôle visuel connecté de cette correction sur CRM : bloqué par session demandeur redirigée vers cours-public (accès expiré) ; ouvrir l’aperçu avec une session administrateur, sans élargissement de droits.
- [ ] Validation par créneau + PDF privé + annulation sans motif + union/plafond 40/46/6 h — APERÇU (444 tests). Critère : clic réel admin sur dossier de test, relecture après rechargement. Bloqué : publication à valider.
- [ ] Justificatifs dans Contrôle qualité + ZIP — APERÇU (8 tests).
- [ ] Périmètre TOTAL VTC seulement (TAXI/TA/VA restaurés) — APERÇU (73 tests).
- [ ] P0 interdiction serveur de toute signature apprenant passée (13/11 19:57) : PRÉPARÉ, NON DÉPLOYÉ. Contrôle réel relu le 13/11 à 20:21 UTC : exception regularisation_id toujours présente (empreinte fonction 36fcaddbfedab7cdf5854edf5ea7039f). Responsable : Lovable. 27 tests rejoués avec succès (6 PostgreSQL jetable, 12 Vitest, 9 Deno) ; les 55 antérieurs restent documentés. STOP avant migration/déploiement : export réel et restauration indépendante non prouvés ; tests synthétiques et anciennes archives ne remplacent pas cette preuve. Activation après preuve : contrôle base puis uniquement save-emargement-apprenant et send-regularisation-emargement, refus authentifiés non destructifs et relecture historique ; aucune publication globale, aucun mail, aucune signature créée.
- [ ] Cases anciennes manquantes : présence/absence administrative justifiée et auditée uniquement, sans signature apprenant ; aucune annulation de signature. Nom-prénom feuilles : aperçu à vérifier.

## P0 — Examens blancs / sauvegarde
- [x] 19/11 17:32 — T3P raccordé/activé code aperçu modules 2/10 : rendu sous contexte source, commandes originales, questions manquantes/relecture vers partie affichée ; 38 Vitest + 12 parcours fictifs PC/mobile réussis (remises 2/6 questions, reprise Q59 distinctes, refus sans succès), six empreintes inchangées. Zéro écriture Cloud/publication. Rapport docs/t3p-raccordement-apercu-2026-11-19.md.
- [x] 19/11 17:19 — T3P projection/rendu locaux préparés sans activation initiale ; raccordement terminé au lot 17:32 ci-dessus, rapport historique docs/t3p-presentation-locale-2026-11-19.md conservé.
- [x] 19/11 15:48 — T3P Cours et exercices uniquement : réaffectation locale étudiée, zéro déplacement appliqué selon consigne STOP ; conflit P2 Q59 et couplage affichage/remise prouvés, six empreintes modules et 349 copies identiques avant/après. P1/P2 restent 53/69 dans VTC/TAXI. Option : présentation isolée avec identité d'origine, non implémentée ; rapport docs/t3p-deplacements-locaux-2026-11-19.md. Aucun changement applicatif/Cloud, envoi ou publication.
- [x] 14/11 16:24 — constat snapshots absents corrigé par SELECT connecteur : 4×49, 194/196 corrigés. Q7 journalisée le 12/11 à 12:32, UID/options identiques mais snapshots anciens sans clé. Notation serveur snapshot exact en aperçu pour Cabral/Abdelhak ; Alpha/Malki refus explicite et décision séparée. 22 Vitest + 13 SQL avec 6 vrais triggers + 10 parcours PC/mobile. Aucun corrigé ni score provisoire dans prepare ; aucun déploiement/écriture réelle.
- [x] 14/11 16:12 — remise VTC 505 : flux original corrigé et testé UNIQUEMENT dans l'écran navigateur isolé ; 21 Vitest + 6 SQL jetables + 8 parcours PC/mobile. Cabral 0 écart, Abdelhak 7, Alpha 3, Malki 1 ; SELECT avant/après identiques. Diff et plan : docs/bilan-505-remise-2026-11-14.md. Zéro écriture réelle/déploiement/publication, campagnes hors lot.
- [ ] Livraison ciblée 505 : 3 fonctions isolées + branche 505, snapshot 49/49 Cabral/Abdelhak vérifié ; Alpha/Malki décision Q7 séparée (aucune clé héritée). Bloquée pour production par absence d'autorisation d'installation dans cette demande, restauration indépendante et contrat complet autres triggers/RLS ; 6 vrais triggers déjà éprouvés sur copie jetable. Aperçu local seul.
- [ ] P0 Bilan examen VTC 505 « Développement commercial » : cause prouvée = 2e clic des questions à plusieurs réponses journalisé mais écarté de la copie (base périmée) → « envoi » refusé en boucle. Correctif serveur EN LIGNE 13/11 19:26 (upsert-reponse-apprenant : dernier clic du même compte appliqué, 7 tests). À confirmer : premier « Valider » réussi de SAIDI / ABDELHAK / CABRAL.
- [ ] Révisions « questions fausses » : rebase même onglet — APERÇU (214 tests).
- [ ] Clôture sûre persist_answer_batch v2/v3 — BLOQUÉ : change le serveur pour tous les élèves → sauvegarde préalable.
- [ ] 18 révisions figées (16 élèves) : récupération par nouvelle révision autorisée — BLOQUÉ par le point précédent.
- [ ] UX EB (sortie, alertes 5/2 min, calculatrice) — APERÇU.
- [ ] Copies refaites en 1–2 s / rouvertes vides ; HADDOU reset matière — diagnostic fait, correctif à préparer.
- [ ] Zéro polling du chronomètre — écart signalé, décision utilisateur.

## P1 — Formation continue / e-mails
- [x] 20/11 — Qualiopi 19 confinement local : déclencheur apprenants → pg_net → auto-send-credentials identifié ; lanceur par namespace réseau sans route externe, 10 contrôles PASS, commande après preuve et refus fermé rc70 vérifiés. Preuve limitée à une nouvelle commande, pas aux services du brouillon ; aucun compte/mail/publication. Rapport docs/qualiopi19-confinement-2026-11-20.md.
- [ ] Qualiopi 19 parcours officiel : STOP maintenu. Le fil principal ne peut administrer les processus du brouillon séparé ; démarrer PostgreSQL/pg_net, Auth et fonctions sous le lanceur dans ce brouillon, comparer leurs namespaces, puis seulement créer deux identités fictives officielles. Tant que cette étape manuelle n’est pas faite : connexion/cours/remise/relecture/heures/jalons/assistance/RLS NON PROUVÉS.
- [ ] 19/11 17:26 — Qualiopi 19 contrôle isolé TERMINÉ partiellement : base séparée vide confirmée, 28 tests fictifs dédiés + 61 tests locaux réussis (non additionnés comme uniques), état À compléter/16 preuves relu interface. STOP aucun compte : déclencheur avec destination externe malgré arrêt messagerie/fonctions locales ; confinement réseau effectif requis avant auth/remise réelles. Aucun mail/publication/acceptation. Rapport docs/qualiopi19-environnement-isole-2026-11-19.md.
- [ ] 19/11 17:27 — Qualiopi 19 brouillon courant réellement isolé vérifié (outil officiel + boucle locale + données vides), 28 Vitest fictifs PASS ; SMTP/fonctions locaux arrêtés. Parcours officiel BLOQUÉ avant tout compte/donnée : egress système non prouvé (BPF ENOSYS), déclencheur pg_net externe hérité. Zéro mail/IA payante/publication/acceptation/proof production ; rapport docs/qualiopi19-draft-isolation-2026-11-19.md. Pré-requis : confinement local effectif avant rétablissement des vrais transports et deux comptes fictifs.
- [x] 19/11 17:10 — Qualiopi 19 contrôle partiel sûr : 116 Vitest + 17 SQL jetables réussis (8 ignorés), permissions lues, PPT/PDF HTTP 200, écran réel fictif PC/mobile et refus de sauvegarde constaté ; 3 références ajoutées, 15 preuves distinctes, À compléter relu ; six empreintes sources identiques, aucun envoi/publication. Rapport docs/qualiopi19-controle-technique-isole-2026-11-19.md.
- [ ] Qualiopi 19 parcours authentifié complet : bloqué par approbation indisponible pour identité officielle test et backend séparé sans sortie mail non fourni ; tags techniques non suffisants, exclusion exhaustive des automatismes/statistiques non prouvée. Ne créer aucun dossier fictif en production ; autoriser identité test et isolation avant connexion/remise/relecture/heures/jalons/assistance réelles.
- [x] 19/11 16:52 — Réexamen 19/20/21 SERVICES PRO : base relue, 19 À compléter (12 références, assistance technique datée ajoutée), 20 Non applicable (1 déclaration réutilisée, RNQ apprentissage seul), 21 À compléter (14 références). Sept empreintes sources identiques, aucun envoi/publication ; rapport docs/qualiopi-19-20-21-decisions-2026-11-19.md.
- [ ] Relecture visuelle 19/20/21 après décisions : bloquée par session demandeur non administrateur (contrôle réel false) et session compte administrateur nécessitant une approbation indisponible ; aucun droit modifié. Se connecter avec le compte administrateur dans l’aperçu pour terminer le contrôle, sans envoi/publication.
- [x] 19/11 15:14 — Qualiopi 21 : dix originaux lus HTTP 200, six fiches/quatorze liens ajoutés sans doublon ; À compléter/date/responsable et 14 références relus base/interface, cinq empreintes sources identiques. Grille rapportée seulement, zéro fichier joint ; pas évaluation de maîtrise couvrant les trois intervenants. Aucun envoi/publication ; rapport docs/qualiopi-21-audit-2026-11-19.md.
- [ ] Qualiopi 21 : conclusion Conforme bloquée par trace de définition/vérification des compétences de chaque intervenant SERVICES PRO, justificatifs du troisième et rattachement des externes ; original critere 21.pdf inaccessible à retransmettre pour vérification, sans assimiler sa déclaration à une évaluation exécutée.
- [x] 19/11 — Qualiopi 19 : audit ciblé SERVICES PRO, 378 envois/291 dossiers, 225 usages postérieurs, exemple 62h47/5 sur 7/90,4 % relu CRM et vue apprenant admin ; six fiches/dix liens sans doublon, état À compléter relu base/interface, cinq empreintes sources identiques. Limites accès session élève, assistance technique exécutée, seuil/exhaustivité intervenants ; aucun envoi/publication. Rapport docs/qualiopi-19-audit-2026-11-19.md.
- [x] 19/11 14:57 — Qualiopi 17 : confirmation du dirigeant documentée, douze originaux relus, SERVICES PRO identifié distinctement d’OPTO ; deux blocages levés pour FTRANSPORT SERVICES PRO seulement, état Conforme/date/responsable relus base/interface, 20→22 références sans doublon ; quatre empreintes sources identiques, aucun envoi/publication. Rapport docs/qualiopi-17-confirmation-validation-2026-11-19.md.
- [x] 19/11 — Réexamen Qualiopi 17 : vingt références conservées ; état À compléter au 19/11 enregistré et relu base/interface, documents facultatifs non traités comme non-conformités. Deux vérifications seules empêchent la validation : salle équipée/conditions d'accueil adaptées aux effectifs et véhicule effectivement disponible au bon organisme. Six empreintes identiques, aucune source modifiée ni envoi/publication. Rapport docs/qualiopi-17-reexamen-validation-2026-11-19.md.
- [x] 19/11 13:14 — Qualiopi 17 : 16 originaux privés lus (13 PDF/36 pages, 3 diplômes), 19 fiches et 20 liens enregistrés et relus base/interface ; bail signé et avenant 2026, réserves durée/titulaires/surface/signatures/moyens documentées. Cinq empreintes sources inchangées, zéro doublon/orphelin/fichier copié ; statut manuel inchangé, aucun envoi/publication/conformité. Rapport docs/qualiopi-17-audit-2026-11-19.md.
- [x] 19/11 12:30 — Qualiopi 16 : 1 preuve technique et 1 lien ajoutés, compteur 494→495 vérifié en base/interface ; source individuelle CRM/bienvenue/report et limites actualisation documentées, dates/documents/journal inchangés. 371 dates dont 270 comptes, 81 au 17 novembre ; aucune consultation effective présumée, date modifiée, envoi/publication/conformité. Rapport docs/qualiopi-16-date-espace-apprenant-2026-11-19.md.
- [x] 19/11 12:18 — Qualiopi 16 : 492 envois vérifiés / 224 dossiers, 288 fiches et 492 liens email ajoutés, 204 fiches réutilisées ; 101 sessions uniques, 104 ambigus et 287 sans session conservés ; synthèse des lacunes ajoutée, sources inchangées, base/interface vérifiées ; aucun envoi/publication/conformité. Rapport docs/qualiopi-16-convocations-2026-11-19.md.
- [x] 19/11 12:04 — Déclaration dirigeant sans alternance/apprentissage enregistrée : 1 fiche, 3 liens, 3 états Non applicable au 19/11/2026 ; RNQ page 6 relu, remarques et 2 preuves par indicateur vérifiées en base/interface ; sources inchangées, aucun envoi/publication. Intitulés inexacts signalés dans les remarques, non modifiés. Rapport docs/qualiopi-perimetre-13-15-2026-11-19.md.
- [x] 19/11 — Qualiopi 12–16 : 167 fiches et 174 liens ajoutés, 170/1/1/1/1 relus en base et interface ; 155 mails, 147 sessions vérifiées, 8 non rattachées ; sept empreintes inchangées, zéro doublon/orphelin. Applicabilité conditionnelle documentée, intitulés 13–15 inexacts signalés sans modification. Aucun envoi/publication/conformité. Rapport docs/qualiopi-12-16-audit-2026-11-19.md.
- [ ] Qualiopi 12 : original Indicateur 12.pdf à joindre — bloqué par fichier non accessible, à retransmettre ; exécution J1/J2/J3 non documentée et validité certifications à confirmer. Absence totale d’alternance/apprentissage confirmée par le dirigeant le 19/11/2026.
- [x] 18/11 20:08 — Qualiopi 9/10/11 : 1 667 annotations dossier, 231 inscriptions/session vérifiées et 409 liens de suivi 10 ajoutés ; relecture 802/757/734, zéro doublon/orphelin, cinq empreintes sources identiques, 2 tests PASS et compteurs admin vérifiés. 1 436 références sans session prouvée (dossiers identifiés), 10 convocations ambiguës, 114 quiz sans suivi qualifié, 2 divergences dates e-learning conservées ; aucun envoi/publication. Rapport docs/qualiopi-rapprochements-2026-11-18.md.
- [x] 18/11 17:50 — Mails, formulaires et Contrôle/quiz inspectés : 837 preuves / 1 032 liens ajoutés ; 9/10/11 relus 802/348/734, zéro doublon/orphelin, sources identiques. 195 tests structurés, 119 formulaires signés, 523 remises quiz pour 152 apprenants ; sessions candidates seulement, exceptions documentées. Admin réel + 2 tests PASS, aucun envoi/publication/conformité. Rapport docs/qualiopi-controle-formulaires-2026-11-18.md.
- [x] 18/11 17:35 — Audit individuel Qualiopi 9 : 553 inscriptions / 354 apprenants, 150 convocations préalables non ambiguës ; 832 références 9/10/11 ajoutées, relecture 802/34/16, sources inchangées. Exceptions nominatives privées, lecture complète des preuves corrigée, 18 tests PASS ; aucun envoi/publication/conformité. Rapport docs/qualiopi-9-individuel-2026-11-18.md ; rattachements incertains maintenus comme tels.
- [x] 18/11 17:05 — Qualiopi 8 : 234 annotations relues, 93 dates de dépôt signé / 64 apprenants ; 141 exceptions (139 sans dossier, 2 sans signature), 0 décision datée inventée, documents sources identiques. 17 SQL jetables + 5 Vitest PASS ; sans publication. Rapport docs/qualiopi-6-7-originaux-8-depots-2026-11-18.md.
- [ ] 18/11 17:05 — Qualiopi 6/7 : 0 original accessible retrouvé, 0 pièce attachée ; bloqué par les quatre DOCX demandés et le planning TAXI à retransmettre (ancien montage d’envoi inaccessible).
- [x] 18/11 — Qualiopi 8 : 234 admissions documentaires / 187 dossiers enregistrés et relus, dates de session connues, 234 dates de décision à confirmer ; 325 inscriptions en exception et 3 013 dossiers sans session, aucun original modifié. 12 SQL jetables PASS, admin/239 preuves/rechargement vérifiés ; aucun mail ni publication. Rapport docs/qualiopi-8-admissions-2026-11-18.md.
- [x] 18/11 — Audit approfondi Qualiopi 7 : 73 supports lus, 1 386 pages/diapositives et OCR de 160 images ; matrice enregistrée puis relue : 53 thèmes présents, 1 partiel (stress/médicaments non retrouvés), 54 identifiants et preuves conservés. Aucun support inaccessible dans le corpus ; absence absolue non prétendue, aucun cours modifié ni publication. Rapport docs/qualiopi-7-audit-supports-2026-11-18.md.
- [x] 18/11 — Qualiopi 6/7/8 : relecture 4/1/5 fiches et liens, 0 pièce ; matrice admin 54 lignes, 3 références PPTX lues sans conformité présumée, scripts/notes et états À compléter. 16 tests, admin réel/rechargement/CSV/PDF PASS ; mobile complet non prouvé (menu global). Sans publication, rapport docs/qualiopi-6-7-8-persistant-2026-11-18.md.
- [ ] 18/11 — Formulaires Qualiopi 7/8 : projection CRM/PDF et choix local par document APERÇU, 28 Vitest + 9 SQL jetables + PC/mobile synthétiques PASS. Enregistrement durable et nouveaux questionnaires par inscription NON raccordés (serveur préparé non installé) ; aucun historique/dossier écrit ni publication. Limites docs/formulaires-qualiopi-7-8-apercu-2026-11-18.md.
- [x] 18/11 — Qualiopi 6 : trois fiches emplois du temps + procédure enregistrées dans Cloud, aucune pièce originale ni adaptation inventée. Dépôt privé et fiche confidentielle en aperçu ; tests unitaires/SQL jetables, aucune publication. Contrôle réel admin bloqué par session fournie apprenant ; trois DOCX originaux restent à joindre. Rapport docs/qualiopi-indicateur6-2026-11-18.md.
- [x] 18/11 — Agenda : bilan examen TAXI enregistré mais masqué par le mot « examen » ; filtre ciblé sur rendez-vous CMA, relecture après doublon, aucune écriture réelle/publication. Tests de classification exécutés ; parcours réel admin non prouvé.
- [x] 17/11 — Planning : noms des candidats examen et entraînement cliquables vers leur fiche CRM par identifiant ; lignes CMA non rattachées restent « À rapprocher », aucune donnée modifiée, aperçu seul. Build OK ; clic réel non prouvé : session navigateur injectée redirigée vers le portail apprenant, sans accès admin.
- [x] 17/11 — Liste CMA TAXI/VTC toujours visible : ajouts manuels et candidats à vérifier affichés séparément de la sélection prouvée pour la lettre ; aucune inscription déduite ni envoi, aperçu uniquement.
- [x] 17/11 — Avertissement CMA compact : lien vers la liste complète des personnes à vérifier et motifs dans une fenêtre défilante ; aucune règle de génération ni donnée modifiée, aperçu seul.
- [x] 17/11 — Ajout candidat CMA/formation : ligne existante UPDATE avec liste retournée vérifiée, nouvelles lignes dates complètes ; état local après confirmation seulement, aperçu non publié.
- [x] 17/11 — Candidats à former : menu de périodes datées lendemain du théorique → veille du premier jour pratique CMA ; 18/11–15/12 pour novembre. 5 tests réussis, menu connecté vérifié 1280 px / 894 px ; écritures bloquées pendant contrôle, aucune publication ni dossier modifié. Dates 2027 non inventées.

## Planning pratique → sessions (25/11)
- [x] Diagnostic lecture seule : compteurs lus avant synchronisation, anciennes sessions génériques non alimentées, réservation publique et fiche session à raccorder ; 11 ajouts manquants identifiés, aucun retrait autorisé.
- [x] Migration 0284 : réconciliation additive dans chaque session compatible du jour, horaires planifiés alignés, Realtime sessions/inscriptions/configuration activé.
- [x] Uniformiser liste, fiche, planning et réservation publique ; 2 tests PostgreSQL jetable + 24 tests interface réussis, aperçu sans erreur ; réconciliation réelle : 11 ajouts, 925 → 936 liens, 0 manquant et 0 doublon ; fiche et planning contrôlés, aucune suppression, aucun email de test ni publication.
- [x] 17/11 — Généralisation FC VTC : formation choisie ou type FC/PA VTC prioritaire sur ancienne affectation initiale ; cours FC seuls en aperçu, aucune écriture réelle ni publication.
- [x] 17/11 — Lucevic / Reziki : inscription FC VTC vérifiée par SELECT, ancien type/modules VTC initial identifiés ; projection partagée corrigée en aperçu, aucune affectation ni preuve réelle réécrite. Publication non effectuée.
- [x] 16/11 — Candidats à former : menu des dates de formation du planning VTC/TAXI, confirmation avant attribution ; aucun résultat d’examen modifié, aperçu uniquement.
- [x] 16/11 — sélecteur Résultats pratique : report indépendant du planning d'entraînement ouvert, erreurs et lignes retournées vérifiées, réservations conservées ; aperçu uniquement, aucun candidat déplacé par l'agent.
- [ ] Décision 14/11 00:22 : campagne distincte connectés incomplets, historique non-connectés intact ; modèles véridiques conditionnels + séparation des destinataires + moteur relecture/réservation/envoi IMPLÉMENTÉS ISOLÉMENT, 85 tests réussis. Responsable : Lovable. NON DÉPLOYÉ/NON ACTIF : adaptateurs dates/contrats/progression/incidents et verrou atomique réel manquants ; sauvegarde/restauration indépendante non disponible. Action utilisateur : déclencher export intégral dans More → Database → Manage → Settings → Export data et rendre disponible destination indépendante de test ; fichiers privés séparés. Détail : docs/campagne-connectes-theorique-2026-11-14.md. Aucune publication globale ni mail réel.
- [ ] Autorisation d'activation reçue le 14/11 à 00:18 UTC — STOP sécurisé après contrôles réels à 00:19 UTC, pas un manque d'accord. Responsable : Lovable ; aucune migration, tâche, fonction d'envoi ou publication modifiée. 66 tests isolés rejoués avec succès. Bloqueurs : date de passage réel non raccordée à une preuve ; priorité/interdiction pratique non opérationnelles et validité contractuelle non prouvée ; mail historique affirme « jamais connecté » (incompatible avec les élèves déjà connectés) ; adaptateur canonique et verrou atomique absents. Action préalable : preuve nominative datée CMA/admin + arbitrage de ces affirmations sans inventer de blocage ni réécrire silencieusement le modèle historique. Preuves et limites : docs/activation-rappels-theoriques-2026-11-14.md.
- [ ] Rectification 23:19 : J+7/J+9/J+11 référence au modèle historique relance_suspension_cpf, contenu/format inchangés, nouveau texte J+7 retiré, aucun second modèle. 66 tests isolés réussis. Tâche historique active 09:00 UTC inchangée, nouvelle cadence NON ACTIVE. Bloqueurs : HTML historique affirme « jamais connecté », financement non filtré historiquement, preuve réelle et verrou atomique non raccordés. Autre modèle en base elearning-synchrone-assiduite (assiduité classe virtuelle, dates incohérentes) identifié, non sélectionné silencieusement. Aucun envoi ni modification réelle.
- [x] Correction 23:16 du modèle ferme après examen : objet URGENT, deux avertissements exacts #C62828/700, HTML et texte issus du même modèle ; préparation seule. J+1/J+3/J+5 conservés et obligations J+7 inchangées. Activation bloquée : interdiction de pratique non effective/validité contractuelle non prouvée, priorité non opérationnelle, raccordement serveur absent. Aucun envoi ni publication.
- [ ] Rappels VTC/TAXI — rectification 23:11 : FERME J−7/J+1/J+3/J+5 ; dès J+7/J+9/J+11 OBLIGATIONS avec mentions CPF/France Travail conditionnelles, sans sanction automatique. Modèles/calendrier/conditions isolés préparés, **63 tests exécutés avec succès**. Aux incomplets NON PRATIQUES seuls, arrêt dès complétion. Responsable : Lovable. Zéro envoi, activation ou publication. BLOQUÉ pour activation : preuve datée CMA, adaptateurs progression/financement vérifiés, journal atomique, priorité/exception, contrats/tests bout-en-bout et confirmation. Impossibilité de passer à pratique toujours à valider/reformuler. Aucun blocage dur de réservation.
- [x] Aperçu e-mails en texte lisible — APERÇU.
- [x] Accusé « Je confirme avoir reçu » : PROD, bouton actif sur renvoi nouvelle adresse, documents, identifiants, régularisation émargement, Outlook, identifiants auto. Relances (modifiées il y a 25 h) non redéployées volontairement. À prouver au premier envoi réel.
- [ ] États distincts dans CRM (accepté/remis/rejet/indice d'ouverture/confirmé) — APERÇU.
- [ ] Avis de remise/rejet : récepteur signé en PROD (refus 401 sans signature) — attend la clé de signature Resend (RESEND_WEBHOOK_SECRET).
- [ ] Devis FC signé → session, doublons, classement FC VTC — à implémenter (alerte non destructive).
- [ ] Convocation après 50 € confirmés — règle enregistrée, automatisation non activée.
- [ ] CMA ajournés → prochaine session — APERÇU, bloqué : territoire pratique absent.

## P1 — Attestations
- [x] 18/11 16:57 — Nouveaux calculs : preuves limitées à la fin de formation rouge, jour Paris inclus ; calcul antérieur validés inchangé, aucune date fabriquée, aucune écriture de dossier ni publication.
- [x] 18/11 — Dates d’activité : ancien calcul conservé pour jalons pondérés à 100 % ou EDOF validé, également en cas de preuve illisible ; 34 tests PASS, aucune écriture de dossier ni publication. Contrôle navigateur réel non prouvé.
- [x] 17/11 — Clic « Payé intégralement » : détail des versements, dates et horodatage de saisie Paris, virements comptés sans doublon ; 14 tests PASS et clic connecté sur paiement réel 150 € + 50 € vérifié. Aperçu seulement, aucune écriture de paiement.
- [ ] Date dernière activité pédagogique vs fin administrative, rectificatif versionné — à faire (aucune réécriture d'attestation signée).

## P2 — Performances
- [ ] 17/11 12:59 — Livraison quiz TAXI : transport journalisé + candidat serveur append-only/CAS/RLS/TAXI et écran autonome câblés ; 25 Vitest et 5 PostgreSQL jetable (671 sauvegardes) PASS. NON INSTALLÉ/NON PUBLIÉ : restauration indépendante, manifeste exact 671 serveur, fermeture de session et concurrence cours, comptes techniques Cloud et livraison isolée restent bloquants. Page publique vérifiée absente, SELECT qaet vide ; rapport actualisé.
- [ ] 17/11 — Quiz avant examen TAXI : aperçu corrigé sur sources canoniques paginées (671 fiables, pas 694 ; 0 conflit, 19 propositions exclues). 33 tests exécutés, navigation admin PC/mobile et reprise vérifiées ; aucun effet de l'aperçu sur les calculs purs. Publication BLOQUÉE : persistance durable et autorisation TAXI serveur non raccordées, exclusion du temps d'une session cours existante non prouvée, parcours élève réel non testé, livraison seule hors autres travaux non disponible. Rapport docs/quiz-taxi-publication-2026-11-17.md. Aucune migration ni publication.
- [ ] Autosave anti-tempête / lectures périodiques — à faire après P0.

- [ ] DNS TXT openai-business-claim.www — bloqué : DNS chez PlanetHoster, ajout par l utilisateur
- [x] Quiz avant examen TAXI : exclure module 13 exo 13100 ; QCM multi par arrondissement (avenues/boulevards/places) marqués « à valider » depuis données existantes ; stations conservées de la source géographie ; totaux recalculés ; aperçu admin seul
- [ ] Onglet « Signatures manquantes » (clic → fiche CRM élève, formulaire signatures ; pratique à venir distincte)

- [x] 18/11 — Qualiopi 9/10/11 : 15 références existantes enregistrées, 20 liens (4/6/10), quatre Word ouverts, preuves datées et limites explicites ; relecture Cloud et page connectée. Notes/bilans inchangés, aucune conformité, pièce fictive, envoi ou publication. Rapport docs/qualiopi-9-10-11-enregistrements-2026-11-18.md.

## Flèche Précédent entre fiches CRM (25/11)
- [x] Fiche mémorisée dans l’historique admin pour recherche globale, liste CRM et demandes ; retour à la liste séparé et synchronisé ; 3 tests réussis, parcours réel liste → A → B → Précédent → A → Précédent → liste validé PC/mobile sans erreur ; aucune donnée ni publication.

## Refonte PDF signatures rassemblées (25/11)
- [x] Présentation A4 professionnelle bleu marine/bleu clair avec logo, identités, créneaux structurés, signatures originales alignées, pied de page et pagination ; formateur réel ou GUENICHI Naoufal uniquement pour la pratique concernée ; aucune donnée/preuve modifiée ; 49 tests PASS ; trois pages A4 fictives inspectées (11 références, 11 horodatages, logo et images), aucune publication.

## Candidats à former — progression et relance (25/11)
- [x] VTC/TAXI agrandis, taux et pourcentage du calcul partagé sur tous les parcours, relance pratique individuelle avec aperçu FTRANSPORT modifiable et confirmation ; exclusion du seul jalon physique ; 26 tests PASS, contrôle réel PC/mobile avec 70 progressions et 49 relances, aperçu puis annulation sans aucun envoi ni erreur ; aucune annulation automatique ni donnée pédagogique modifiée.

## Certificat CERTIFOPAC Albert AKONO — I27 (25/11)
- [x] PDF original Adobe récupéré et deux pages relues : identité, SIREN, NDA 84380722238, certificat 98912-3, validité et adresses concordent avec la déclaration du dirigeant.
- [x] Original de 154942 octets archivé en stockage privé, empreinte SHA-256 enregistrée ; preuve unique I27 et fiche formateur rattachées, ancienne réserve NDA historisée, statut À compléter conservé.
- [x] Rappel Qualiopi à J-90 (22/12/2027) et expiration au 21/03/2028 ; NDA transmis à l’aperçu d’ordre de mission sans lever les autres blocages ; 7 tests PASS, aperçu build OK. Fiche réelle non contrôlée visuellement : session demandeur apprenant expiré. Aucun envoi externe ni publication.

## Corbeille des factures (26/11)
- [x] Confirmation explicite et onglet Remettre ; retrait réversible par journal existant, originaux/paiements/rattachements intacts, historique conservé ; 28 tests et parcours fictif PC/mobile réussis, aperçu OK, aucune écriture réelle, migration, envoi ou publication. Anciennes suppressions physiques non reconstituées.
- [x] Avis après suppression confirmée préparé : destinataire figé, prise/accusé uniques, état visible et relecture ; 47 tests, contrôle Deno et parcours fictifs PC/mobile réussis. Choix utilisateur 16:22 : garder en aperçu, aucune activation/publication ni mail réel.

## Adresse du destinataire de facture (26/11, 16:28)
- [x] Champ d’édition prérempli par financeur sinon stagiaire, toujours saisissable pendant lecture ; délai borné 10 s, arrêt sur changement de facture et erreur visible ; saisie manuelle préservée. 26 tests et quatre parcours fictifs PC/mobile réussis ; lecture réelle non prouvée faute d’accès à la facture, aucun enregistrement/envoi/publication.

## Mail vers SMS (26/11, 17:22)
- [x] Action sur les mails du CRM, téléphone prérempli et modifiable, projection du texte et liens, raccourcissement explicite à 480 caractères, confirmation payante et transport SMS existant ; aucun mail historique modifié, aucune migration/publication ni envoi réel de vérification.

## Incident Bentayeb — traçabilité (26/11, 17:32)
- [x] Compte exact vérifié ; déclaration du dirigeant et deux textes fournis archivés dans une preuve privée I31 unique, extrait/texte complet déclaré distingués, heures et pièces jointes non vérifiées, non résolu en attente de confirmation ; relecture et empreintes progression/signatures/tickets inchangées, 6 tests PASS.
- [ ] Rattachement au ticket existant et fil exhaustif dans Bugs signalés / remarques : bloqué, registre tickets vide au contrôle, aucun mail du fil archivé, aucune connexion Outlook accessible ; session demandeur redirigée vers l’espace apprenant, vue admin réelle NON PROUVÉE. Aucun ticket créé ni mail envoyé.

## Qualiopi I30/I31 — préparation audit du 03/12 (01/12)
- [x] I30 : 19 fiches professionnelles et 18 adresses uniques recoupées ; aucune sollicitation ni appréciation retrouvée dans les échanges administratifs ; questionnaire et destinataires réels enregistrés sans envoi, statut Documenté relu.
- [x] I31 : cas AFAJDAR approfondi dans mails, notes, appels, questions, signalements, décalages et historiques ; liste CMA réelle du 28/07 pour septembre rattachée sans la qualifier de clôture ; réponse tardive et action corrective du 01/12 préparées sans envoi, statut Documenté relu.

## Annulation administrative EDOF — 03/12/2026 16:23 UTC
- [x] Ajouter dans Infos un bouton admin avec confirmation du portail, motif obligatoire et relecture serveur.
- [x] Conserver un historique append-only avec auteur, date et ancien état ; synchroniser Infos, onglet EDOF et badges.
- [x] Permettre seulement ensuite les corrections de jalons existantes si le dernier statut n'est plus EDOF ; aucune correction ni déblocage automatique.
- [x] 10 tests UI + contrat PostgreSQL jetable PASS, typecheck/build OK ; droits, confirmations, refus, historique et dernier statut vérifiés, 52 statuts réels et 0 annulation après contrôle ; commit sans publication.
- [ ] Contrôle visuel avec une vraie session administrateur : session disponible non admin ; dialogue et relecture testés avec compte simulé, aucune annulation réelle exécutée.

## Positionnement, projet professionnel et remédiation — 09/12/2026 11:55 UTC
- [x] Bouton « Tout Non » par rubrique (aucun bouton global), conseiller prérempli « Naoufal Guenichi », codes TAXI RS5635 / VTC RS5637 (questionnaire projet professionnel, contrat de location).
- [x] Historique de remédiation par module dans Contrôle qualité et le PDF du dossier, alerte après 2 échecs, « Contact fait » (registre append-only remediation_contacts) ; 6 tests + contrôle navigateur fictif 1280/390 px PASS.
- [ ] Seuil d'échec (< 80 %) à confirmer par le dirigeant ; examens blancs non inclus (notes dépendantes des corrections QRC).
- [ ] PDF statique « Questionnaire Projet Professionnel VTC » : contient RS5635, fichier source à fournir pour correction.
- [ ] Contrôle sur une vraie fiche CRM avec session administrateur : NON PROUVÉ.

## Déplacement pratique à la session suivante — 14/12/2026
- [x] Lettre CMA : action individuelle et sélection groupée, prochaine session officielle affichée, confirmation explicite, aucun e-mail, fiches et preuves conservées.
- [x] RPC admin atomique, journal append-only, retrait exact de la session source et relecture ; toute réservation existante bloque tout le groupe sans écriture.
- [x] 33 tests ciblés + 5 contrats PostgreSQL jetables PASS ; typecheck/build OK ; parcours simulé PC/mobile réussi, 0 report réel et aucune publication.
- [x] Accord 17:11 UTC : libération historisée terminée dans lettre et cartes du Planning pratique ; originaux, inscriptions/signatures/fiches/EDOF intacts, destination ciblée, protection sauvegarde périmée et lecteurs actifs ; 11 SQL jetables + 45 React/voisins + 3 Deno PASS, PC/mobile fictifs PASS. 179 réservations actives, 0 libérée, 0 report réel ; aucune publication.

## Présence TAXI initiale — 14/12/2026 17:54 UTC
- [x] Corriger la cible pratique du parcours initial 90 h à 6 h, surplus séparé et signatures intactes.
- [x] Aligner le total CRM à 96 h sans addition des heures e-learning ; autres programmes et EDOF inchangés.
- [x] 68 tests PASS, vraie fiche Mourad contrôlée ordinateur/téléphone : théorie 90/90, pratique 6/6, total 96/96 ; compilation OK, aucune écriture de fiche ni publication.

## Contrat de location pour examen — 18/12/2026
- [x] Formulaire court, tarifs TAXI/VTC et options A/B ; détails conservés repliés, particulier par défaut, assurance propre au véhicule et médiateur CM2C.
- [x] 106 tests Vitest (dont 34 non-régressions autres signatures), 6 contrôles PostgreSQL jetables et parcours PC/mobile fictifs PASS ; PDF téléchargé/texte relu, signature dessinée, original immuable, reçu et nouveau PDF signé, erreurs/reprise, confirmation avant chaque envoi/renvoi.
- [x] Circuit activé après tests ; fonctions ciblées déployées et refus en ligne 401/404 vérifiés, protection PDF additive 0374 appliquée. Aucun mail réel ni contrat de test créé en production, aucune publication application.

## Identifiants des sessions — 23/12/2026
- [x] Bouton « Identifiants » d'une session : crée le compte s'il manque, puis envoie le lien ; raison de chaque échec affichée (individuel, groupé, fiche élève, import).
- [x] MOUNIR mounir (FC VTC 23–24/12) : compte jamais utilisé rattaché à la fiche de décembre sur choix du dirigeant, fiche de septembre conservée sans compte, opération journalisée ; l'e-mail d'accès reste à envoyer par le bouton « Identifiants ».

## Fusion : orthographe et attestation — 29/12/2026
- [x] Orthographe à garder choisie à la fusion ; signatures de toutes les fiches comptées ; JEBABLI débloqué (17/11 et 24/12), contrôlé sur la vraie session, aucun mail.

## Mails types dans Documents — 31/12/2026
- [x] Réunir les modèles manuels CRM, CPF, entraînement, cinq modèles des résultats pratiques et prestataires ; sauvegarde confirmée et recherche.
- [x] 18 tests et six contrôles navigateur (recherche réelle, modifications/rechargement/refus simulés, prestataires, mobile), sans envoi ni modification réelle de modèle.
- [x] Mails automatiques exclus, confirmé par le dirigeant le 31/12 ; conditions d’envoi et historiques inchangés.
