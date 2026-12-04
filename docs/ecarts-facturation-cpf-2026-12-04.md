# Troisième onglet CPF / CRM — rapport avant publication

## Résultat
- Onglet « Écarts et erreurs de facturation CRM / CPF » ajouté au comparateur existant.
- Toutes les observations de la période couverte sont affichées, y compris correspondances exactes, absences, avances, avoirs et ambiguïtés, avec statut **À vérifier**.
- Noms et prénoms proviennent exclusivement de la fiche liée par l’identifiant enregistré sur la facture CRM. Une ligne CPF sans lien certain reste « Non identifié ». L’identité CRM affichée n’est pas présentée comme une identité CPF vérifiée.
- Numéros de dossiers et factures CRM/CPF séparés, dates d’émission et de règlement, type et statut, quatre montants distincts, motifs, liens CRM et export CSV détaillé.
- Le fichier à huit colonnes ne donne pas le montant facturé CPF : valeur indisponible, jamais remplacée par MONTANT_REGLEMENT. Une éventuelle colonne explicitement intitulée MONTANT_FACTURE est acceptée, sans inférence depuis un autre champ.
- Règlements CRM : somme des lignes enregistrées facture_paiements ; aucune ligne = montant non disponible, jamais zéro supposé. Plusieurs lignes CRM restent un total affiché, non comparable à une observation CPF isolée.

## Garanties de comparaison
- Numéro facture exact normalisé en texte, zéros conservés ; numéro dossier également prouvé et égal avant toute différence financière.
- Les rapprochements multiples sont présentés comme observations séparées, sans choisir de facture ni additionner les règlements CPF. Répétitions internes conservées, répétitions entre imports chevauchants neutralisées.
- Facturé contre facturé seulement si les deux valeurs sont disponibles et de même nature. Réglé contre réglé uniquement sur une correspondance unique avec un paiement CRM unique de même date et statut CPF « Versé ». Le résultat reste à vérifier, pas une erreur automatiquement démontrée.
- Avances, avoirs, négatifs et périmètres incertains restent non comparables. Une différence facture CRM/règlement CPF est décrite comme une différence de bases, pouvant refléter un paiement partiel ou une autre affectation.
- Dates incohérentes, dossiers différents/absents, numéros sans correspondance et doublons signalés sans inventer de lien.
- Calculs en centimes entiers, écart signé CRM − CPF, absolu, totaux positifs/négatifs/net/absolus séparés en FACTURATION et REGLEMENTS. Aucun total financier affiché comme zéro lorsqu’aucune comparaison n’est prouvée.
- Échec des lectures complémentaires : identité/règlements non vérifiés explicitement, aucun écart financier supposé ; les deux anciennes listes restent disponibles si leurs propres lectures ont réussi.
- Aucun INSERT/UPDATE/DELETE sur facture ou paiement. Seul l’import volontaire existant conserve un original CSV.

## Tests exécutés
- **73 tests unitaires PASS** : 38 comparateur existant, 25 nouveaux écarts, 10 rapprochement historique. Cas positifs/négatifs, centimes, flottants, avances, avoirs, dates, paiements multiples, doublons internes/imports, dossiers absents/différents, autres années/SIRET, export et non-mutation des sources.
- **Navigateur fictif PASS à 320, 390, 768 et 1280 px** : import et relecture de 386 lignes (336 FACTURE, 50 AVANCE), deux anciennes listes inchangées (1 CRM absente, 335 CPF absentes), troisième onglet 387 observations, identité CRM Alice TEST, règlement CRM 80 €, aucun écart comparable inventé sans numéro dossier CPF CRM, téléchargement détaillé, original identique, doublons/chevauchements, année/SIRET et lecture refusée.
- Tous les appels externes du navigateur interceptés ou bloqués. Aucune donnée financière réelle ni compte réel créé/modifié.
- Compilation automatique et contrôle des différences sans erreur.

## Limites et publication
- Le CSV réel n’a pas été transmis. Pas de validation sur des factures réelles ni depuis une session administrateur réelle.
- Le CRM actuel ne possède pas de numéro dossier CPF dédié fiable dans la source de comparaison : ce champ reste absent, et les différences financières ne sont pas calculées quand la correspondance dossier n’est pas prouvée. Le nom CRM peut être affiché via facture.apprenant_id, sans prétendre prouver l’identité CPF.
- Le périmètre historique émetteur reste celui explicitement confirmé dans le comparateur ; aucune nouvelle attribution SIRET sur les factures.
- Interface **en aperçu, non publiée** ; aucune migration ni fonction serveur à déployer pour ce complément. Publication du frontend seulement après revue du rapport.