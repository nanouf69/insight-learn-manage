# Test de positionnement — commentaire automatique (09/12/2026)

- Boutons « Tout cocher Oui / Non » retirés du test.
- Nouveaux tests : niveaux par rubrique, alertes et conclusion calculés à la validation et rangés à côté des réponses (réponses inchangées). Affichage : Contrôle qualité (fiche CRM) et PDF « Fiche de positionnement stagiaire ».
- Anciens tests : aucun changement. Aperçu en lecture seule remis au dirigeant (278 tests : 262 commentaires possibles, 16 tests incomplets sans commentaire).
- Codes RS : non modifiés. Le répertoire officiel indique RS5635 = TAXI, RS5637 = VTC ; l'inversion demandée attend confirmation.
- Limite connue : dans l'espace élève le test précède la fiche projet professionnel ; l'alerte « Incohérence à vérifier » n'est donc calculée que si l'ancienneté du permis est déjà connue à la validation.

Contrôles : PASS 10 tests automatiques (règles + PDF) ; PASS PDF fictif relu ; PASS parcours fictif 1280 px et 390 px (envoi intercepté, aucune écriture réelle). NON PROUVÉ : fiche CRM réelle (pas d'accès administrateur), publication.

## Rattrapage des anciens tests (11/12/2026, accord explicite du dirigeant)

- Sauvegarde figée des 279 tests : `positionnement_rattrapage_sauvegarde_20261211` ; commentaires calculés avec `positionnementAnalyse.ts` : `positionnement_rattrapage_commentaires_20261211`.
- Écriture conditionnelle (test identique à sa sauvegarde, sans commentaire, mention du jour) : seuls `niveaux_rubriques` et `commentaire_positionnement` ajoutés.
- PASS : 262 tests mis à jour ; 16 incomplets + 1 déjà commenté intacts ; empreinte des réponses identique avant/après (1adcd87c262fb61e0135896d2681e02c) ; autres champs et dates identiques sur 279/279 ; 0 écriture refusée.
- Permis lu dans la fiche projet professionnel : plus de 3 ans 204, moins de 3 ans 1, inconnu 57.
