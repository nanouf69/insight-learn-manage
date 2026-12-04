# Vidéos MP4 dans les cours — 04/12/2026

## Résultat
- Bouton **Ajouter une vidéo MP4** à côté d’**Ajouter un PowerPoint** sur chaque carte de cours de l’éditeur.
- Limite de 50 Mo (52 428 800 octets), extension/MIME et en-tête de conteneur MP4 contrôlés ; fichiers vides, renommés ou trop volumineux refusés avant dépôt.
- Objet nouveau à chemin UUID dans le stockage privé existant, sans écrasement. Le fichier rejoint le tableau `fichiers` du cours et le circuit habituel d’enregistrement du module. Le message d’ajout distingue le dépôt du fichier de l’enregistrement du module encore en attente.
- Aperçu vidéo natif et lecture intégrée côté apprenant : lecture/pause, position, volume et plein écran ; `playsInline` pour mobile, sans lecture automatique. Affichage d’un message explicite en cas d’erreur de lecture ; H.264/AAC conseillé pour compatibilité.
- Les vidéos sont rendues une seule fois, aussi lorsque le contenu du cours utilise une présentation spécifique. La lecture, l’avancement ou la fin de vidéo ne créent aucune preuve d’achèvement et n’ajoutent aucune activité aux jalons.
- Le fichier vidéo original reste conservé si l’administrateur le retire de la liste active. Les PDF/PPT et autres supports déjà présents ne sont ni remplacés ni modifiés.
- Aucun changement de stockage public/privé, de droits, de durée pédagogique, de signature ou de progression.

## Vérifications
**PASS : 23 tests** (format, limite, dépôt sans écrasement, échec de stockage sans ajout au cours, absence d’écriture de progression par le lecteur, téléchargement existant et sauvegardes concurrentes de modules).

**PASS à 390 et 1280 px** : écran complet de cours T3P sur copie isolée du contenu source. Dépôt d’un MP4 H.264 réel de deux secondes via transport fictif, sauvegarde par le circuit existant puis relecture du fichier enregistré, aperçu administrateur et lecture apprenant jusqu’à la fin. Exercices et contenu des cours identiques avant/après ajout, hors nouvelle référence de fichier. Aucun débordement de la fenêtre d’aperçu et aucune erreur JavaScript. Toutes les destinations externes sont interceptées ou refusées ; aucun dépôt réel.

Compilation automatique et contrôle du diff : **PASS**.

## Limites et publication
Aucun fichier du dirigeant n’a encore été fourni ou déposé. La session de consultation réelle fournie pour le demandeur redirige vers un compte cours dont l’accès a expiré le 30/04/2026 : le parcours administrateur connecté réel n’est donc **NON PROUVÉ** dans ce contrôle. Aucun droit n’a été élargi pour contourner ce refus.

L’interface est préparée et testée dans l’aperçu. **La mise à jour frontend reste à publier**. Aucun déploiement serveur n’est nécessaire pour ce changement ; aucune donnée pédagogique réelle n’a été modifiée. Le plafond retenu côté interface est 50 Mo ; aucun plafond général du stockage n’a été augmenté. Les fichiers plus lourds et codecs différents devront faire l’objet d’un choix distinct, sans conversion automatique.