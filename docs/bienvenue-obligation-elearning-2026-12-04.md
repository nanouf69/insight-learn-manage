# Engagement modules e-learning — 04/12/2026

## Livré en aperçu
- Une case non précochée, réservée au périmètre e-learning existant (VTC/TAXI/TA/VA, FC exclue), placée avant la signature. Texte exact demandé ; sanctions conditionnelles conservées.
- Signature inaccessible avant acceptation ; modifier la case efface seulement le tracé local pour exiger une nouvelle signature après la lecture.
- Acceptation unique, texte intégral, version et même instant de validation/signature archivés dans `instantane_validation` du dossier existant, sans document supplémentaire.
- Modèle partagé entre client et contrôle du transport. Lecture CRM de l'instantané enregistré, sans ajout aux anciens documents. PDF récapitulatif avec la signature propre au dossier, téléchargement reprenant l'instantané et le même dépôt confirmé (pas de deuxième dépôt).
- Sauvegarde du formulaire confirmée avant annonce de succès ; transport préparé pour refuser remplacement d'un dossier signé, lecture ambiguë et conflit d'écriture.

## Vérifications exécutées
- **PASS : 34/34 tests** dans cinq fichiers ciblés : validation e-learning et hors périmètre, preuve/version/date/signature, doublon ou texte altéré refusé, anciens instantanés non augmentés, PDF, parcours Step12 et refus du transport réel exécuté avec faux stockage.
- **PASS : mobile 390×844 et tablette 768×1024** : vraie page Step12, toutes requêtes externes interceptées, identité/dossier fictifs, signature dessinée, refus avant acceptation, un seul archivage fictif, téléchargement sans deuxième dépôt PDF, texte lisible et absence de débordement.
- **PASS : PDF extrait et rendu** : texte complet conditionnel présent une seule fois, image propre incluse, version et date lisibles. Image de test synthétique uniquement.
- **PASS : compilation automatique** et `git diff --check`.

## Limites explicites
- Aucun dossier réel signé ou non signé n'a été soumis ; aucune modification de jalons/progressions/accès ni envoi réel.
- CRM connecté réel et lecture après archivage en production **NON PROUVÉS** : la session demandeur est redirigée vers un compte cours expiré. La source de restitution CRM et les données reçues par le transport fictif sont vérifiées, pas un dépôt réel.
- Protection du transport **préparée mais non déployée**, interface non publiée ; aucun contrôle direct en base ajouté. Les anciens clients sans la nouvelle version restent compatibles ; la nouvelle règle n'est donc pas un verrou universel de toutes les voies d'écriture.
- La validité juridique du texte n'a pas été attestée indépendamment ; rédaction fournie par le dirigeant conservée sans sanctions automatiques.