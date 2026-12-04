# Quatrième onglet — Contrôle de toutes les factures CPF

## Résultat et périmètre
Ajout dans « Rapprocher l’export CPF (CSV) » d’un quatrième onglet, sans changer les trois projections précédentes ni les exports existants. Il utilise les archives cochées, l’année civile et le SIRET déjà sélectionnés. Aucune migration, facture, paiement, rapprochement ou donnée réelle modifié ; aucune publication effectuée.

Une ligne par numéro FACTURE distinct, selon la normalisation exacte existante (casse/espaces, jamais rapprochement approximatif, jamais conversion numérique). Toutes les variantes originales de numéros et dossiers sont conservées. Les archives chevauchantes ne doublent pas les observations identiques ; les répétitions internes et observations multiples restent signalées, sans cumul CPF ni choix arbitraire. AVANCE et AVOIR sont exclus de ce tableau ; la section AVANCE existante reste inchangée.

Colonnes : destinataire enregistré, apprenant prouvé par lien facture/dossier/fiche, dossier CPF/CRM, numéros originaux CPF/CRM, dates d’émission, type/statut/contrôle, règlement CPF, facturation CRM, facturation CPF facultative, règlement CRM disponible, dates de règlement, écarts comparables signés et absolus, constat et motifs, lien facture CRM lorsqu’une facture unique est retrouvée. Absence de destinataire = Non renseigné, identité non prouvée = Non identifié.

## Constats et preuves
- Facture CRM manquante : aucun numéro exact dans le périmètre CDC confirmé.
- Rapprochement ambigu : plusieurs factures CRM, observations CPF distinctes ou répétitions internes ; aucun écart calculé ni règlement CPF cumulé. Une facture CRM unique peut rester consultable même si ses observations CPF sont ambiguës.
- Écart à vérifier : divergence prouvable de format, dossier, émission ou même base financière ; date de règlement incohérente, montant négatif ou dossier en contrôle également signalés. Pas d’erreur de facturation déduite d’un règlement partiel.
- Facture CRM retrouvée : numéro unique retrouvé mais preuves insuffisantes pour conclure conforme.
- Conforme : dossier/identité prouvés, formats/dates concordants, dossier explicitement non en contrôle, deux bases comparables (facturation et règlements) disponibles et égales au centime ; règlement CRM unique de même date et CPF Versé. Conformité limitée aux données comparées, pas certification bancaire/pédagogique.

MONTANT_REGLEMENT n’est jamais présenté comme facturation. Le format standard à huit colonnes ne peut donc pas établir « Conforme » à lui seul. Un statut payé CRM sans montant disponible ne prouve aucun encaissement. Les règlements CRM multiples/date inconnue ne sont pas comparés à une observation CPF unique.

Filtres additionnels : constat, statut règlement CPF, dates d’émission du/au, cumulés avec l’année et les périodes des archives cochées. Compteurs par constat. Période inversée signalée et export refusé. CSV complet des lignes affichées : une ligne par facture, toutes colonnes, identifiants CRM, motifs, observations/répétitions ; formule CSV neutralisée, numéros originaux et zéros conservés.

## Vérifications exécutées — PASS
- Vitest : **112/112 tests**, cinq fichiers : toutes-factures-cpf (21), controle-cpf (38), ecarts-facturation-cpf (27), cpf-identites-numeros (11), client-facture-cpf (15).
- Exhaustivité : exemple synthétique du format communiqué, 386 lignes dont 336 FACTURE/50 AVANCE → exactement 336 lignes et 336 numéros distincts dans le tableau/CSV.
- Cas manquants/retrouvés/conformes/ambigus, répétitions/chevauchements, montants partiels/négatifs, dossier absent/différent, paiements multiples, dates, arrondis et écarts au centime, non-financement CPF CDC/autres clients/sociétés, année/périodes, originaux et CSV.
- Non-régression : snapshots des résultats métier avant/après (pas des écrans) et empreinte JSON des sources strictement identiques pour les anciennes projections.
- Navigateur `src/test/controle-cpf-browser/check_all_invoices.py` : **320/390/768/1280 px PASS** ; quatre onglets, 336/336 factures, 15 colonnes atteignables, dernière ligne 000335, lien f-match, en-têtes fixes, barres synchronisées, plein écran/restaurer, filtres et CSV intégral/filtré, erreur de lecture et autre année. Aucune erreur JavaScript, aucune requête d’écriture autorisée ou tentée.
- Parcours existant `check_flow.py` : **320/390/768/1280 px PASS** ; import/archivage fictif, doublons/chevauchements, trois onglets précédents et CSV, erreurs/année/SIRET, aucune écriture financière réelle.
- Captures mobile et dernières colonnes ordinateur relues visuellement ; compilation automatique OK ; git diff --check OK.

## Limites / avant publication
Tests sur données fictives avec toutes les sorties externes interceptées ; ni session admin réelle ni nouvel audit des exports réels effectués. Aucun compte, document, facture ou paiement réel soumis. Le montant réglé CRM affiché est celui des lignes facture_paiements existantes, non une nouvelle validation des justificatifs bancaires. Le CRM actuel ne fournit pas de référence CPF dédiée dans cette lecture : les noms et comparaisons restent non prouvés lorsque ce lien manque, volontairement.

Le CSV de l’export standard ne donne pas de montant facturé CPF : aucune conformité globale ne doit être annoncée. Le contrôle exhaustif regroupe les observations ambiguës en une facture avec motifs, sans inventer un total de règlement. La lecture complémentaire en échec reste signalée ; aucune valeur de remplacement supposée.

**À publier : frontend uniquement**, pour afficher le quatrième onglet. Aucun contrôle serveur à déployer et aucune migration requise pour ce changement. Rapport fourni avant publication ; publication non exécutée dans cette demande.
