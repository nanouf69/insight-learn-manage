# Déplacement pratique à la session suivante — 14/12/2026

## Fonctionnement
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
