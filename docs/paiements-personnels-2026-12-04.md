# Paiements personnels et autres financements — rapport avant publication

## Résultat livré en aperçu
Un onglet principal distinct du contrôle CPF, dans CRM Facturation, affiche les factures hors client Caisse des Dépôts et leurs observations de paiement. Aucune facture, paiement ou rapprochement n’est créé/modifié automatiquement.

Filtres : années civiles de facturation et d’encaissement indépendantes, formation (catalogue existant et valeurs enregistrées), financement, apprenant par identifiant, statut, plage de dates avec axe explicite facturation/encaissement. Les totaux encaissés respectent l’année/plage d’encaissement ; le reste demeure celui de la facture sur l’ensemble des paiements historiques, jamais recalculé sur un seul exercice.

Lignes : nom/prénom depuis le lien CRM enregistré, formation/prestation, facture et numéro, montant dû hors CPF calculable, encaissé et remboursé vérifiés, reste et trop-perçu globaux, statut Payé/Partiel/Impayé/À vérifier, détail de chaque paiement avec date, mode, montant, preuve et motif. Liens vers fiche, facture, transaction ciblée ou rubrique justificatifs ; CSV détaillé. Le solde global toutes années est distinct des montants des lignes filtrées.

## Sources et garanties
- Factures, dossiers apprenants, transactions bancaires, justificatifs, paiements de facture, déclarations de paiement dossier, corbeille et catalogue formations sont lus intégralement par pages ordonnées. Un échec de lecture bloque les résultats, jamais un faux solde nul.
- Les factures Caisse des Dépôts sont exclues selon le prédicat partagé vérifié au lot précédent, même si financement professionnel. Client incomplet/ambigu signalé à vérifier.
- Un rapprochement facture exige le lien **justificatif.facture_id** existant. Le montant de transaction bancaire est la preuve, jamais le montant d’un PDF facture. Transaction justifiée, catégorie recette formation, date valide, pièce accessible enregistrée et identité non contradictoire requises.
- Un paiement dossier/transaction lié seulement à un apprenant reste une observation séparée non affectée à une facture. Une transaction formation justifiée et liée au dossier peut contribuer à l’encaissement global sans réduire une facture au hasard. Son miroir apprenant_paiements n’est jamais ajouté une seconde fois.
- Les références bancaires dupliquées et les imports sans référence de même banque/date/montant/libellé sont signalés non comptés. Un même ID identique n’est compté qu’une fois ; ID contradictoire non compté.
- Espèces : déclaration de paiement seule insuffisante. Un reçu explicitement classé **recu_paiement**, justifié, daté, de montant exact et lié à la facture peut prouver les espèces ; déclaration et reçu doivent être uniques. Une facture/un justificatif de dépense ne sont jamais traités comme reçu d’espèces. Ce classificateur ne crée ni modifie aucune pièce.
- Reçu déjà compté via banque : aucune seconde contribution au titre des espèces. Autres moyens déclarés sans preuve bancaire exacte restent à vérifier.
- Fractionnement, paiements multi-années et remboursements bancaires exacts conservés ; encaissements positifs/remboursements/net distincts. Trop-perçu toujours signalé à vérifier.
- Calculs en centimes entiers, aucun flottant résiduel dans les soldes. Statut historique « payee » ne prouve jamais un paiement.
- Factures collectives sans ventilation individuelle, dossiers absents, dates invalides, numéros absents/dupliqués et déclarations non prouvées signalés sans suppression.

## Limites importantes avant publication
- Le schéma actuel n’a pas d’allocation structurée transaction → facture hormis le justificatif lié, ni de ventilation de part CPF/personnelle, ni de lien avoir → facture d’origine. Une situation mixte CPF/personnel sur une seule facture reste donc **dû et reste non quantifiés**. Deux factures distinctes, CDC et personnelle, restent séparées. Aucun montant CPF n’est soustrait sur supposition.
- Un avoir négatif non lié à sa facture d’origine reste à vérifier, sans compensation arbitraire. Un remboursement bancaire explicitement affecté peut réduire le net de cette facture.
- Les justificatifs réellement liés à des factures ont été inspectés en lecture seule ; leurs catégories rencontrées sont des dépenses ou non justifiées. Aucun reçu d’espèces réel recevable n’a été démontré par cet audit. La reconnaissance du reçu classé recu_paiement est testée sur fictifs, pas annoncée comme preuve réelle existante.
- Les déclarations apprenant_paiements sans preuve restent visibles/non comptées. Les autres registres FC spécifiques ne sont pas réinterprétés comme allocations de facture ; une preuve bancaire réconciliée doit apparaître dans les sources ci-dessus. Aucun montant FC autonome ou contractuel n’est inventé.
- Le lien transaction ouvre le rapprochement existant sur l’ID exact ; la rubrique justificatifs est ouverte, pas le PDF original automatiquement. Accès réel aux pièces privées non vérifié.
- Les montants affichés « calculables » excluent les obligations non quantifiables : ne pas les présenter comme un solde exhaustif certifié de tous les dossiers.
- Aucun vrai parcours administrateur ni fichier bancaire réel importé durant les tests. Pas de validation production annoncée.

## Tests exécutés
- **128 tests unitaires PASS** : 38 paiements personnels et 90 comparateur CPF/écarts/périmètre/ancien rapprochement.
- Tests couvrant payé sans preuve, partiel/complet, fractionnement multi-années, remboursement/trop-perçu, centimes, mixte, avoir, facture CPF exclue, noms seuls, transaction dossier non affectée, miroirs, IDs/références/imports dupliqués, conflits, catégories de dépenses, dates invalides, espèces avec/sans reçu, doubles déclarations, collectif, annulation, numéros dupliqués, filtres et CSV, sources inchangées.
- **Navigateur fictif PASS à 320/390/768/1280 px** : solde 500 € couvert par 100 € en 2026 + 400 € en 2027, espèces 100 € avec reçu, mixte non quantifié, CDC exclue, filtres formation/année/statut, détail et liens, CSV, plage inversée, refus de lecture et récupération, aucun débordement global.
- Tous les appels externes interceptés/bloqués ; aucune écriture de facture, paiement ou rapprochement réel.
- Compilation automatique et contrôle des différences sans erreur.

## Publication
Onglet en aperçu **non publié**. Aucun déploiement serveur ni migration à appliquer pour cette vue lecture seule. Revue du rapport avant publication du frontend.