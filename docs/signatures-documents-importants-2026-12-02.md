# Signature obligatoire des documents importants

Règle : un apprenant doit tracer sa propre signature sur chaque document important avant de le valider. Un nom, une case ou une signature d'un autre document ne suffit pas. Les anciens documents ne sont jamais resignés ni réécrits.

## Parcours lus et corrigés
- ProjetProfessionnelForm, CompetencesChecklist, EvaluationAcquisForm : zone manuscrite ajoutée, restauration dans les brouillons, signature dans la remise.
- AnalyseBesoinForm : signature déjà obligatoire ; simple clic ne marque plus le document signé, tracé nécessaire.
- CGVAcceptanceForm et CGVReglementForm : zones manuscrites ajoutées, remise sans signature refusée, anciennes acceptations conservées.
- PreInformationPublic : analyse/projet déjà munis d'un canevas ; clic vide refusé, test doté de sa propre signature (plus de reprise de celle du projet/analyse), contrôle commun avant envoi.
- SignaturePad partagé : canevas transparent/blanc et simple clic refusés, tracé visible nécessaire.
- useAutoSave, saveFormDocument, savePublicFormDocument : contrôle client avant validation finale, brouillons non bloqués.
- DocumentsCompletes et document-individuel : signature propre déjà lue pour les documents pédagogiques ; aucune substitution ajoutée.
- build-dossier-apprenant et BulkDownloadDialog : nouveaux PDF pédagogiques sans copie de signature élève provenant d'un autre document.

## Autres parcours lus, sans modification métier
- Step12 : signature déjà obligatoire ; utilise SignaturePad renforcé.
- AttestationSignatureForm et LocationSignatureForm : signature et consentement déjà requis ; utilisent SignaturePad renforcé.
- DevisFcTaxiSignature : tracé déjà requis, circuit spécifique inchangé.
- save-public-form et onboarding-invitation : code serveur consulté ; enforcement complet non installé. Aucun droit, réglage, migration ni fonction déployée.
- Satisfaction/Signalement et formulaires financeur : hors signature pédagogique obligatoire, circuits laissés inchangés.

## Vérification et limites
- Tests unitaires : types obligatoires, champs signature propres, pixels blancs/transparents/refus simple pixel/tracé, brouillons et satisfaction hors blocage.
- Tests du transport client : refus avant envoi, puis signature et réessai ; files et autosauvegardes existantes rejouées.
- Navigateur : vrai CompetencesChecklist isolé, sans compte ni accès réseau externe, 1280×1800 souris et 390×844 tactile : refus vide, refus clic, acceptation tracé visible. Ceci ne prouve pas une remise avec compte apprenant et relecture serveur réelle.
- Protection anti-contournement serveur : attend autorisation explicite ; « pas compris » n'a pas été traité comme un accord. Aucune publication effectuée.