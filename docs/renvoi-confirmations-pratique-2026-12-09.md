# Renvoi groupé des confirmations pratiques — correctif du 09/12/2026

Incident : le 03/12, `resend-confirmations` a envoyé une confirmation pour chaque réservation pratique, dates passées comprises (aucun filtre, aucun contrôle d'accès, aucun anti-doublon). Aucun écran du CRM n'appelle cette fonction.

Désormais : administrateur seulement ; aperçu sans effet par défaut ; envoi effectif désactivé tant que le secret `RESEND_CONFIRMATIONS_ENVOI_ACTIF` n'est pas `true`, puis jeton de l'aperçu + phrase « ENVOYER LES CONFIRMATIONS ».
Retenu seulement si : date AAAA-MM-JJ réelle strictement après le jour de Paris, formation vtc/taxi, créneau connu, dossier actif avec e-mail valide, journée ouverte au planning pratique (exclue nulle part), un seul créneau par élève + formation, aucune confirmation identique dans l'historique.
Limite : deux clics strictement simultanés ne sont séparés que par la relecture de l'historique avant chaque envoi (pas de verrou en base, pas de migration).

Tests : `deno test supabase/functions/resend-confirmations/core_test.ts` — 15/15 PASS (données fictives, transport simulé). Aucun envoi réel, aucune écriture.
