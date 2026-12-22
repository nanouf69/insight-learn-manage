/**
 * Catégorie commune au rapprochement bancaire et à « Compte de résultat et bilan ».
 * Source unique : la catégorie portée par l'opération bancaire ; un classement comptable qui porte une catégorie l'écrit
 * sur l'opération (côté serveur), et un changement de catégorie dans le rapprochement remplace ce classement.
 * Ce module ne fait que lire : il dit ce que les deux écrans affichent pour une même opération, et signale un écart.
 */
import { CATEGORIES } from "@/lib/comptabilite/categoriesRapprochement";
import { CLASSEMENT_MANUEL, COMPTE_PAR_CATEGORIE, compteDeCategorie, libelleCompte } from "./planComptable";

export interface ClassementCategorie {
  id: string; transaction_id: string; lignes: { compte: string; montant: number | string }[];
  categorie?: string | null; categorie_synchronisee?: boolean | null; annule_le?: string | null;
}
const VALEURS = new Set(CATEGORIES.map(c => c.value));
const net = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/ /g, "_");

/** Catégorie transmise au serveur avec un classement : seulement une valeur de la liste commune qui mène bien à ce compte. */
export function categorieTransmise(categorie: string | null | undefined, compte: string): string | null {
  if (categorie && VALEURS.has(categorie) && compteDeCategorie(categorie)?.compte === compte) return categorie;
  return categorieDeCompte(compte);
}
/** Catégorie d'un compte quand une seule de la liste commune y mène (6257 → repas) ; aucune si plusieurs sont possibles (626, 611…). */
export function categorieDeCompte(compte: string): string | null {
  const possibles = [...VALEURS].filter(v => (COMPTE_PAR_CATEGORIE[v] ?? CLASSEMENT_MANUEL[v])?.compte === compte);
  return possibles.length === 1 ? possibles[0] : null;
}

export interface EtatCategorie {
  /** Catégorie de l'opération (la même dans les deux écrans), ou null. */
  categorie: string | null;
  /** Classement comptable actif : compte(s) retenus par « Compte de résultat et bilan ». */
  comptes: string[]; libelleComptes: string | null;
  /** Écart à revoir : les deux écrans ne disent pas la même chose, rien n'est tranché d'office. */
  ecart: string | null;
}
/** Ce que les deux écrans doivent afficher pour une opération, d'après sa catégorie et son classement actif éventuel. */
export function etatCategorie(categorieOperation: string | null | undefined, classement: ClassementCategorie | null | undefined): EtatCategorie {
  const categorie = categorieOperation?.trim() || null;
  if (!classement || classement.annule_le) return { categorie, comptes: [], libelleComptes: null, ecart: null };
  const comptes = classement.lignes.map(l => l.compte);
  const libelleComptes = comptes.map(c => `${c} — ${libelleCompte(c)}`).join(" + ");
  let ecart: string | null = null;
  if (classement.categorie_synchronisee && classement.categorie) {
    if (net(categorie) !== classement.categorie) ecart = `classée « ${classement.categorie} » (${libelleComptes}) dans Compte de résultat et bilan, mais la catégorie de l'opération est « ${categorie ?? "aucune"} »`;
  } else {
    const attendu = compteDeCategorie(net(categorie))?.compte;
    if (attendu && !comptes.includes(attendu)) ecart = `catégorie « ${categorie} » (compte ${attendu}), mais classée au compte ${libelleComptes} dans Compte de résultat et bilan : c'est ce classement qui est compté`;
  }
  return { categorie, comptes, libelleComptes, ecart };
}
