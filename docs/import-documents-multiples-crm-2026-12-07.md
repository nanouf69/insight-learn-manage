# Import multiple — Documents pour Inscription CRM (07/12/2026)

## Fonctionnalité

- Bouton **Importer plusieurs documents** dans la fiche apprenant CRM.
- Sélection multiple sur appareil et glisser-déposer.
- File d’attente avec vignette image ou icône PDF, taille, aperçu local, retrait et statut individuel.
- Proposition de catégorie uniquement à partir d’indices fiables dans le nom du fichier ; les noms génériques ou ambigus restent à classer manuellement.
- Catégorie modifiable et bouton de confirmation propre à chaque fichier. Une même catégorie accepte plusieurs fichiers.
- Formats existants : PDF, JPG/JPEG, PNG, HEIC/HEIF, WebP, BMP, GIF et TIFF ; **10 Mo maximum par fichier**. Photo d’identité : image uniquement.

## Conservation et reprise

- Aucun appel de suppression ni remplacement dans le nouvel import ; dépôt avec `upsert: false`.
- Nom de stockage dérivé de la catégorie et de l’empreinte SHA-256 du contenu. Une reprise du même fichier dans la même catégorie retrouve la ligne existante sans nouvel envoi ni nouvelle ligne.
- Si le fichier a été déposé mais que la confirmation a été interrompue, la reprise télécharge l’objet existant, compare son empreinte puis confirme sans l’écraser.
- Succès/échec indépendants ; l’échec d’un fichier n’empêche pas l’enregistrement des autres. Le bouton Réessayer conserve le fichier et son classement.
- Chaque succès recharge immédiatement les documents et la progression. Les catégories à plusieurs fichiers affichent leur nombre et chaque lien d’ouverture.
- Une pièce valide prime sur un ancien refus dans la progression ; les anciennes lignes restent conservées.
- Les actions de refus/suppression ciblent maintenant la ligne choisie et non toute la catégorie. Le remplacement unitaire est remplacé par **Ajouter** quand la catégorie contient plusieurs fichiers.

## Règles métier inchangées

- Aucun contenu de signature n’est généré. Un avertissement exige de confirmer uniquement une signature manuscrite réelle du stagiaire.
- La complétude conserve les contrôles existants : pièces requises, absence de refus et signature valide. Un import ne modifie ni jalons, ni progression pédagogique, ni accès.
- Le circuit utilise les droits CRM existants et le stockage privé existant ; les liens signés restent utilisés à l’ouverture.
- Aucune modification de schéma ou fonction serveur, aucun envoi et aucune donnée réelle.

## Preuves exécutées

- **40/40 tests ciblés et documentaires PASS**, dont 11 nouveaux scénarios :
  - propositions fiables et refus des catégories ambiguës ;
  - formats, limite 10 Mo et photo image seule ;
  - clé de contenu stable et priorité d’une pièce valide ;
  - deux fichiers dans une même catégorie avec confirmation individuelle ;
  - erreur partielle, succès du voisin et reprise ;
  - interruption après dépôt puis reprise sans écrasement ;
  - rechargement avec détection d’un document déjà confirmé, sans second dépôt ni doublon ;
  - glisser-déposer, aperçu et classement manuel ;
  - fichier supérieur à 10 Mo sans appel réseau.
- Tests existants de dépôt, idempotence, sauvegarde et signatures conservés : tous PASS.
- **3 parcours Chromium fictifs PASS à 390, 768 et 1280 px** avec le composant CRM réel et les réponses réseau simulées :
  - quatre documents enregistrés, dont deux dans « Justificatif de domicile » ;
  - erreur partielle et reprise à 390 px ;
  - classement manuel, progression **2/7**, compteur **2 fichiers conservés** ;
  - nouvelle sélection du même permis sans dépôt ni insertion supplémentaire ;
  - rechargement avec quatre lignes conservées ;
  - aucun débordement horizontal et aucune erreur JavaScript.
- Captures inspectées. Un débordement des lignes de documents détecté à 390 px a été corrigé par une disposition verticale mobile, puis les trois parcours ont été rejoués avec succès.
- Typecheck et `git diff --check` PASS ; compilation automatique « build OK ».

## Limites avant publication

- Aucun fichier réel n’a été déposé : les réponses de stockage et de base étaient simulées pour ne modifier aucune donnée élève.
- Le parcours n’a pas été rejoué dans une session administrateur réelle ni sur un appareil physique.
- Le frontend reste à publier après revue ; aucune publication effectuée pendant ce chantier.
