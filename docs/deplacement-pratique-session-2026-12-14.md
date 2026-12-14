# Déplacement pratique à la session suivante — 14/12/2026

## Version initiale, avant l’accord de libération de 17:11 UTC
- Dans **Lettre CMA — Confirmés / à représenter**, chaque ligne possède une icône calendrier de déplacement.
- Des cases permettent une sélection groupée, avec le bouton **Déplacer la sélection**.
- La fenêtre affiche la session actuelle et la prochaine session officielle (ex. 26 janvier 2027 → 30 mars 2027), puis demande une confirmation explicite.
- L’action retire seulement les candidats choisis des listes CMA et « Candidats à former » de la session source, inscrit le statut pratique « déplacé » et conserve un journal du report.
- Aucun e-mail n’est envoyé ; fiche, réponses, notes, documents et réservations ne sont pas supprimés.
- **Limite de sécurité** : si un candidat du groupe possède une réservation pratique, tout le groupe est refusé sans écriture. Une date réservée n’est donc ni masquée ni libérée silencieusement.

## Serveur et droits
- Migration `0367_deplacement_pratique_session_suivante` : table append-only `pratique_deplacements`, RPC admin `deplacer_candidats_pratique`, retrait exact des marqueurs source et relecture.
- Migration `0368_deplacement_pratique_index_lecture_admin` : index et politique admin équivalente optimisée.
- Identifiant d’opération : le même clic relancé ne crée pas de doublon ; une opération réutilisée pour un autre groupe est refusée.
- Pendant le report, les sauvegardes automatiques de la page sont suspendues ; après confirmation, les états locaux reprennent les marqueurs confirmés sans réintroduire l’ancienne liste.

## Contrôles réellement exécutés
- 3 essais React : confirmation obligatoire, annulation, cible absente, refus serveur et absence d’appel avant confirmation.
- 30 essais existants ciblés CMA/listes/report : PASS.
- 5 contrats PostgreSQL jetables : groupe atomique, autres candidats et note conservés, réservation = aucun changement, droits admin/anon, journal non modifiable, rejeu et source absente.
- Typecheck : PASS ; journal de build : OK.
- Parcours navigateur admin sur la session réelle du 26 janvier 2027, avec RPC de report simulé et toutes les autres écritures interceptées : sélection d’un candidat, cible 30 mars 2027, confirmation et retrait visuel validés à 1280 px et 390 px, aucune erreur de page.
- Lecture après installation : 0 ligne dans `pratique_deplacements`. Aucun candidat réel déplacé par les essais.

## Non couvert volontairement
- Le calendrier mensuel des journées pratiques n’a pas reçu de bouton de report pour une réservation existante : cela exige une règle distincte qui libère la place sans effacer son historique. Attendre le choix du dirigeant.
- Aucun report réel n’a été exécuté et aucune publication n’a été lancée.


## Version actuelle — accord du 14/12 à 17:11 UTC
Le dirigeant confirme les actions individuelles et groupées, depuis la lettre CMA **et les cartes des journées du Planning pratique dans Examen et Réussite**. Il autorise la libération de la place actuelle, avec conservation de la réservation et des signatures. Cette règle remplace le refus initial de toute réservation décrit ci-dessus.

- Cases par candidat, bouton individuel et action groupée par journée/filière ; fenêtre avec les places à libérer et prochaine session officielle, confirmation explicite.
- `deplacer_candidats_pratique_v2` (0369) vérifie la liste et les réservations affichées, verrouille les lignes, refuse une réservation changée ou hors période, puis archive les originaux dans `pratique_deplacements.reservations_originales` et date la libération (`liberee_le`).
- Les fiches apprenants (dont notes et dates d’examen), inscriptions, signatures et EDOF ne sont pas modifiés. Aucun e-mail ni nouvelle journée automatiquement réservée. L’ancien RPC reste inchangé.
- La projection `reservations_pratique_actives` sert au planning, à la capacité serveur, à la réconciliation et aux lectures opérationnelles des services de réservation/confirmation. Les lecteurs de preuves, heures, signatures et relevés figés restent sur les sources historiques.
- Le calendrier mensuel ne réintroduit pas le candidat via son inscription historique. Il conserve ses documents/signatures dans la session d’origine. L’historique des déplacements est consultable en bas d’Examen et Réussite.
- La dernière destination du journal est utilisée pour les listes de la session suivante ; les anciens statuts sans journal gardent leur traitement antérieur. Les nouvelles lignes historisées ne proposent pas l’ancienne annulation de statut, qui ne pourrait pas restaurer la réservation sans risque.
- 0370 refuse toute ancienne sauvegarde du planning qui enlève les marqueurs de retrait confirmés.
- Un futur choix explicite reprend la ligne libérée par CAS sans toucher à son original archivé. Une première confirmation répétée ne remplace pas une réservation encore active (`ecritureReservation`).

### Contrôles de cette version
- 11 contrats PostgreSQL jetables PASS : libération/empreinte exacte des originaux, fiches et inscriptions inchangées, groupe atomique, CAS périmé, hors période, droits admin/anon et lecture propriétaire, journal immuable, rejeu, nouvelle réservation, capacité/réconciliation actives, sauvegarde périmée refusée, calendrier officiel identique à l’application. Les fonctions capacité/réconciliation sont des doublures contractuelles dans ces tests ; leurs définitions réelles ont été relues avant la substitution ciblée de leur source.
- 5 tests React/API ciblés PASS : confirmation, annulation/cible inconnue, refus, réservation affichée transmise, résultat sur un autre candidat refusé. 40 tests voisins supplémentaires PASS (CMA/listes/capacité/statut/rafraîchissement).
- 3 tests Deno du futur choix + 15 tests du renvoi groupé PASS ; Deno check des trois services PASS.
- Navigateur, vrais composants d’Examen et Réussite et toutes les requêtes externes simulées : 1280×1800 et 390×1800 PASS. Individuel/annulation, sélection groupée de deux candidats, disparition du jour source, historique, arrivée dans la bonne destination sans changer les dates des fiches. Aucun réenregistrement périmé après le report ; la sauvegarde initiale à l’ouverture reste existante.
- Les services `confirm-reservation-pratique`, `resend-confirmations` et `auto-send-pratique-booking` ont été déployés pour lire les places actives ; aucun service d’envoi n’a été appelé par les tests, ni cron activé.
- Contrôle réel lecture seule avant/après : 179 réservations actives, 0 libérée, 0 report ; empreinte des 179 originaux (hors nouveau champ NULL) `0cdedde66607f90c10abffe7d98dabd7`, des signatures `30451069aa7feadc2426487082942436`, des fiches `4c385c67dd92842becb41c3237384069`, identiques immédiatement après installation. Au dernier contrôle à 17:26 UTC, les réservations et signatures gardent ces mêmes empreintes, toujours 0 report/0 libération ; l’empreinte globale des fiches a évolué (`7b37216244702e5c75d94a076208a8e1`), sans attribution prouvée. Les tests HTTP sont intégralement simulés et le nouveau RPC ne contient aucune écriture de fiche ; aucune cause extérieure n’est présumée.
- Aucun report réel ni publication de l’interface. Déplacement authentifié sur une vraie fiche et nouvelle réservation réelle volontairement NON EXÉCUTÉS.
