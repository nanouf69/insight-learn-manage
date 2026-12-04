# Rapprochement manuel des candidats CMA

## Cause confirmée dans le code
Le bouton « À rapprocher » n’existe que pour les lignes PDF sans fiche liée. Une ligne déjà rattachée, comme celle montrée sur la capture, n’offre pas cette action. Le service actuel refuse aussi un second rattachement vers une autre fiche. Une recherche plus large par nom ou prénom ne suffit donc pas à résoudre ce cas.

## Correction proposée
- Afficher « Rapprocher / vérifier la fiche » sur chaque ligne CMA, même déjà rattachée, et ouvrir cette même action depuis l’alerte correspondante.
- Présenter le nom original du PDF, la date, l’heure, la fiche actuellement liée et les candidats trouvés par nom **ou** prénom. Aucun choix automatique ; liens vers les fiches pour vérifier l’identité.
- Pour une ligne non liée : conserver le circuit existant. Pour une ligne déjà liée : permettre une correction explicite de la fiche de destination, après confirmation montrant l’ancienne et la nouvelle fiche.
- Conserver la ligne originale et chaque ancien rattachement dans un journal daté ; aucune fusion de fiches, aucune suppression. Le lien effectif corrigé sera lu de manière identique par le calendrier et les alertes.
- Refuser les changements concurrents périmés et confirmer le résultat enregistré avant d’afficher un succès. Une simple ressemblance de nom ne prouve jamais l’identité.

## Limites et protections
Ne changer ni date ni heure d’examen, ni inscription en formation, ni signature, ni réponse, ni jalon. Ne rattacher aucun candidat réel pendant les tests. Une correction de lien affectera uniquement la fiche à laquelle cette ligne d’examen apparaît associée ; l’historique restera consultable.

## Vérifications avant publication
Tests sur fiches fictives : même nom, même prénom, homonymes, fiche déjà liée, ligne en attente, confirmation annulée, double clic et concurrence. Vérifier calendrier + alerte après confirmation, sur mobile et ordinateur. Contrôler en lecture seule la ligne réelle montrée dans la capture et la version du site ; signaler toute vérification impossible.

## Technique
Ajouter un journal append-only et une opération serveur administrateur de correction avec contrôle de version et readback. Partager la projection de rattachement effectif entre les lecteurs CMA, sans réécrire les lignes sources. Tester les droits et les invariants sur une base jetable avant tout déploiement. Fournir le rapport avant publication ; aucune publication automatique.