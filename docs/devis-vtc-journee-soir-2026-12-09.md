# Devis VTC présentiel : Journée 66 h / Soir 46 h (09/12/2026)

Demande du dirigeant : en formation initiale VTC présentielle, Journée = 66 h ; dès que l'option Soir est choisie, c'est 46 h, même si le parcours avait été choisi en Journée.

## Cause
Page publique `/devis-personnel` : le parcours (« présentiel journée », 66 heures) et le créneau (« Soirée 17h-21h ») étaient deux champs indépendants. Journée + Soirée donnait un devis « 66 heures / Créneau : Soirée » et un programme journée.

## Règle unique
`supabase/functions/_shared/formuleVtcPresentiel.ts` (réexporté dans `src/lib/devis/`) : `resoudreFormuleVtc(parcours, créneau)`.
- Créneau renseigné = il décide ; sinon le parcours décide.
- Journée : 60 h + 6 h = 66 h ; Soir : 40 h + 6 h = 46 h. Même prix, option frais d'examen conservée.
- Formulaire, aperçu, données envoyées, PDF du devis et PDF du programme lisent ce résultat.
- Session : en Soir, seules les sessions du soir réelles (lecture `sessions_publiques_devis`), futures, 40 h, 17:00–21:00 sont proposées. Une session devenue incompatible est retirée avec un message ; à défaut la génération est refusée (`controleDevisVtc`).
- Programme : durées issues de la formule ; session contradictoire = « Session incompatible avec la formule », aucun calendrier, total non modifié.
- Serveur (`submit-devis-personnel`, NON déployé) : refuse un mélange, et ne rattache qu'une session unique du bon type.

## Horaires du soir
Sessions du soir enregistrées (lecture seule, 09/12/2026) : septembre 2026, novembre 2026, 11–24 janvier 2027 : toutes 17:00–21:00, 10 soirées × 4 h = 40 h.
Écart : l'horaire dicté « 17h20 – 21 h » ne correspond à aucune session enregistrée (17h20–21h = 3 h 40 par soirée, 36 h 40 sur 10 soirées, donc pas 40 h). Rien n'a été changé ; à confirmer par le dirigeant.

## Autres chemins vérifiés
- Devis du CRM (fiche apprenant) : modèles « VTC soir » distincts, pas d'option de créneau, pas de durée présentielle imprimée : pas de mélange possible.
- Pas de duplication ni d'édition d'un devis public ; lien `?type=` couvert.
- Devis signés, e-learning, TAXI, TA/VA, FC, pratique : inchangés.

## Tests (données fictives, réseau simulé)
- `src/test/formule-vtc-presentiel.test.ts` : 17/17.
- `src/test/devis-soir-browser/check_devis.py` : 7/7 (PDF relus avec pypdf).
