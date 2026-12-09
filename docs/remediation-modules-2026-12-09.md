# Remédiation par module, « Tout Non » par rubrique, conseiller, codes RS — 09/12/2026

- Test de positionnement : bouton « Tout Non » dans chaque rubrique, aucun bouton global.
- Projet professionnel : conseiller prérempli « Naoufal Guenichi » (modifiable) ; fiches validées inchangées.
- Codes : TAXI = RS5635, VTC = RS5637 (ProjetProfessionnelForm, ContratLocationSection). Le PDF statique VTC du questionnaire porte encore RS5635 (non modifiable sans le fichier source).
- Remédiation : `src/lib/remediationModules.ts` (calcul pur), `remediationModulesLecture.ts` (lecture + ajout de contact), carte `RemediationModulesCard`, section du PDF Contrôle qualité.
  - Échec = quiz de module validé < 80 % (choix par défaut, à confirmer). Examens blancs exclus.
  - Table `remediation_contacts` : ajout seul, administrateurs uniquement.
- Vérifications : vitest (remediation-modules, remediation-pdf), contrôle navigateur fictif `src/test/remediation-browser/check_remediation.py` (1280 et 390 px). Fiche CRM réelle : NON PROUVÉ.
