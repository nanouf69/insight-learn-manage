# Suivi pédagogique par exercice, signature non bloquante, PDF Contrôle qualité — 11/12/2026

## 1. Règle de signature du 04/12 : signalement seul
- `prerequis_cours_autorise` répond toujours vrai (migration 0363) : aucun déclencheur, aucune lecture de cours, aucune sauvegarde ne peut être refusé pour un document ou une signature manquante.
- Écran élève : plus d'écran de blocage ; un encart « Documents à compléter ou à signer » sur l'accueil ouvre la liste à la demande, avec « Retour à mes cours ».
- `upsert-reponse-apprenant` et le texte du mail d'identifiants sont modifiés dans le code mais NON déployés. La règle reste désactivée (`parcours_prerequis_config.actif = false`, 0 compte concerné).

## 2. PDF Contrôle qualité
- Résumé du projet professionnel : mêmes questions et mêmes réponses en clair que le PDF du formulaire (`libellesFormulairesPedagogiques`).

## 3. Suivi pédagogique par exercice
- Échec = résultat < 80 % : quiz de module validé, ou reprise « Refaire les fausses » après laquelle l'exercice reste sous 80 % (bonnes initiales + questions corrigées). Règle confirmée par le dirigeant.
- Constat du 11/12 : sur 1 734 quiz en échec, un seul exercice avait deux quiz validés en échec (un quiz ne se repasse que sur autorisation Admin) ; sans compter la reprise, l'alerte ne se déclencherait presque jamais.
- Registre `suivi_pedagogique_evenements` (ajout seul, P0583) : `reprise`, `message_auto`, `vu_traite`.
- Message automatique : décidé et enregistré par le serveur au 2e échec sur le même exercice, jamais rétroactif (échecs antérieurs au 11/12/2026 17:00 UTC ignorés), plateforme seulement.
- Décompte de la reprise : recalculé par le serveur quand le corrigé figé à l'ouverture existe (42 exercices du module 2), sinon décompte de l'écran de l'élève (source enregistrée).
- Tableau de bord : « Suivi pédagogique de la semaine » (7 derniers jours, comptes techniques exclus), « Vu, traité » et « Tout marquer vu » (date + nom du formateur).
- « Contact fait » : facultatif ; les contacts enregistrés restent affichés et lèvent aussi l'alerte.

## Vérifications
- PASS : vitest (remediation-modules, remediation-pdf, suivi-pedagogique, parcours-prerequis, controle-qualite-projet-pdf).
- PASS : `suivi_pedagogique_sql_contract.py` (12) et `parcours_prerequis_sql_contract.py` (20) sur base jetable.
- PASS : contrôle navigateur fictif `src/test/remediation-browser/check_remediation.py` (1280 et 390 px).
- NON PROUVÉ : parcours réel d'un élève (fin de reprise dans un module, encart sur l'accueil) — aucun compte élève réel utilisé.

## Résolution automatique — contrôles terminés le 11/12/2026
- La lecture additive `suivi_pedagogique_semaine_v2` reconnaît une reprise à 80 % ou plus après l'échec sur le même exercice : « Résolu automatiquement », sans traitement manuel ni réécriture du registre.
- Exclusion des éléments à traiter et de « Tout marquer vu » ; conservation du message automatique, des échecs, des contacts et de la résolution dans l'historique CRM et le PDF Contrôle qualité.
- Correction de la fixture typée `LigneSuiviSemaine` et ajout de tests de résolution à exactement 80 %.
- PASS : 20 tests Vitest ciblés ; 16 contrats SQL sur base locale jetable (80 %, sous le seuil, reprise absente, autre exercice, droits admin, nouvel échec après résolution, empreinte des réponses identique).
- PASS : parcours navigateur fictifs 1280 et 390 px, relecture de la résolution dans le CRM, exclusion de la ligne résolue du traitement groupé, captures relues, aucune erreur navigateur ; PDF fictif généré et relu avec pypdf.
- PASS : journal de compilation « build OK » après les changements. Aucun build/typecheck manuel lancé.
- Aucun envoi, aucune écriture sur les données réelles et aucune publication pendant ces contrôles. Le parcours réel d'un élève reste NON PROUVÉ : essais uniquement fictifs et locaux.
