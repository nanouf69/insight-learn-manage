# Retour depuis une fiche apprenant — 09/12/2026

- Cause : la flèche de la fiche appelait `handleApprenantClosed`, qui supprimait seulement l’identifiant et imposait la liste CRM, contrairement à la flèche générale utilisant déjà l’historique.
- Correction : fermeture de fiche et retour général restaurent la destination précédente et ses paramètres ; retour d’une session autonome vers son URL exacte ; ouverture directe sans provenance reste dans la liste CRM.
- Préservation : état du routeur conservé lors du remplacement de l’URL ; seules les URL de sessions internes sont acceptées comme provenance externe.
- Tests exécutés : `navigation-admin-precedente.test.ts`, 8/8 PASS ; compilation automatique OK.
- Consultation navigateur réelle : NON PROUVÉE. Session du demandeur restaurée, puis accès CRM redirigé vers `/cours-public`. Aucune permission modifiée pour contourner ce refus.
- Aucune donnée apprenant, signature, inscription, note ou e-mail modifiée ; aucune publication.
