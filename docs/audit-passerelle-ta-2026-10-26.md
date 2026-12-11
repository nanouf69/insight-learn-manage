# Audit session passerelle TA du 26/10/2026 — 11/12/2026

Lecture seule sur les données ; correction de calcul uniquement (aucune signature, inscription, fiche ni déclaration EDOF modifiée). Non publié.

## Causes
1. Journée pratique du 11/12/2026 enregistrée sous deux fiches de session (« Formation pratique TAXI - 11/12/2026 » et « Formation pratique TAXI - Ven 11 déc ») : chaque élève inscrit aux deux → 12 h prévues au lieu de 6 h (6/12 = 50 %).
2. PNDUKYAN : même dossier que son ancienne formation VTC (session « VTC cours du soir - 11 au 24 mai 2026 », examen du 26/05/2026) → +40 h prévues et +20 h signées (10 signatures du soir, apposées les 17/11 et 11/12/2026). Total affiché 56/82 h.
3. PNDUKYAN : dates de la fiche restées au 12–25/01/2026 → fiche traitée comme un ancien dossier (affichage e-learning, activités de mars à mai). NON CORRIGÉ : modification de fiche soumise à accord.

## Correction (calcul)
- Pratique prévue comptée une fois par date (toutes filières).
- TA : session théorique déclarée pour d'autres filières (ni TA ni TAXI) non comptée ; mention affichée, signatures conservées.

## Résultats (calcul de l'application sur les données réelles, lecture seule)
| Élève | Avant | Après |
|---|---|---|
| PNDUKYAN | théorie 50/70, pratique 6/12, total 56/82 = 68,3 % | 30/30, 6/6, 36/36 = 100 % |
| DAKHLAOUI | 30/30, 6/12, 36/42 = 85,7 % | 30/30, 6/6, 36/36 = 100 % |
| BEN ALI | 30/30, 6/12, 36/42 = 85,7 % | 30/30, 6/6, 36/36 = 100 % |
| EL HAJI (dossier 793e…) | aucune théorie inscrite, 6/12 = 50 % | aucune théorie inscrite, 6/6 = 100 % |
| EL HAJI (dossier d0f7…) | 0/30 | 0/30 (inchangé) |

EL HAJI : non inscrit à la session du 26/10 ; deux dossiers ; inscription théorie (session du 7 au 28/09/2026) sur le dossier d0f7 sans signature ; 17 signatures de septembre masquées et pratique signée sur le dossier 793e (EDOF validé le 12/11). Rien modifié : décision du dirigeant.

## Tests
- `src/test/presence-ta-passerelle.test.ts` (5 tests fictifs) PASS ; 67 tests existants présence/heures/signatures PASS.
- Autres élèves : NON PROUVÉ par recalcul individuel ; 55 élèves ont une journée pratique en double (leur dénominateur ne peut que baisser), 1 seul TA (PNDUKYAN) a une session d'une autre filière.
- Compteurs de signatures attendues et droits de signature des anciens créneaux : inchangés.

## Périmètre restreint — 11/12/2026 20:59 UTC (consigne du dirigeant)
Correction limitée au parcours TA et aux sessions débutant à compter du 01/09/2026 (`BORNE_PASSERELLE_TA`) : journée pratique dédoublonnée seulement pour un TA et une date ≥ borne ; ancienne session d'une autre filière écartée seulement si le dossier TA porte une session théorique TA/TAXI débutant ≥ borne. Avant la borne et pour VTC/TAXI/VA : calcul antérieur conservé (la correction « toutes filières » du premier passage est retirée). Aucune inscription, signature ni déclaration EDOF modifiée.

### Sessions TA depuis le 01/09/2026 (calcul de l'application sur données réelles, lecture seule)
| Session | Élève TA | Avant | Après | Constat |
|---|---|---|---|---|
| 07–28/09 | HOMAWOO Komi | 30/30 | 30/30 | aucune journée pratique inscrite ; 21 signatures masquées (consigne 17/10) |
| 07–28/09 | MARZOUKI Bilel | 36/36 | 36/36 | 22 signatures masquées (consigne 17/10) |
| 07–28/09 | LALEYE Fiacre | 6/36 | 6/36 | 0 signature de théorie en septembre ; 14 de juin/juillet masquées (consigne 17/10) ; fiche datée 29/06–20/07 |
| 07–28/09 | EL HAJI Salem (d0f7) | 0/30 | 0/30 | aucune signature ; second dossier |
| sans théorie | EL HAJI Salem (793e) | 6/12 | 6/6 | 17 signatures de septembre masquées sans motif ; pratique en double |
| 26/10–16/11 | PNDUKYAN Harutyun | 56/82 | 36/36 | ancienne session VTC + pratique en double ; fiche datée 01/2026 |
| 26/10–16/11 | DAKHLAOUI Ilyes | 36/42 | 36/36 | pratique en double |
| 26/10–16/11 | BEN ALI Mokhtar | 36/42 | 36/36 | pratique en double |
| 26/10–16/11 | CHALA Rachida | 30/42 | 30/36 | pratique du 14/12 en double, à venir |
| 26/10–16/11 | SOUICI Ahlem | 30/42 | 30/36 | pratique du 14/12 en double, à venir ; fiche datée 01/2026 |
| 26/10–16/11 | RAYMAN Cihan | 30/30 | 30/30 | aucune journée pratique inscrite |
| 04–25/01/2027 | GROUIDI Foued, RACHID Ismail | 0/30 | 0/30 | session à venir, pas de pratique inscrite |

Tests : `presence-ta-passerelle.test.ts` 7/7 (dont 2 de périmètre), 10 autres fichiers présence/heures PASS. Affichage à l'écran : NON PROUVÉ.

### Autres endroits relus (même règle TA, même périmètre)
- Corrigé : attestation de fin de formation (repli sans durées pratiques signées : journée pratique en double = 6 h pour un TA ≥ 01/09/2026) ; compteur « PRATIQUE » de la fiche (le chargeur applique la règle TA même sans filière fournie).
- Conformes par code partagé : carte des taux, taux total de la fiche, bloc heures de Documents, liste « apprenants à 100 % ».
- Non modifiés, à décider : compteur de signatures attendues / listes d'émargements manquants du tableau de bord et droits de signature (l'ancienne session VTC de mai de M. Pndukyan y reste attendue) ; dédoublonnage pratique pour VTC/TAXI (hors périmètre).
- Échec préexistant sans lien : `fermeture-limites-612f754.test.ts` (texte de AuthContext).
