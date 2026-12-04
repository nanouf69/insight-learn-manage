# Rapprochement CMA — 04 décembre 2026

## Cause et contrôle réel
Le bouton précédent était réservé aux lignes en attente. Les lignes déjà rattachées ne pouvaient pas ouvrir la recherche, et le service refusait un autre destinataire. L’alerte, elle, pouvait identifier une correspondance de nom avec une autre fiche et afficher « À rapprocher » : l’action annoncée n’était donc pas disponible.

Lecture réelle BENACHOUR : la ligne du **21/12/2026 à 10:15** est liée à la fiche Leyla. Une autre fiche leila apparaît dans l’alerte. La fenêtre connectée affiche désormais les deux fiches et d’autres noms similaires, sans choix automatique. Aucun rapprochement de ces personnes n’a été effectué pendant la vérification.

## Ce qui change
- Action « Rapprocher / vérifier la fiche » depuis chaque ligne CMA déjà liée et depuis la ligne candidate de l’alerte ; le bouton des lignes réellement en attente demeure.
- Recherche par nom **ou** prénom, fiche actuelle visible, consultations CRM et choix manuel. Même nom, prénom ou e-mail ne déclenchent aucun lien automatique.
- Correction explicitement confirmée avec noms et identifiants de départ/destination ; historique daté conservé, aucun écrasement ni fusion de dossiers.
- Protection administrateur, contrôle de la version lue, identifiant d’opération, sérialisation et refus des doublons de destination/créneau. Succès uniquement après lecture exacte du lien enregistré.
- Calendrier, alertes, lecture d’import et preuves du courrier CMA suivent la même projection effective ; actualisation après confirmation et au retour sur le planning.
- Journal ajouté à la fin du registre des futures sauvegardes ; les anciens curseurs et exports terminés restent inchangés. Fonction de sauvegarde déployée sans exécution manuelle ni réparation d’archive.

## Tests exécutés
- **PASS** : règles des migrations réellement appliquées, rejouées dans PostgreSQL jetable : droits administrateur/élève/anonyme, anciennes versions refusées, répétition idempotente, changements concurrents, immutabilité, lignes originales et dossiers identiques avant/après.
- **PASS : 94 tests** sur rapprochement, alertes, import CMA, sélection du courrier et non-régression des sauvegardes. Les erreurs de réseau imprimées par les tests de sauvegarde sont des pannes fictives attendues.
- **PASS à 390 et 1280 px** : parcours complet fictif dans le calendrier — alerte → fenêtre → choix → confirmation → enregistrement → readback → alerte retirée → calendrier relu avec la nouvelle fiche. Toutes les requêtes externes sont interceptées ou refusées ; aucune écriture réelle. Aucun débordement de la fenêtre ni erreur JavaScript constaté.
- **PASS à 390 et 1280 px** : consultation connectée sur les données réelles de BENACHOUR, fenêtre avec les fiches candidates, sélection initiale vide et confirmation désactivée. Aucun bouton d’enregistrement actionné.
- **PASS** : lecture après contrôle, date 21/12/2026, heure 10:15 et lien original BENACHOUR inchangés ; journal réel à **0 correction**.
- **PASS** : compilation automatique et vérification du diff.

## Publication et limites
La version publiée sur gestion.ftransport.fr a été inspectée sans transférer la session locale : **23 fichiers JavaScript**, ancien service présent, nouvelle correction absente. **L’interface doit être publiée** ; elle est opérationnelle dans l’aperçu connecté. Les protections et la projection de liens sont installées sur Lovable Cloud, sans correction de données réelles.

Aucun enregistrement de rapprochement en production n’a été essayé, volontairement. La sauvegarde future du journal a été testée par registre et par non-régression ; aucun export réel ou contrôle de restauration du nouveau journal n’a été exécuté. Le calendrier conserve sa grille existante ; la vérification mobile concerne ici la fenêtre de rapprochement, pas une refonte du calendrier.