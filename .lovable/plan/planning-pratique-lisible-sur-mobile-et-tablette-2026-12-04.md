# Planning pratique lisible sur mobile et tablette

## Résultat attendu
- Sous 1024 px, remplacer la grille de sept colonnes par une carte de journée en pleine largeur.
- Ajouter une sélection de date et des boutons « Journée précédente / suivante », avec position dans le planning.
- Garder les noms horizontaux et rendre Formation, Horaires, Formateur, capacité, créneaux et Émargement lisibles et tactiles.
- À partir de 1024 px, conserver la grille et le comportement actuels.

## Réalisation
- Réutiliser le même rendu de journée pour les deux présentations afin de ne pas dupliquer les règles métier.
- Conserver les gestionnaires existants pour les inscriptions, capacités, horaires, affectations, ajouts, suppressions et émargements.
- Ajuster les contrôles généraux de dates sur petit écran pour éviter tout débordement.
- Aucune requête, migration, donnée réelle ou publication.

## Vérifications
- Tests ciblés sur la navigation et le choix de la journée.
- Parcours isolé avec données fictives et réseau intercepté : 320, 375, 390, 430 et 768 px.
- Vérifier sélection, navigation, champs et boutons, noms horizontaux, absence de débordement global et console.
- Contrôle visuel et fonctionnel de la vue desktop, puis revue du build et commit.
