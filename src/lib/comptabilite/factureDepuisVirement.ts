/**
 * « Facture à faire » : passage d'un virement reçu sans facture vers le formulaire de facturation existant.
 * Ne reprend que les données prouvées du virement (montant encaissé, date de paiement, référence, identité si connue).
 * Jamais de TVA, de prestation, d'identité ni de date d'émission déduites ; l'émission ne peut pas être antidatée.
 */
import { estFactureAFaire, type VirementAnalyse } from "./virementsSansFacture";

export const CLE_FACTURE_DEPUIS_VIREMENT = "facture_depuis_virement_v1";

export interface VirementAFacturer {
  transactionId: string; transactionIds: string[];
  /** Date de paiement = date de l'opération bancaire (AAAA-MM-JJ). */
  datePaiement: string;
  /** Montant encaissé, en centimes. */
  montant: number;
  banque: string; emetteur: string; libelle: string; reference: string;
  /** Apprenant du CRM nommé exactement et seul par le libellé ; null = à choisir à la main. */
  apprenantId: string | null; apprenantNom: string | null;
}

/** null si la ligne n'est pas une « facture à faire » confirmée (cas ambigus, non commerciaux ou déjà rapprochés). */
export function preparerFactureDepuisVirement(v: VirementAnalyse): VirementAFacturer | null {
  if (!estFactureAFaire(v) || v.lienManuelId || v.montant <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(v.date)) return null;
  return {
    transactionId: v.id, transactionIds: v.ids, datePaiement: v.date, montant: v.montant, banque: v.banque, emetteur: v.emetteur,
    libelle: v.libelle, reference: v.references.join(" · "), apprenantId: v.apprenant?.id ?? null, apprenantNom: v.apprenant?.nom ?? null,
  };
}

export interface FactureProche { id: string; numero: string | null; client_nom: string | null; montant_ttc: number | string | null; date_emission: string | null; statut: string | null; apprenant_id?: string | null }
export interface DoublonPossible { facture: FactureProche; raison: string }

const centimes = (m: number | string | null | undefined) => Math.round(Number(m ?? 0) * 100);
const ecartJours = (a: string, b: string) => Math.abs(Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000));

/** Dernier contrôle avant création : factures non annulées de même montant à une date proche, ou du même apprenant. */
export function doublonsPossibles(v: VirementAFacturer, factures: FactureProche[]): DoublonPossible[] {
  const vus = new Map<string, DoublonPossible>();
  for (const f of factures) {
    if (f.statut === "annulee") continue;
    const memeApprenant = !!v.apprenantId && f.apprenant_id === v.apprenantId;
    const memeMontant = centimes(f.montant_ttc) === v.montant && !!f.date_emission && ecartJours(f.date_emission.slice(0, 10), v.datePaiement) <= 120;
    if (!memeApprenant && !memeMontant) continue;
    const raison = memeApprenant && memeMontant ? "même apprenant et même montant" : memeApprenant ? "facture du même apprenant" : "même montant à une date proche";
    vus.set(f.id, { facture: f, raison: f.statut === "brouillon" ? `${raison} (brouillon)` : raison });
  }
  return [...vus.values()].sort((a, b) => (b.facture.date_emission ?? "").localeCompare(a.facture.date_emission ?? ""));
}

/** Jour civil de Paris, AAAA-MM-JJ. */
export const aujourdhuiParis = (maintenant = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(maintenant);

/** Une facture créée après coup pour un virement déjà reçu porte la date du jour de sa création, jamais une date antérieure. */
export const emissionAntidatee = (dateEmission: string | null | undefined, aujourdhui = aujourdhuiParis()) =>
  !/^\d{4}-\d{2}-\d{2}$/.test(dateEmission ?? "") || (dateEmission as string) < aujourdhui;

/** Écart entre la facture saisie et le montant encaissé (centimes) : 0 = entièrement rapproché. */
export const ecartAvecEncaisse = (v: VirementAFacturer, totalTtcEuros: number) => Math.round(totalTtcEuros * 100) - v.montant;

const valide = (x: any): x is VirementAFacturer =>
  !!x && typeof x.transactionId === "string" && Array.isArray(x.transactionIds) && /^\d{4}-\d{2}-\d{2}$/.test(x.datePaiement ?? "")
  && Number.isInteger(x.montant) && x.montant > 0 && typeof x.libelle === "string";

export function deposerVirementAFacturer(v: VirementAFacturer, stockage: Pick<Storage, "setItem"> = sessionStorage): void {
  stockage.setItem(CLE_FACTURE_DEPUIS_VIREMENT, JSON.stringify(v));
}
/** Lu une seule fois par le formulaire, puis retiré : un virement ne préremplit jamais deux factures. */
export function reprendreVirementAFacturer(stockage: Pick<Storage, "getItem" | "removeItem"> = sessionStorage): VirementAFacturer | null {
  try {
    const brut = stockage.getItem(CLE_FACTURE_DEPUIS_VIREMENT);
    stockage.removeItem(CLE_FACTURE_DEPUIS_VIREMENT);
    const x = brut ? JSON.parse(brut) : null;
    return valide(x) ? x : null;
  } catch { return null; }
}
