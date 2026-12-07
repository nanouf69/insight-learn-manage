# Finalisation du nouveau parcours administratif

## Objectif
Préparer les protections restantes pour les seuls comptes créés avec `parcours_version`, tout en laissant `parcours_prerequis_config.actif = false`. Aucun compte existant, EDOF, dossier réel, document, jalon ou accès ne sera modifié.

## Travaux
- Ajouter une décision serveur unique, réservée au titulaire, qui refuse l’accès pédagogique et les écritures de progression/validation tant que les prérequis du nouveau parcours sont incomplets ; formulaires administratifs et déblocage restent accessibles.
- Couvrir les RPC et les accès directs aux tables concernées, sans restreindre les anciens comptes, les administrateurs ni les traitements serveur légitimes.
- Étendre le décodage serveur des signatures aux JPEG historiques, avec rejet des images vides et preuve liée au document et à l’empreinte exacte ; aucune signature ne sera copiée d’un autre document.
- Vérifier la reconnaissance par e-mail et identité, les documents d’autres fiches, l’absence de doublons, les PDF/signatures et toutes les cases du dossier de bienvenue.
- Tester les parcours fictifs présentiel/e-learning, TA/VA, FC/inconnu, signature seule, déblocage, concurrence, jalons, refus API et anciens comptes ; effectuer les parcours navigateur mobile/tablette/ordinateur avec transport fictif.
- Documenter les preuves et limites, contrôler la compilation et conserver l’activation désactivée. Aucun envoi ni publication sans confirmation explicite après le rapport.

## Détails techniques
- Migration additive PostgreSQL : fonction de garde, RPC durcis et politiques/triggers ciblés sur les nouvelles versions uniquement.
- Validateur d’image partagé PNG/JPEG dans la fonction `prerequis-signature`, preuves append-only existantes conservées.
- Tests SQL sur PostgreSQL jetable, tests unitaires ciblés et Playwright sans requêtes de mutation réelles.
