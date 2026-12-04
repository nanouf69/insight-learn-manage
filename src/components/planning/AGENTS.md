# Planning pratique

- Manual CMA reconciliation searches both surname and given name, deduplicates only by fiche ID and requires explicit selection; read errors block reconciliation. Why: partial name matches suggest candidates but never prove identity.

- Import PDF planning CMA : lecture locale sans IA (`cmaPlanningImport.ts`), rapprochement prudent (ambigu/à vérifier = choix manuel), ajout seul dans `cma_planning_lignes` sans modifier la fiche apprenant ; why: aucun candidat perdu, aucune date de fiche écrasée ni mail déclenché.
- Lignes PDF sans fiche certaine : `cma_planning_attente` (append-only, clé source/date/heure/filière/jury/n°/nom normalisé), affichées « À rapprocher » ; rattachement uniquement via RPC `rattacher_attente_cma` (ligne + trace dans `cma_planning_attente_rattachements`) ; calendrier dédoublonne par ID de fiche, jamais par nom ; why: aucun oubli, pas de compte fictif, homonymes jamais fusionnés.
- Planning pratique → sessions : `reconcilier_inscriptions_pratique` (admin/serveur) ajoute seulement les inscrits du planning manquants dans la session pratique du jour (dates ≥ aujourd'hui), appelée à l'ouverture des Sessions et après attribution d'une date ; `pratique_creneaux_planifies` doit accepter « 9h-12h » ; why: le planning est décisif, aucun inscrit oublié, rien retiré.
