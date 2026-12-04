# Périmètre CPF — client facturé Caisse des Dépôts

## Vérification réelle en lecture seule
Au 04/12/2026, les factures enregistrées présentent trois variantes de libellé :
- `CAISSE DES DÉPÔTS ET CONSIGNATIONS` : 978 factures, financement CPF.
- `Caisse des Dépôts et Consignations` : 571 factures, financement CPF.
- ` Caisse des Dépôts et Consignations` : 132 factures, financement professionnel.

Ces nombres portent sur toutes les lignes enregistrées, pas uniquement les factures actives de 2026 dans la période importée. Les annulations, brouillons, corbeille, années et périodes continuent à être filtrés comme avant.

La cause de l’omission est confirmée : le financement « professionnel » excluait les 132 lignes du comparateur alors que leur client est bien Caisse des Dépôts, selon la règle métier donnée par le dirigeant.

## Identification client et limites
- Aucun champ d’identifiant de client (UUID) n’existe sur la table factures. L’identifiant de facture n’est pas un identifiant de client.
- Le champ client_siret est vide pour les 1 549 premières lignes ; les 132 autres contiennent `180.020.026.00`, qui ne constitue pas un SIRET complet vérifié. Aucun identifiant fiable n’a donc été inventé ni ajouté à la facture.
- Les variantes réelles vérifiées ont le même libellé complet après normalisation des accents, casse et espaces. Ce libellé complet est la preuve disponible utilisée pour les trois onglets.
- Les libellés courts ou inconnus (`CDC`, `Caisse des Dépôts`, suffixe non vérifié) et clients absents restent « Client facturé à vérifier — hors comparaison ». Aucun rapprochement approximatif ne les inclut.
- Les factures d’un autre client sont exclues même si leur financement porte CPF.

## Corrections
- Une condition client partagée alimente les deux listes d’absences et le troisième onglet détaillé, indépendamment du financement vide, CPF ou professionnel.
- Les factures CRM ne sont ni modifiées ni reclassées : seules leurs lectures/comparaisons changent.
- L’apprenant n’est jamais le client facturé Caisse des Dépôts. Une identité affichée comme rapprochée nécessite une référence CPF explicite, son lien vers la fiche CRM et un dossier concordant ; les conflits et doublons restent non identifiés.
- Le CRM actuel ne possède toujours pas de numéro de dossier CPF dédié prouvé : les champs engagement/convention ne sont pas réinterprétés comme CPF. L’apprenant et les écarts financiers restent non vérifiables en l’absence de cette preuve, même lorsque le numéro de facture correspond.
- Le montant facturé et le règlement restent séparés ; les autres contrôles, archives et règles de périodes sont conservés.

## Vérifications
- 90 tests unitaires PASS : 38 comparateur, 27 écarts, 15 périmètre client, 10 rapprochement historique.
- Cas concrets : trois variantes réelles ; CDC avec financement absent/vide/professionnel ; autre client malgré CPF ; CDC abrégé ou suffixé ambigu ; identité non déduite du client facturé ni du seul lien de facture ; autres SIRET et périodes ; non-mutation des sources.
- Parcours navigateur isolé sur les trois onglets à 320, 390, 768 et 1280 px : factures CDC sans financement/professionnel incluses, autre client CPF exclu, CDC abrégé signalé, dossier manquant non identifié, CSV détaillé sans identité fabriquée, périodes et imports préservés.
- Aucun appel financier réel du navigateur : transports interceptés, écritures hors archivage fictif interdites.

## Publication
Interface en aperçu, non publiée. Aucune migration ni modification de facture/paiement ; publication du frontend uniquement après revue. Fichier CPF réel et vraie session administrateur non vérifiés : pas de validation production annoncée.