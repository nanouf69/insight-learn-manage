# Comparateur CPF / CRM — destinataires, identités et numéros

## Livré en aperçu, non publié
- Trois colonnes distinctes pour numéro de facture CRM, numéro de facture CPF et numéro dossier CPF ; deux références dossier distinctes dans le détail.
- Destinataire = client réellement enregistré sur la facture liée, sans remplacement par le nom du stagiaire.
- Pour une ligne CPF sans facture CRM certaine, destinataire « Non renseigné » : le CSV de huit colonnes ne donne pas le client. La mention distincte du périmètre Caisse des Dépôts n’est pas présentée comme une donnée du CSV.
- Nom/prénom apprenant = fiche lue par identifiant apprenant de la facture CRM. Cette identité connue est distincte de la concordance du dossier CPF, toujours non prouvée sans référence dédiée ; aucun rapprochement financier supplémentaire n’est autorisé par le nom affiché.
- Facture CRM absente CPF : numéro original CRM ; CPF absente CRM : numéro original export ; écarts : les deux originaux côte à côte. Zéros, casse, espaces et séparateurs conservés ; références jamais converties en nombres.
- Exports des absences/ambiguïtés et export détaillé contiennent les champs séparés, destinataire et identité ; champs absents marqués Non renseigné. Protection contre les formules CSV conservée.

## Audit réel en lecture seule du 04/12/2026
Source : export conservé `82346156100016_Factures_20260101_au_20261130.csv`, période d’émission 01/01–30/11/2026 ; 2 093 factures sources lues, événements de corbeille pris en compte comme dans l’écran.

| Contrôle | Résultat exécuté |
| --- | --- |
| CRM absentes CPF | **79**, avant/après identique |
| CPF absentes CRM | **54**, avant/après identique |
| Observations détaillées | **465**, reproduit |
| Ambiguïtés/écarts dans le premier calcul | 282 |
| Avances séparées | 50 |
| CRM absentes avec identité CRM liée lisible | 19 / 79 |
| Observations détaillées avec identité CRM liée lisible | 279 / 465 |
| Destinataire fabriqué pour une observation CPF seule | 0 |

Les 465 sont des observations, pas 465 erreurs de facturation démontrées : le détail inclut absences, avances et cas non comparables.

Comparaison des identifiants/numéros des deux listes et de leurs totaux avec le code précédent : **PASS, inchangés**. Le fichier et les factures réels n’ont pas été modifiés.

### Différences de format
- Aucune paire rapprochée par la normalisation actuelle (casse/espaces) n’avait deux originaux différents dans cet export réel.
- Recherche diagnostique entre les 79 et 54 absences, en comparant uniquement les suites de chiffres sans zéros initiaux ni séparateurs : **aucune paire**. Cette recherche n’autorise aucun rattachement et ne change pas le calcul.
- Le diagnostic n’exclut pas une erreur de saisie plus générale ou une référence totalement différente ; aucune correspondance supposée.
- Tests négatifs exécutés : zéros initiaux, tiret absent, suffixe différent, numéro voisin restent non rapprochés. La normalisation existante casse/espaces reste la seule clé de comparaison ; différences originales signalées lorsqu’elles existent.

## Tests exécutés
- **132 tests unitaires PASS** : contrôle CPF, détails/centimes, périmètre client, nouvelles identités/numéros et non-régression paiements personnels.
- **11 nouveaux cas** : numéros originaux dans les trois projections, espaces exacts du CSV, destinataire distinct, fiche CRM sans preuve CPF, ligne CPF seule, nom sans identifiant, différences de format, rapprochements proches refusés, exports détaillés.
- **Navigateur fictif PASS** à 320, 390, 768 et 1280 px : trois onglets, colonnes séparées, nom de la fiche connue dans les écarts, exports, import/archive simulés, doublons/périodes/année/SIRET, erreurs de lecture, aucune écriture financière ni débordement global/de la fenêtre. Le tableau large se consulte par défilement local.
- Compilation automatique : **build OK**.

## Limites et publication
- Accès navigateur administrateur réel essayé : écran « Vérification de votre accès impossible. » ; rendu des données réelles dans l’application **NON PROUVÉ**. La lecture directe des sources réelles et la reproduction des compteurs ont, elles, été exécutées.
- La référence CPF dédiée n’est toujours pas disponible dans les données CRM lues. Un nom CRM connu ne valide pas le dossier CPF correspondant ; les lignes CPF seules restent non identifiées sans preuve.
- Frontend à publier après examen de ce rapport. Aucun changement serveur, migration, envoi, facture, paiement ou lien apprenant effectué.
