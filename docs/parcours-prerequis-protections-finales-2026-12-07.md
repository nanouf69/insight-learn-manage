# Nouveau parcours administratif — protections finales (07/12/2026)

## État de sécurité réel, relu après les migrations

- `parcours_prerequis_config.actif = false` : le nouveau parcours reste **désactivé**.
- **0 fiche réelle** ne porte une `parcours_version` ; les 3 412 fiches existantes restent sur l’ancien parcours.
- **0 preuve de signature** enregistrée pendant ces travaux ; aucun document, compte, jalon ou accès réel modifié.
- **11 tables de progression/examen** protégées par le nouveau garde serveur.
- Aucun envoi et aucune publication frontend.

## Écarts trouvés et corrections

1. **Le verrou était seulement visuel.** Une politique de lecture du contenu pédagogique et des déclencheurs serveur refusent désormais les écritures des nouveaux comptes concernés avant complétude, y compris en accès direct et à travers les RPC. Les formulaires administratifs ne sont pas couverts par ce verrou : pas de blocage circulaire.
2. **La sauvegarde hors ligne utilise le rôle de service.** `upsert-reponse-apprenant` vérifie désormais explicitement `prerequis_cours_autorise` avant toute persistance ou confirmation pour une fiche versionnée. Une fiche historique (`NULL`) ne subit pas cette lecture supplémentaire.
3. **Le JPEG historique n’était pas décodé.** PNG et JPEG sont maintenant réellement décodés en pixels. Images blanches, transparentes, uniformes, tronquées ou sans tracé suffisant refusées. Le point d’entrée PNG historique des autres circuits reste strictement PNG.
4. **Une même image pouvait prouver plusieurs documents.** La preuve est liée au document et à l’empreinte exacte ; une même image ne peut plus être attestée pour deux types de documents. Verrou de transaction contre les validations simultanées. Toute modification de l’image invalide la reconnaissance.
5. **PDF JPEG/CGV.** Le générateur choisit le vrai format d’image au lieu de forcer PNG ; `signature_stagiaire` est lu. Aucun recours à une signature partagée pour les prérequis des comptes versionnés.
6. **Preuves d’une ancienne fiche peu visibles.** Le CRM affiche l’original reconnu avec la mention « preuve reconnue depuis une autre fiche », sans copie d’archive ; une preuve propre à la fiche prime. La signature seule copie les réponses sans réécriture seulement si nécessaire, puis exige une nouvelle signature propre.
7. **Numérateur des jalons.** Une règle partagée retire les quatre activités administratives du contenu actif des nouveaux comptes ; les autres activités et les anciens comptes restent inchangés. Aucun relevé figé n’est recalculé.

## Modalités

- VTC/TAXI/TA/VA présentiel : quatre documents remplis et signés.
- VTC/TAXI/TA/VA e-learning : les quatre documents et le dossier de bienvenue complet/signé, avec toutes les cases obligatoires.
- FC et modalités inconnues : hors nouveau parcours, sans règle supplémentaire inventée.
- Anciens comptes et EDOF : aucune attribution rétroactive de version ; accès, documents et jalons inchangés.

## Preuves exécutées

- **20/20 scénarios PostgreSQL jetables PASS** : création immuable, anciens comptes, présentiel/e-learning, TA/VA, FC/inconnu, email + identité, homonyme refusé, JPEG distincts, signature seule, concurrence de création, refus sur chacune des 11 tables, RPC `submit_quiz_attempt`, lecture directe du contenu, déblocage, admin/service, service hors ligne et réutilisation de signature refusée.
- **9/9 tests Deno d’images PASS** : PNG/JPEG tracés, blanc, transparent, rectangle uniforme, JPEG vide, texte « Non signé », image tronquée et séparation du point d’entrée PNG.
- **23/23 tests Deno des autres circuits de signature PASS** après renforcement du validateur commun.
- **56/56 tests frontend PASS** : cases obligatoires, textes/instantanés de bienvenue, transports, PDF, quatre formulaires hors numérateur, anciens comptes et modalités.
- **6/6 parcours Playwright PASS**, exécutés avec transport fictif : présentiel et e-learning à **390, 768 et 1280 px** ; quatre/cinq documents visibles, signature seule sans ressaisie, appel unique, déblocage et absence de débordement horizontal. Captures avant/après inspectées.
- **Typecheck PASS** après nettoyage du cache Deno et restauration des dépendances.
- Fonction `prerequis-signature` déployée puis appelée en lecture avec le compte disponible : **HTTP 200 `non_concerne`**, aucune écriture.

## Limites explicites

- Les tests d’écriture sont réalisés sur une base PostgreSQL jetable et avec des transports fictifs, jamais sur des élèves réels. Le refus API n’a pas été rejoué en production puisqu’il n’existe volontairement aucune fiche versionnée.
- Les parcours navigateur utilisent Chromium émulé, pas un iPhone physique ni Safari.
- La visibilité CRM d’une preuve d’autre fiche est contrôlée par le code et les scénarios de reconnaissance, mais pas encore affichée dans une session administrateur réelle.
- Le frontend reste en aperçu/non publié. L’activation ne doit être envisagée qu’après publication confirmée et une dernière revue ; elle est actuellement **désactivée**.
