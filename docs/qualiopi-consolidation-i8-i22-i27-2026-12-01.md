# Qualiopi — consolidation I8, I22 et I27 du 01/12/2026

Travail effectué entre 23:14 et 23:20 UTC, en lecture des sources CRM puis écriture limitée aux fiches, liens et états Qualiopi. Les statuts sont des appréciations internes provisoires, jamais une validation du certificateur.

## I8 — Positionnement et admission

### Recherches et échantillons réels

- Les 234 références d'admission comportant un `session_id` dans leurs métadonnées pointent toutes vers une session existante ; aucune session source supprimée n'a été trouvée.
- Le dossier de travail existant recense 18 sessions initiales, 207 inscriptions et 167 inscriptions avec test toutes dates.
- Sur les 16 sessions initiales nommées, 46 tests ont été terminés avant la date de début. Aucun `_validated_at` antérieur au début de session n'a été trouvé.
- Trois échantillons réels ont été relus : formulaires terminés le 08/03 avant une session du 09/03, puis les 24/03 et 25/03 avant une session du 04/05. Dans les trois projets professionnels, `signatureAdmin` vaut `false`. Ce champ ne constitue donc ni une signature ni une relecture administrative.
- Sur l'ensemble des analyses du besoin et projets professionnels contrôlés, 204 champs `signatureAdmin` valent `false` et aucun ne contient une valeur positive exploitable comme signature.

### Session initialement sans test

La session TAXI/TA du 29/06 au 20/07/2026 et son unique inscription ont été retrouvées :

- session : `bc7117ed-c8bb-4a3c-bd81-bd59643df43f` ;
- inscription : `8101e716-c77e-4e57-976f-4adce253b7f1` ;
- dossier : `4f485ef0-1441-486e-bf30-58c3cabbf22f` ;
- deux pré-informations réelles envoyées le 05/06/2026 à 09:51 et 15:23 UTC demandant analyse du besoin, projet professionnel et test de compétences ;
- aucun de ces trois formulaires dans `apprenant_documents_completes` ; aucune ligne dans `documents_inscription` pour ce dossier.

Le mail de 15:23 est maintenant une preuve I8. Il démontre la sollicitation, pas la réception, la complétion ou l'admission. Aucun formulaire n'a été reconstitué.

### État relu

**Documenté**, au lieu de conforme. Le positionnement avant l'entrée est présent sur une partie des dossiers, mais l'exploitation avant l'entrée et la couverture de tous les dossiers ne sont pas démontrées. Deux fiches ont été ajoutées ; **242 liens** sont relus, sans doublon.

## I22 — Développement des compétences

### Preuves réellement consolidées

- Plan Meryem BAISSA signé, `CCF_000546(1).pdf`, reçu et inspecté dans ChatGPT ; original binaire toujours non transféré dans le CRM. Le programme commence en décembre : réalisation et futurs bilans trimestriels non présumés.
- Évaluation manuscrite du dirigeant signée le 01/12/2026, PDF privé existant. Le formulaire porte la date du 01/01/2026 : l'écart reste visible.
- Déclaration de compétences et CV d'Albert AKONO ; ils documentent une revue de compétences, pas une formation continue réalisée.
- Deux exploitations datées de veille/autoformation du dirigeant reliées à I22 : seuils de gestion 2026 et amendes de sécurité routière, avec comparaisons avant/après du 16/09/2026.

### Recherche de participation

Les mails entrants et sortants Formdev, Qualiopieasy, ACTULIA et pédagogie innovante ont été recherchés. Ils contiennent des invitations, rappels, programmes et replays. Aucune confirmation de participation, attestation ou réponse démontrant une participation n'a été retrouvée. La distinction **invitation ≠ inscription ≠ participation** est enregistrée.

### État relu

**Conforme interne provisoire maintenu**, sur des leviers alternatifs réels : évaluation, planification, revue de compétences et veille/autoformation exploitée. Aucune attestation externe n'est exigée comme unique preuve et aucune participation n'est inventée. Une synthèse et quatre liens vers des preuves existantes ont été ajoutés ; **13 liens** sont relus, sans doublon.

## I27 — Sous-traitance Albert AKONO et historique Rim TOUIL

### Cadre et pilotage vérifiés

- Contrat-cadre : PDF privé et signature de l'intervenant du 25/11/2026 vérifiables dans les preuves existantes. Il n'est pas présenté comme signé par SERVICES PRO.
- Certificat CERTIFOPAC original présent et vérifié ; qualification initiale et certification de l'organisme non assimilées à une formation continue.
- Une évaluation des compétences signée et l'enquête formateur signée ont été reliées à I27 comme éléments de pilotage, sans toucher aux deux évaluations historiques conservées.
- Rim TOUIL reste une ancienne intervenante ; ses pièces et la réserve sur mars–août 2026 sont intactes.

### Facture de septembre

Le mail reçu le 26/09/2026 à 18:07:22 UTC de `akonoalbert@gmail.com` est retrouvé : objet « Facture Septembre 2026 », texte « ci-joint la facture Septembre 2026 », indicateur de pièce jointe positif. La pièce jointe n'est ni copiée dans une table CRM ni identifiée dans le stockage privé. Le mail est rattaché à I27 ; il ne prouve pas le contenu, les heures ou le paiement.

### Facture de mars

Cinq objets privés `FACTUREMARS2026.docx` ont été retrouvés dans l'espace de facturation d'Albert, déposés le 28/03/2026 entre 19:42:57 et 19:46:52 UTC. Chacun fait 14 887 octets et porte le type MIME Word DOCX. Ils sont tous conservés, sans fusion ni suppression.

Leur contenu n'a pas été relu : le bucket est privé et la session disponible, redirigée vers l'espace cours, n'a pas permis la lecture administrateur. La présence binaire est prouvée, pas le contenu. Le constat antérieur « original de mars non archivé » est ainsi corrigé sans effacer l'historique.

### Rapprochement des 800 € / 16 h

| Période | Facture | Agenda et émargements | Conclusion probatoire |
|---|---|---|---|
| Janvier | 16 et 23/01, 14h–15h et 17h–18h | Aucun créneau, aucun émargement | 4 h non prouvées |
| Mars | 23/03 13h–14h ; 24/03 17h–18h ; 27/03 14h–15h et 17h–18h | Agenda les 20 et 27/03 aux deux plages ; aucun émargement | 2 h concordent avec l'agenda ; 2 h sans agenda ; 2 h du 20/03 planifiées non facturées |
| Septembre | 18 et 25/09, mêmes plages | Aucun créneau ni émargement ; mail avec pièce jointe | 4 h non prouvées |
| Novembre | 6 et 13/11, mêmes plages | Aucun créneau ni émargement | 4 h non prouvées |

Les quatre lignes restent `en_attente`, chacune à 200 €, sans paiement enregistré. Les créneaux de mai et les deux formulaires signés d'avance le 04/05 ne sont pas utilisés pour valider les heures facturées. Aucune heure n'est validée par un couple agenda + émargement. Aucune mission, signature ou explication fictive n'a été créée.

### État relu

**Conforme interne provisoire maintenu pour le cadre actuel**, avec réserves explicites sur les heures historiques, la signature du seul intervenant sur le contrat et les originaux non lus ou non copiés. Trois fiches et deux liens vers des suivis signés existants ont été ajoutés ; **29 liens** sont relus, sans doublon.

## Contrôles finaux et périmètre

- Nouvelles fiches : 6 au total (2 pour I8, 1 pour I22, 3 pour I27).
- Liens après relecture : I8 = 242 ; I22 = 13 ; I27 = 29. Aucun doublon de couple preuve/indicateur sur les nouvelles fiches.
- I3 reste `documente` avec 16 liens ; I30 reste `documente` avec 91 liens ; I31 reste `documente` avec 7 liens. Leurs horodatages de mise à jour sont inchangés.
- Les quatre lignes de facturation Albert sont relues sans changement d'URL, de statut ou de paiement.
- Aucun élève, formulaire, inscription, session, agenda, émargement, document signé, contenu pédagogique ou autre indicateur n'a été modifié.
- Aucun email, aucune notification, aucune publication sur le site, aucune migration et aucune suppression.
