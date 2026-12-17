# Audit du stockage du navigateur et des parcours de connexion — 17/12/2026

Lecture du code uniquement. Aucune donnée élève lue, modifiée ou supprimée. Rien n'est publié.

## Sources de remplissage (espace élève)

| Famille de clés | Contenu | Croissance | Risque | Décision |
|---|---|---|---|---|
| `answer_save_item_v2:*` | une copie par envoi de réponse | illimitée (jamais retirée avant le 17/12) | cause principale | compactage sûr (preuve serveur une à une) |
| `answer_save_ack_v2:*` | marqueur d'accusé (≈ 70 caractères) | illimitée, petite | faible, réelle sur des mois | conservés ; retrait = accord à demander |
| `answer_save_queue_v1` | double de la file en attente | bornée par la file | faible | inchangé |
| `answer_write_seq_v1` | un numéro par exercice | bornée par le nombre d'exercices | faible | inchangé |
| `autosave_*` et `autosave_pending_*` | formulaires pédagogiques, signature comprise, en deux exemplaires | bornée (2 par formulaire) | moyenne (images de signature) | inchangé ; alléger = accord à demander |
| `exam_result_backup_*` | secours d'une note non confirmée | une par matière en échec d'enregistrement, jamais retirée | faible à moyenne | inchangé ; retrait après preuve serveur = accord à demander |
| `noyau_v2_answer_queue_*`, `noyau_v2_revisions_confirmees_v1` | files des examens blancs, liste « résolue » qui s'allonge | lente | faible à moyenne | inchangé |
| `module_pages_pending_v1:*` | pages lues, une clé par module | bornée | faible | inchangé |
| `quiz_result_save_queue_v1`, journaux quiz TAXI, brouillons pratique TAXI, équipements | une entrée par quiz ou activité | bornée | faible | inchangé |
| `onboarding_*`, `onboarding_doc_*` | dossier de bienvenue (textes, liens), sans fichier | bornée | faible | inchangé |
| `sb-*-auth-token` | session | une clé | — | protégée par la réserve |

Journaux techniques : envoyés au serveur, non gardés dans le navigateur. Signatures : seulement dans les brouillons de formulaires ci-dessus.

## Parcours de connexion

| Parcours | Avant | Maintenant |
|---|---|---|
| Connexion élève (`/cours`) | bloquée si stockage plein | réserve, puis copies prouvées, puis message |
| Connexion générale (`/login`) | bloquée | idem |
| Page de test technique « Pilote apprenant » | erreur brute | idem |
| Lien de mot de passe, toute session ouverte au chargement | bloquée | place préparée au démarrage (réserve libérée si personne n'est connecté) |
| Renouvellement de session en cours de visite | remplace une clé de même taille | inchangé (non reproduit en échec) |

## Mécanismes ajoutés

1. Réserve de connexion (`reserveConnexion.ts`) : clé de remplissage sans donnée, libérée quand la place manque pour une connexion.
2. Surveillance (`surveillanceQuotaStockage.ts`) : mesure par famille (noms et tailles), niveaux normal / attention / critique, compactage sûr déclenché, alerte élève, signalement au centre une fois par onglet, priorité aux réponses en attente.
3. Récupération commune (`reessayerConnexionStockagePlein`) pour les trois écrans de connexion.

## Les 3 tests « tablette partagée » déjà en échec

Cause démontrée, sans lien avec la saturation du stockage :
- le moteur d'exécution des tests (Node 24) fournit désormais `navigator.locks` ; un appel du travail d'envoi arrivé pendant qu'un autre tient le verrou est abandonné sans relance ; dans l'application une relance périodique de 15 s le rattrape, pas dans ces tests ;
- le test « changement d'élève pendant un envoi » utilise en plus une doublure périmée (fonction `invaliderRenouvellementSession` absente).
Effet réel possible : une réponse peut attendre jusqu'à 15 s avant de partir ; aucune perte. Non corrigé (hors périmètre demandé) ; correction proposée : relancer l'envoi quand le verrou est occupé, et mettre à jour la doublure.

## Limites

- Tests navigateur sur banc fictif et serveur simulé (Chromium) ; aucun essai sur Safari/iPhone réel ni sur un vrai compte.
- Un navigateur déjà plein avant la publication n'a pas de réserve : il dépend du compactage des copies prouvées.
- Si la mémoire est remplie par des données non vérifiables, seule l'alerte et la réserve protègent ; rien n'est retiré.
