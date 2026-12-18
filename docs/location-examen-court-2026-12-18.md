# Contrat de location pour examen — 18/12/2026

## Livré, non publié côté application
- Formulaire court (coordonnées modifiables ; TAXI 149 € TTC / VTC 100 € TTC automatiques ; date/heure d'examen ; A livraison/reprise 66 rue Smith, B retrait/dépôt candidat 86 route de Genas ; véhicule du parc).
- Autres champs conservés sous « Détails (facultatif) », particulier par défaut modifiable ; permis et état des lieux à compléter à la remise. Dépôt historique par défaut 500 € conservé, affiché dans le résumé et la confirmation, « Sans caution » disponible dans les détails (0 €).
- Police propre au véhicule reprise du registre partagé ; KIA uniquement dans le registre actuel. Sans police ou police hors période : envoi bloqué. Accord écrit AXA absent : alerte non bloquante et aucune affirmation de couverture location dans le PDF. Originaux des polices non téléversés, comme auparavant : pas de preuve d'AXA inventée.
- Médiateur CM2C à l'article 11.2 (particulier).
- PDF figé au moment de la confirmation, signature du client dans un cadre propre, nouveau PDF signé privé lié à la fiche, original inchangé. Envoi et renvoi exigent une confirmation de l'adresse ; adresse figée recontrôlée côté serveur. Issues inconnues : quarantaine, aucun renvoi automatique.

## Circuit installé
- `contrat-location` : session et rôle admin vérifiés dans la fonction ; préparation insert-only, parc et police recontrôlés côté serveur, empreinte SHA-256 du PDF et destinataire figés ; envoi par le transport Outlook existant.
- `document-signature-public` : traitement dédié du modèle location uniquement, lien personnel aléatoire 24 octets, aucune lecture libre des contrats, contrôle empreinte et consentement, PNG réellement décodé, reçu CAS ; signature persistée une fois, nouveau PDF vérifié à la consultation.
- `documents_a_signer` et stockage privé `documents-a-signer` existants réutilisés. Aucun nouveau droit public, aucun changement de RLS. Migration additive 0374 : ajoute un déclencheur spécifique location empêchant le remplacement du chemin PDF et des zones ; zéro ligne modifiée.
- Ancien contrat figé et autre modèle de document : jamais réécrit par ce circuit. RIB/SIRET, devis, fiches, cours/questions inchangés.

## Vérifications exécutées
- 106/106 tests Vitest : 72 location + 15 attestation + 19 choix pratique ; tout en mémoire, aucun mail/compte/dossier réel. Cas positifs et négatifs : coordonnées, tarifs/options, assurance propre/absente/expirée, non-blocage des détails et de l'accord écrit absent, consentement/PNG vide/réel, empreinte, original inchangé, nouveau PDF, readback, erreurs storage, double clic, idempotence, quarantaine d'envoi/renvoi, adresse confirmée.
- 6 contrôles PostgreSQL jetables : zéro mutation à l'application de la migration ; chemin/zones figés ; autres modèles non impactés ; élèves/anon refusés ; administrateur conserve lecture/upload ; signature unique et preuve signée immuable.
- PC 1280×1800 / mobile 390×844, Chromium : vrais formulaires et SignaturePad, données/transport réseau fictifs (HTTPS interdit sauf lectures interceptées). Formulaire court, détails repliés, particulier par défaut, switch TAXI/VTC, options, sélection KIA/Sharan et blocages, confirmation/annulation/envoi/renvoi, signature dessinée, reçu relu et téléchargement. Aucun compte réel ni API d'écriture réelle.
- PDF papier fictif téléchargé et relu (7 pages) : prix, date/heure, option A, permis à la remise, CM2C, SIRET historique identique, aucune certification de couverture. Nouveau PDF signé testé via vrai adaptateur serveur avec stockage fictif et via générateur pdf-lib.
- Deno check sur copie isolée : deux fonctions PASS. Compilation de l'app : build OK.
- Fonctions déployées : sans session `contrat-location` refuse 401 ; faux lien de signature GET/submit refusés 404. Aucun contrat écrit ni mail envoyé lors de ces contrôles.
- Avant/après déploiement et contrôles : 42 documents, 0 location, 18 fichiers de signature, mêmes empreintes (documents 38c1c8a3d93cf71b771362d9a59066fb ; fichiers 5f4e318956e0a78dac3a6c3e0d133e6a).

## Non prouvé / limites
- Réception réelle Outlook et signature réelle en production : volontairement non testées (aucun mail réel autorisé).
- iOS/Safari/Android physiques : non testés ; essais mobile = Chromium à largeur mobile.
- Police du véhicule : registre déclaré, pas certification de l'assureur. Accord écrit/conditions manquants non inventés ; vérifier avant remise effective.
- Les autres clauses conservées ne constituent pas une nouvelle certification juridique du modèle.
- Pas de signature du loueur fabriquée : le loueur établit et envoie le contrat, seul le client signe par ce circuit.
- Lien personnel = secret d'accès à préserver ; URLs des PDFs temporaires (1 h client, 10 min admin).

## Publication
L'envoi est activé après réussite des tests et les fonctions ciblées sont déjà installées. La nouvelle interface n'a pas été publiée : publier la version de l'application pour la rendre accessible sur gestion.ftransport.fr. Aucun nouvel envoi automatique : un administrateur doit confirmer chaque adresse.
