# Qualiopi 19 — contrôle du brouillon isolé, 19/11/2026 17:27–17:30 UTC

## Conclusion : STOP avant compte et écritures de test

La séparation de cette surface est **vérifiée**, contrairement aux anciens brouillons. Le blocage exhaustif des sorties réseau est **NON PROUVÉ**. Aucun compte, dossier, session, question ou réponse fictif n’a été créé. Aucun email, appel IA payant, publication, acceptation ou modification de données de production exécuté. Aucun statut ni preuve Qualiopi de production écrit depuis ce brouillon.

## Attestation d’isolation — PASS, lecture seule

- L’outil officiel de liste des surfaces identifie le brouillon courant « Qualiopi 19 — contrôle élève isolé » comme utilisant sa propre base de test. Les trois anciens brouillons listés utilisent toujours la base réelle et ne doivent pas servir au test.
- Connexion psql gérée : adresse serveur `127.0.0.1`, port `8004`. API du brouillon : boucle locale `127.0.0.1:8001`. Statut navigateur `draft_signed_out`.
- Avant toute modification de service : zéro ligne dans auth.users, apprenants, emails, module_editor_state, sessions et reponses_apprenants ; 216 tables public héritées. Aucun fichier d’exemples générés ou db/seed.sql présent.
- Aucun contenu de production ni credential de personne réelle copié. La présente opération ne constitue pas un export ou une sauvegarde de production.

## Messagerie et automatismes — protection partielle, pas attestation exhaustive

- Auth officielle utilise le récepteur SMTP local Mailpit, `127.0.0.1:11025`, pas un SMTP externe ; service Mailpit arrêté et relu inactif pour empêcher même un email de test local.
- Lecture officielle de cron.job : aucune tâche ; file net.http_request_queue : zéro entrée. Ne pas confondre absence de tâches avec absence de déclencheurs.
- Le déclencheur `verifier_acces_apres_modification_apprenant` hérité contient encore une URL externe vers le service réel auto-send-credentials. Il retourne sans appel lorsque auth_user_id est déjà renseigné, mais ce garde-fou ne suffit pas à attester toutes les sorties. Aucun appel de ce déclencheur par insertion de dossier n’a été exécuté.
- Services fonctions, auth et PostgreSQL du brouillon : propriétés réseau temporaires IPAddressDeny=any et IPAddressAllow=localhost posées. Le diagnostic système BPF_PROG_QUERY retourne ENOSYS (errno 38). **Ces propriétés déclarées ne prouvent pas un filtrage réellement effectif dans ce sandbox.** Aucun essai vers un fournisseur réel n’a été fait pour les tester.
- Service des fonctions du brouillon arrêté ; état final non actif. Cela empêche les vrais transports de sauvegarde par fonctions et ne protège pas, à lui seul, un déclencheur PostgreSQL pg_net externe.
- Aucun réglage partagé d’email, secret, droits, policy, trigger ou configuration de production modifié. Les changements de service sont locaux et temporaires, hors dépôt et hors historique de migrations.

**Décision : aucun compte/donnée de test tant qu’une interdiction egress locale vérifiable couvrant auth, fonctions et pg_net n’est pas fournie.** Rétablir les fonctions de ce brouillon uniquement après cette garantie pour réaliser de vrais transports. Une simple connexion interactive ne résout pas ce blocage.

## Résultats réellement exécutés

| Domaine | Statut | Preuve / limite |
|---|---|---|
| Séparation réelle du brouillon | PASS | Liste officielle + endpoints boucle locale + tables métier/auth vides |
| SMTP local arrêté | PASS | Service Mailpit inactif |
| Tâches envoi / file réseau au contrôle | PASS | Zéro tâche / zéro entrée, lecture officielle |
| Blocage exhaustif email/external side effects | NON PROUVÉ | Propriétés réseau non attestées ; déclencheur externe hérité |
| RLS activée et politiques préservées | PASS pour lecture catalogue | apprenants, reponses_apprenants, apprenant_questions : RLS true, politiques propriétaires présentes ; pas un test de refus authentifié |
| Refus croisé deux identités fictives | NON PROUVÉ | Zéro compte créé |
| Connexion officielle élève / reconnexion | NON PROUVÉ | Auth disponible mais création suspendue avant écriture |
| Cours PPT/PDF sous session officielle | NON PROUVÉ | Aucun parcours authentifié ici ; audit précédent distinct |
| Réponses/sauvegarde/remise/relecture serveur | NON PROUVÉ | Aucun vrai transport de remise exécuté |
| Progression/jalons authentifiés | NON PROUVÉ | Aucun dossier ni session fictif créé |
| Heures réellement observées | NON PROUVÉ | Aucune séance pédagogique authentifiée mesurée ; aucune durée cible inventée |
| Assistance authentifiée | NON PROUVÉ | Aucun message écrit en base |
| Tests automatisés isolés existants | PASS — 28 tests / 6 fichiers | SDK/transport fictifs, pas E2E |

Tests exécutés avec Vitest : qualiopi19-assistance (2), qualiopi19-heures (3), quiz-validation-chain (6), session-read-recovery-24oct (4), session-keep-alive (7), parcours-session-fc (6). Aucun test ne constitue une nouvelle preuve d’usage élève réel. Les fonctions testées ne sont pas modifiées. Pas de nouveau serveur PostgreSQL lancé. Pas de tests SQL revendiqués dans ce lot.

## État final et pièces

Auth users, dossiers apprenants et emails : toujours zéro après contrôle. Aucun nouveau fichier db/seed.sql écrit, conformément au STOP avant données de test. Aucune capture présentée comme parcours authentifié : aucun parcours n’a eu lieu. Les journaux techniques ci-dessus sont anonymisés ; aucun token, mot de passe, nom d’élève réel ou secret conservé dans le dépôt.

Fichiers modifiés : ce rapport et roadmap.md uniquement. Le rapport précédent docs/qualiopi19-controle-technique-isole-2026-11-19.md reste intact et décrit ses propres résultats, non rejoués intégralement aujourd’hui.

## À transmettre à la conversation principale

Isolation maintenant prouvée pour ce brouillon seulement ; 28 tests fictifs réussis, RLS lue, SMTP et fonctions locaux arrêtés, mais absence exhaustive de sortie non prouvée. Ne pas rattacher comme PASS un parcours officiel non exécuté. Exiger un confinement réseau effectif et vérifié du brouillon avant création officielle de deux apprenants fictifs, puis vrais parcours de connexion/PPT/PDF/sauvegarde/remise/reconnexion/progression/heures/jalons/assistance/refus croisés. Aucun accord supplémentaire ne doit servir à contourner la garantie manquante.

La conformité organisationnelle de l’indicateur 19 n’est pas démontrée par ces tests ; contacts et modalités FOAD, résolution des demandes et référent conditionnel restent à documenter. Aucun Conforme enregistré. Rattachement en production seulement ultérieurement depuis la conversation principale, après autorisation.