# Fenêtre et défilement du comparateur CPF

Modification de présentation seulement : aucune logique de rapprochement, montant, facture, export ni donnée modifiée.

Cause : le tableau commun possédait son propre conteneur de défilement, imbriqué dans un autre. Les colonnes de droite étaient retenues dans ce conteneur, tandis que la barre horizontale se trouvait sous des centaines de lignes.

Correctif : fenêtre 98vw × 95dvh, bouton Plein écran / Restaurer, titre et fermeture toujours accessibles, un seul propriétaire de défilement pour chaque tableau, barre horizontale synchronisée en haut, flèches utilisables même si le système masque ses barres, tableaux avec hauteur limitée et en-têtes fixes. La largeur disponible reste maîtrisée sur mobile/tablette ; défilement local uniquement.

Tests exécutés sur transports fictifs, sans écriture réelle :
- PASS 320, 390, 768 et 1280 px : les trois onglets, toutes les colonnes dans l’ordre jusqu’à la dernière CRM entièrement atteignables, en-têtes visibles après défilement jusqu’en bas, synchronisation haut/bas, flèches, plein écran/restaurer, aucun débordement global ou de la fenêtre.
- PASS parcours import/archive simulés, doublons, périodes, année, SIRET, erreurs de lecture et exports CSV inchangés.
- PASS 91 tests ciblés (comparaison, périmètre, identité, numéros, montants).
- Compilation automatique : build OK.
- Sécurité actualisée : aucun critique signalé ; deux avertissements préexistants de lecture des supports de cours et une information sur notifications, non modifiés dans ce correctif visuel.

Le rendu administratif réel n’est pas certifié par ce test fictif ; la publication est demandée après ces contrôles et ne constitue pas une preuve de déploiement terminé.
