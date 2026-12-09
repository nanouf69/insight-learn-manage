# Planning pratique CMA — rendez-vous de convocation (09/12/2026)

Demande du dirigeant : une seule ligne pour l'épreuve du 04/01/2027 (VTC, jury 1 n°8), avec le créneau jury 14 h 30 conservé et le rendez-vous CMA 13 h 15 + lieu (66 rue Smith, 69002 Lyon) ajoutés.

- Migration 0361 : table annexe `cma_planning_rendez_vous` (ligne, révision, heure, lieu), lecture/ajout admin, modification et suppression refusées.
- Donnée : 1 annotation ajoutée sur la ligne 9d7f4c13… (ajout conditionnel : ligne inchangée et sans annotation préalable).
- Affichage : planning pratique (écran et impression de la semaine) — « Créneau jury », « Rendez-vous CMA », « Lieu » sous le nom du candidat.
- Relecture réelle après ajout : 1 ligne pour l'élève à cette date, 14:30 + 13:15 ; fiche élève, 108 lignes du planning et 179 réservations aux empreintes identiques avant/après ; 0 e-mail créé.
- Tests : `src/test/cma-rendez-vous.test.ts` 4/4 PASS ; contrôle navigateur sur données fictives 1280 px et 390 px PASS.
- NON PROUVÉ : affichage dans le CRM réel avec un compte administrateur. Non publié sur le site en ligne.
- Non fait : écran de saisie d'un rendez-vous ; ajout de la table à la sauvegarde quotidienne.
