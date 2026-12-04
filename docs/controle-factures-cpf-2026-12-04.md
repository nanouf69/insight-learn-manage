# Rapport — Contrôle des factures CPF

**Date : 4 décembre 2026. État : interface en aperçu, non publiée.**

## Résultat livré

Le bouton existant **CRM Facturation > Toutes les factures > Rapprocher l’export CPF (CSV)** ouvre désormais un contrôle dédié, sans modifier le tableau principal ni aucune facture ou aucun paiement.

- **Factures CRM absentes du CPF** : factures CPF émises dans une période effectivement couverte par un export sélectionné, dont le numéro n’est pas retrouvé parmi les lignes `FACTURE`.
- **Factures CPF absentes du CRM** : lignes `FACTURE` de l’export dont le numéro n’est pas retrouvé dans les factures CRM financées CPF du périmètre confirmé.
- Sections séparées **Ambiguïtés et écarts** et **AVANCE** : une avance ne satisfait jamais la présence d’une facture ; un montant différent ou une identité non vérifiable n’est pas classé comme une facture absente.
- Année civile modifiable, 2026 sélectionnée initialement ; période de chaque import explicitement saisie, bornes incluses. Période initiale proposée : 01/01/2026–30/11/2026, selon l’exemple communiqué ; le responsable doit confirmer la période de son propre export.
- Numéros facture/dossier, date d’émission, TTC CRM et règlement CPF distincts, statut, date de règlement, indicateur de contrôle O/N et liens vers les documents CRM lorsque prouvés.
- Totaux séparés : TTC facturé CRM pour les absences CRM ; règlements CPF pour les absences CPF et avances. Aucun TTC facturé CPF ni solde de paiement n’est inventé.
- Export CSV des absences, écarts et avances ; téléchargement des exports originaux.

## Import et conservation

Le format accepté est celui communiqué : UTF-8, séparateur `;`, colonnes

```text
NUMERO_DOSSIER;NUMERO_FACTURE;TYPE FACTURE;DATE_EMISSION_FACTURE;MONTANT_REGLEMENT;STATUT_REGLEMENT;DATE_REGLEMENT;DOSSIER EN CONTROLE O/N
```

Les guillemets CSV, espaces dans les montants, décimales françaises, dates françaises ou ISO et le BOM UTF-8 sont gérés. Numéros conservés comme textes ; les zéros initiaux ne sont jamais retirés. La normalisation du rapprochement retire uniquement les espaces et harmonise la casse/Unicode : elle ne transforme pas `000123` en `123`, ne retire pas les tirets et ne fait aucune comparaison approximative de noms.

Chaque export original est conservé avec société, SIRET, période, nom, auteur et date serveur. Lecture/ajout réservés aux administrateurs. Les originaux ne peuvent pas être modifiés ou supprimés, y compris par une écriture technique ordinaire. Aucun export réel n’a été importé par ces tests.

- Même contenu, même SIRET, même période : deuxième import refusé comme doublon ; concurrence testée.
- Exports chevauchants : répétitions identiques déduites du calcul, originaux conservés.
- Deux répétitions dans **un même fichier** : conservées et signalées comme ambiguës, pas supprimées comme un doublon d’import.
- Versions ou règlements différents pour un même numéro : conservés dans les ambiguïtés, jamais cumulés arbitrairement.
- Trou entre deux périodes : il reste hors couverture ; les factures de ce trou ne sont pas déclarées manquantes.
- Date d’émission hors période déclarée : import refusé avant enregistrement ; la période doit être corrigée explicitement.
- Lecture incomplète d’archives ou factures : résultats d’absence masqués, erreur visible et bouton Actualiser.

## Limites importantes et cause de l’ancien résultat

**Ancien contrôle** : il attendait un export de dossiers avec `NOM`, `PRENOM`, `STATUT_DOSSIER`, `MONTANT_FACTURABLE`, comparait nom + montant et fixait l’année à 2026. Ce n’est pas le schéma réel de règlements indiqué. Il ne conservait pas les fichiers. Son ancien affichage n’est plus accessible depuis le bouton ; les anciennes fonctions et tests restent conservés pour non-régression.

**Identité CPF** : inspection du schéma actuel et des lecteurs CRM : aucun numéro de dossier CPF dédié et fiable n’a été trouvé. `numero_dossier_cma` concerne l’examen CMA ; `numero_engagement` et `numero_convention` ne sont pas prouvés comme des références CPF. Ils ne sont donc pas réinterprétés. Le fichier décrit ne contient pas non plus de nom/prénom. Conséquence : l’identité réelle reste **Non identifié** et aucun lien élève n’est inventé. Un numéro de facture trouvé ouvre sa facture CRM, mais ne constitue pas à lui seul une preuve d’identité CPF. Le moteur sait vérifier une référence CPF explicitement qualifiée et une identité dossier stable ; aucun rattachement réel n’a été fabriqué pour alimenter cette vérification. Une source CRM CPF prouvée serait nécessaire pour afficher les noms réels.

**Émetteur** : les factures historiques CRM n’ont pas de champ SIRET émetteur individuel. Les modèles actuels portent SERVICES PRO/FTRANSPORT, SIRET 82346156100016, confirmé antérieurement par le dirigeant. Le contrôle exige une confirmation explicite du périmètre du centre et de la couverture d’émission. Les exports d’un autre SIRET peuvent être conservés séparément, mais ne sont pas comparés aux factures CRM faute de preuve de leur périmètre. Aucun SIRET client/financeur n’est pris pour le SIRET du centre. Aucun champ de facture historique n’a été modifié pour remplir ce manque.

**Montant** : `MONTANT_REGLEMENT` est un règlement, pas le montant facturé. Une différence avec le TTC CRM est un signal à examiner, pas la preuve d’une erreur comptable ou d’un paiement manquant.

**Couverture** : un export ne prouve pas qu’une facture absente n’a jamais existé dans CPF ; les intitulés d’absence portent uniquement sur les exports sélectionnés et le périmètre déclaré. Si un export est filtré sur les dates de paiement plutôt que d’émission, cette couverture doit être clarifiée avant de confirmer le contrôle.

**Excel** : les identifiants sont conservés en texte dans le CSV et restent inchangés dans l’application. Pour éviter la conversion automatique d’Excel à l’ouverture, importer les colonnes de numéros en type Texte ; la conversion automatique d’un logiciel externe ne peut pas être garantie par le CSV.

## Tests exécutés

### PASS — 72 tests ciblés

38 tests du nouveau contrôle : 8 colonnes, UTF-8/guilllemets, zéros, montants invalides, types inconnus, années 2025/2026, dates invalides, périodes ordonnées et bornes, trou de couverture, SIRET, financement CPF seul, correspondance exacte, référence/identité inconnue ou ambiguë, avance distincte, règlement/TTC séparés, doubles imports, répétitions internes, versions divergentes, doublons CRM, brouillons/annulations/achats/avoirs, totaux, non-mutation et sécurité CSV.

34 tests voisins exécutés : ancien moteur CPF, corbeille, factures collectives, rattachements, révisions de factures et identité fournisseur. Aucun échec.

### PASS — PostgreSQL jetable

17 contrôles exécutés sur une base locale jetable, sans connexion à la base réelle : admin/élève/anon, SIRET, période, contenu vide, original/auteur relus, unicité, périodes chevauchantes, isolation SIRET, refus de modification admin et technique, refus de suppression technique, deux imports concurrents, factures et paiements inchangés avant/après.

### PASS — Parcours navigateur avec transport fictif

320, 390, 768 et 1280 px :

- Jeu synthétique conforme au schéma : **386 lignes = 336 FACTURE + 50 AVANCE, toutes Versé**. Il ne s’agit pas du fichier réel, qui n’a pas été transmis.
- Import refusé hors période ; import valide, archivage et relecture de l’original ; original téléchargé identique **octet pour octet**, BOM et fins de lignes compris.
- Deux onglets, numéros affichés horizontalement, identité non inventée, avances et écarts séparés, CSV des écarts téléchargé et relu.
- Réimport exact, export chevauchant, erreur de lecture bloquante et reprise, changement d’année/SIRET.
- Aucun débordement global ni du cadre, tableau défilable localement ; rendu inspecté sur captures.
- Toutes les sorties externes interceptées/bloquées ; seules écritures simulées vers les archives CPF, aucune écriture facture/paiement.

390 et 1280 px supplémentaires : ouverture/fermeture depuis le **bouton existant de Toutes les factures**, sans erreur navigateur ni écriture, page réelle du code avec données simulées.

Compilation automatique : OK. Vérification de format des modifications : OK.

## Activation / publication

La conservation sécurisée des exports est installée dans Lovable Cloud, commun à l’aperçu et au site ; structure relue et protection d’immutabilité confirmée. **Zéro export réel** au contrôle, aucun dossier ni paiement réel modifié par les tests.

**Interface non publiée.** Il faut publier le frontend pour que le nouveau bouton et les deux onglets soient disponibles sur gestion.ftransport.fr. Aucun nouvel envoi d’email ni publication n’a été lancé.

**NON PROUVÉ** : import du fichier réel, rapprochement de ses 386 lignes réelles, identité CPF des élèves sans source dédiée, accès avec une véritable session administrateur et résultat sur le site publié. Ne pas considérer les tests simulés comme une validation comptable de production.