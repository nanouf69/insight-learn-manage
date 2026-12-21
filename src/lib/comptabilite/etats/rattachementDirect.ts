/**
 * Rattachement direct depuis le détail d'un chiffre : prépare, pour une charge comptée par analogie, la proposition que
 * l'administrateur valide lui-même. Calcul pur : rien n'est enregistré ici, aucun HT ni aucune TVA n'est déduit,
 * et l'absence de justificatif reste affichée telle quelle.
 */
import type { Ecriture, FactureFournisseurEtat, SourcesEtats } from "./journal";
import { centimes, sansAccents } from "./sourcesCommunes";
import { COMPTE_PAR_CATEGORIE, libelleCompte } from "./planComptable";

export interface FactureCompatible { id: string; fournisseur: string; numero: string; date: string | null; montant: number }
export interface PropositionRattachement {
  transactionId: string; ecritureId: string; montant: number; libelle: string;
  compte: string; categorie: string; decisions: number; datePaiement: string;
  /** Réserve de la catégorie (nature à confirmer) : la ligne se valide une à une, jamais en lot. */
  reserve: string | null;
  /** Factures fournisseurs non réglées, de même montant et au nom reconnu dans le libellé : un choix est demandé. */
  factures: FactureCompatible[];
  justificatif: boolean;
  /** Vrai si la proposition peut être validée en lot sans autre choix. */
  sansAmbiguite: boolean;
}
export interface ChoixRattachement { compte: string; categorie: string | null; date: string; factureId?: string | null }

const jour = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null);
const ecart = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);
const mots = (s: string | null | undefined) => sansAccents(s).split(/[^a-z0-9]+/).filter(m => m.length >= 4 && !["sarl", "sasu", "eurl", "societe", "services", "service", "france", "formation"].includes(m));

/** Factures fournisseurs encore dues qui peuvent correspondre à cette sortie : même montant, nom du fournisseur dans le libellé, dates proches. */
export function facturesCompatibles(e: Ecriture, sources: SourcesEtats, ecritures: Ecriture[]): FactureCompatible[] {
  const montant = e.ttc ?? 0, texte = new Set(mots(`${e.libelle} ${e.tiers}`));
  const parId = new Map(ecritures.map(x => [x.id, x]));
  return sources.facturesFournisseurs.filter((ff: FactureFournisseurEtat) => {
    if (centimes(ff.montant) !== montant || montant <= 0) return false;
    const ecriture = parId.get(`fournisseur:${ff.id}`);
    // Facture déjà réglée (banque) ou paiement déclaré : la rapprocher ici débiterait la dette une seconde fois.
    if (!ecriture || ecriture.reglement?.etat !== "non_regle") return false;
    if (!mots(ff.fournisseur).some(m => texte.has(m))) return false;
    const j = ecart(e.dateOperation, ecriture.dateRattachement);
    return j >= -15 && j <= 120;
  }).map(ff => ({ id: ff.id, fournisseur: ff.fournisseur, numero: ff.numero_facture ?? "", date: jour(ff.date_facture), montant: centimes(ff.montant) }));
}

export function propositionRattachement(e: Ecriture, sources: SourcesEtats, ecritures: Ecriture[]): PropositionRattachement | null {
  if (!e.analogie || e.source !== "banque" || e.lien?.type !== "transaction" || !e.ttc) return null;
  const factures = facturesCompatibles(e, sources, ecritures);
  return {
    transactionId: e.lien.id, ecritureId: e.id, montant: e.ttc, libelle: e.libelle,
    compte: e.analogie.compte, categorie: e.analogie.categorie, decisions: e.analogie.decisions, datePaiement: e.dateOperation,
    reserve: e.analogie.reserve, factures, justificatif: /^justificatif rattach/i.test(e.statut),
    sansAmbiguite: !e.analogie.reserve && factures.length === 0,
  };
}

export const choixParDefaut = (p: PropositionRattachement): ChoixRattachement => ({ compte: p.compte, categorie: p.categorie, date: p.datePaiement, factureId: null });
/** Choisir une catégorie préremplit son compte ; choisir un compte à la main retire la catégorie si elle ne lui correspond plus. */
export const avecCategorie = (c: ChoixRattachement, categorie: string): ChoixRattachement => ({ ...c, categorie, compte: COMPTE_PAR_CATEGORIE[categorie]?.compte ?? c.compte, factureId: null });
export const avecCompte = (c: ChoixRattachement, compte: string): ChoixRattachement => ({ ...c, compte, categorie: c.categorie && COMPTE_PAR_CATEGORIE[c.categorie]?.compte === compte ? c.categorie : null, factureId: null });
/** Confirmer la facture fournisseur : le paiement solde la dette (401), la charge reste comptée une seule fois, par la facture. */
export const avecFacture = (c: ChoixRattachement, f: FactureCompatible): ChoixRattachement => ({ ...c, compte: "401", categorie: null, factureId: f.id });

export function erreurChoix(p: PropositionRattachement, c: ChoixRattachement, aujourdHui: string): string | null {
  if (!/^[1-7][0-9]{2,7}$/.test(c.compte) || /^(512|471)/.test(c.compte)) return "Choisissez un compte du plan comptable.";
  if (!jour(c.date) || c.date.length !== 10) return "Date de rattachement invalide.";
  if (c.date > aujourdHui && c.date > p.datePaiement) return "La date de rattachement ne peut pas être dans le futur.";
  return null;
}

/** Appel du classement existant (compta_classer) pour ce choix : mêmes contrôles serveur, même journal, même annulation. */
export function demandeClassement(p: PropositionRattachement, c: ChoixRattachement, operationId: string) {
  const facture = c.factureId ? p.factures.find(f => f.id === c.factureId) : null;
  const note = facture ? `Rattachement direct — règle la facture fournisseur ${facture.fournisseur} ${facture.numero}`.trim()
    : `Rattachement direct${c.categorie ? ` — catégorie « ${c.categorie} »` : ""}${c.compte === p.compte ? ` — proposition confirmée (${p.decisions} décisions identiques)` : " — compte choisi à la main"}${p.justificatif ? "" : " — sans justificatif rattaché"}`;
  return {
    operationId, transactionId: p.transactionId, lignes: [{ compte: c.compte, montant: (p.montant / 100).toFixed(2) }],
    dateRattachement: c.date === p.datePaiement ? null : c.date, note, regleCle: null,
  };
}
export const resumeChoix = (c: ChoixRattachement) => `${c.compte} — ${libelleCompte(c.compte)}`;
