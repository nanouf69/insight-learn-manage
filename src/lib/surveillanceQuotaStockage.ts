/**
 * Surveillance du stockage du navigateur : mesure (noms et tailles seulement),
 * alerte avant saturation, lance le compactage sûr et entretient la réserve de
 * connexion. N'écrit que la sonde et la réserve ; ne retire jamais une donnée.
 */
import { resumerStockage, type ResumeStockage } from "@/lib/diagnosticStockageLocal";
import {
  assurerReserveConnexion, libererReserveConnexion, placeDisponible, sessionEnregistree,
  CLE_RESERVE_CONNEXION, type StockageReserve,
} from "@/lib/reserveConnexion";

export type NiveauQuota = "normal" | "attention" | "critique";
/** En dessous, aucun navigateur n'est proche de sa limite : pas de sonde. */
export const SEUIL_SONDE = 1_500_000;
export const MARGE_ATTENTION = 524_288;
export const MARGE_CRITIQUE = 65_536;

export interface EtatQuota {
  niveau: NiveauQuota;
  caracteres: number;
  cles: number;
  /** Familles de clés les plus volumineuses (identifiants retirés), sans contenu. */
  principales: ResumeStockage["principales"];
  reserve: boolean;
}

export function evaluerQuota(stockage: StockageReserve): EtatQuota {
  const resume = resumerStockage(stockage);
  const reserve = (stockage.getItem(CLE_RESERVE_CONNEXION)?.length ?? 0) > 0;
  let niveau: NiveauQuota = "normal";
  if (resume.caracteres >= SEUIL_SONDE) {
    if (!placeDisponible(MARGE_CRITIQUE, stockage)) niveau = "critique";
    else if (!placeDisponible(MARGE_ATTENTION, stockage)) niveau = "attention";
  }
  return { niveau, caracteres: resume.caracteres, cles: resume.cles, principales: resume.principales, reserve };
}

type Ecouteur = (etat: EtatQuota) => void;
const ecouteurs = new Set<Ecouteur>();
let dernierEtat: EtatQuota | null = null;
export function onEtatQuota(ecouteur: Ecouteur): () => void {
  ecouteurs.add(ecouteur);
  if (dernierEtat) ecouteur(dernierEtat);
  return () => ecouteurs.delete(ecouteur);
}
export const etatQuotaCourant = (): EtatQuota | null => dernierEtat;

export interface ActionsSurveillance {
  /** Compactage sûr des copies de réponses prouvées par le serveur. */
  compacter: () => Promise<{ supprimes: number } | null>;
  /** La file de réponses n'a pas pu être écrite durablement. */
  fileSaturee: () => boolean;
  /** Réécrit durablement la file gardée en mémoire. */
  repersister: () => void;
  /** Signalement au centre (tailles par famille, jamais de contenu). */
  signaler: (etat: EtatQuota) => void;
}

/**
 * Un passage de surveillance. Ordre : mesure → compactage sûr si la place
 * manque → réponses en attente d'abord (la réserve leur est cédée si rien
 * d'autre n'a pu être libéré) → réserve recréée dès que possible.
 */
export async function passageSurveillance(stockage: StockageReserve, actions: ActionsSurveillance): Promise<EtatQuota> {
  let etat = evaluerQuota(stockage);
  if (etat.niveau !== "normal" || actions.fileSaturee()) {
    const r = await actions.compacter();
    if (r && r.supprimes > 0) actions.repersister();
    if (actions.fileSaturee()) {
      // Priorité aux réponses non encore enregistrées sur le serveur.
      if (libererReserveConnexion(stockage)) actions.repersister();
    }
    etat = evaluerQuota(stockage);
  }
  if (etat.niveau === "normal" && !actions.fileSaturee() && sessionEnregistree(stockage)) {
    assurerReserveConnexion(stockage);
    etat = { ...etat, reserve: (stockage.getItem(CLE_RESERVE_CONNEXION)?.length ?? 0) > 0 };
  }
  if (etat.niveau === "critique") actions.signaler(etat);
  dernierEtat = etat;
  ecouteurs.forEach((e) => { try { e(etat); } catch { /* affichage seulement */ } });
  return etat;
}
