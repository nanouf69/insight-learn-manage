/**
 * Rattachement direct depuis le détail d'un chiffre : prépare, pour une charge comptée par analogie, la proposition que
 * l'administrateur valide lui-même. Calcul pur : rien n'est enregistré ici, aucun HT ni aucune TVA n'est déduit,
 * et l'absence de justificatif reste affichée telle quelle.
 */
import type { Ecriture, FactureFournisseurEtat, SourcesEtats } from "./journal";
import { centimes, sansAccents } from "./sourcesCommunes";
import { categorieDIntitule } from "./intitulesConnus";
import { CATEGORIES } from "@/lib/comptabilite/categoriesRapprochement";
import { categorieTransmise } from "./categorieCommune";
import { ATTENTE_ENCAISSEMENTS, ATTENTE_SORTIES, COMPTE_PAR_CATEGORIE, compteDeCategorie, comptesProposes, libelleCompte } from "./planComptable";

export interface FactureCompatible { id: string; fournisseur: string; numero: string; date: string | null; montant: number }
export interface PropositionRattachement {
  transactionId: string; ecritureId: string; montant: number; libelle: string;
  /** « analogie » : charge déjà comptée d'après vos décisions passées ; « attente » : opération non classée (compte d'attente). */
  origine: "analogie" | "attente";
  /** Vrai pour une sortie d'argent, faux pour un encaissement : un même libellé ne se propage jamais d'un sens à l'autre. */
  sortie: boolean;
  /** Compte proposé ; vide quand rien n'est proposé ou que plusieurs comptes sont possibles : l'administrateur choisit. */
  compte: string; categorie: string | null; decisions: number; datePaiement: string;
  /** Comptes cités par la proposition d'une opération en attente (aucun, un ou plusieurs). */
  options: string[];
  /** Texte de la proposition d'origine, affiché tel quel. */
  indication: string | null;
  /** Vrai tant qu'un choix explicite est nécessaire avant de valider. */
  aChoisir: boolean;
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
  if (e.source !== "banque" || e.lien?.type !== "transaction" || !e.ttc) return null;
  const idTransaction = e.lien.id;
  const justificatif = /^justificatif rattach/i.test(e.statut) || sources.transactions.some(t => t.id === idTransaction && !!t.justificatif_id);
  if (e.analogie) {
    const factures = facturesCompatibles(e, sources, ecritures);
    const sansAmbiguite = !e.analogie.reserve && factures.length === 0;
    return {
      transactionId: idTransaction, ecritureId: e.id, montant: e.ttc, libelle: e.libelle, origine: "analogie", sortie: true,
      compte: e.analogie.compte, categorie: e.analogie.categorie, decisions: e.analogie.decisions, datePaiement: e.dateOperation,
      options: [e.analogie.compte], indication: null, aChoisir: !sansAmbiguite,
      reserve: e.analogie.reserve, factures, justificatif, sansAmbiguite,
    };
  }
  // Opération restée en compte d'attente : classable ici, mais jamais d'office ni en lot sans choix explicite.
  const sortie = e.lignes.some(l => l.compte === ATTENTE_SORTIES);
  if (e.confiance !== "a_verifier" || (!sortie && !e.lignes.some(l => l.compte === ATTENTE_ENCAISSEMENTS))) return null;
  const cat = /^« (.+?) »/.exec(e.proposition ?? "")?.[1] ?? null;
  const factures = sortie ? facturesCompatibles(e, sources, ecritures) : [];
  // Nom connu dans l'intitulé (Bouygues → téléphonie, AXA → assurance…) : passe avant une proposition générique, jamais avant vos décisions passées.
  // Sortie : la charge. Encaissement venant du même tiers : remboursement qui diminue cette charge, à valider une à une.
  const connu = !cat ? categorieDIntitule(e.libelle) : null;
  const regle = connu ? COMPTE_PAR_CATEGORIE[connu.categorie] : undefined;
  if (connu && regle) {
    const nomCategorie = (CATEGORIES.find(c => c.value === connu.categorie)?.label ?? connu.categorie).replace(/^\S+\s/, "");
    const simple = sortie && !regle.reserve && factures.length === 0;
    const reserveEncaissement = sortie ? null : `remboursement reçu de « ${connu.nom} » : diminue la charge ${regle.compte} ; si c'est une indemnité de sinistre ou un autre produit, choisissez un autre compte`;
    return {
      transactionId: idTransaction, ecritureId: e.id, montant: e.ttc, libelle: e.libelle, origine: "attente", sortie,
      compte: regle.compte, categorie: connu.categorie, decisions: 0, datePaiement: e.dateOperation,
      options: [regle.compte], indication: `« ${connu.nom} » reconnu dans l'intitulé : ${nomCategorie}${reserveEncaissement ? ` — ${reserveEncaissement}` : ""}`, aChoisir: factures.length > 0,
      reserve: regle.reserve ?? reserveEncaissement, factures, justificatif, sansAmbiguite: simple,
    };
  }
  const options = comptesProposes(e.proposition).filter(c => !/^(512|471)/.test(c));
  return {
    transactionId: idTransaction, ecritureId: e.id, montant: e.ttc, libelle: e.libelle, origine: "attente", sortie,
    compte: options.length === 1 ? options[0] : "", categorie: cat && COMPTE_PAR_CATEGORIE[cat] && options.length === 1 ? cat : null, decisions: 0, datePaiement: e.dateOperation,
    options, indication: e.proposition, aChoisir: options.length !== 1 || factures.length > 0,
    reserve: null, factures, justificatif, sansAmbiguite: false,
  };
}

export const choixParDefaut = (p: PropositionRattachement): ChoixRattachement => ({ compte: p.compte, categorie: p.categorie, date: p.datePaiement, factureId: null });
/** Choisir une catégorie préremplit son compte ; choisir un compte à la main retire la catégorie si elle ne lui correspond plus. */
export const avecCategorie = (c: ChoixRattachement, categorie: string): ChoixRattachement => ({ ...c, categorie, compte: compteDeCategorie(categorie)?.compte ?? c.compte, factureId: null });
export const avecCompte = (c: ChoixRattachement, compte: string): ChoixRattachement => ({ ...c, compte, categorie: c.categorie && compteDeCategorie(c.categorie)?.compte === compte ? c.categorie : null, factureId: null });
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
    : `Rattachement direct${c.categorie ? ` — catégorie « ${c.categorie} »` : ""}${p.origine === "analogie" && c.compte === p.compte ? ` — proposition confirmée (${p.decisions} décisions identiques)` : p.origine === "attente" && p.options.includes(c.compte) ? (p.indication?.includes("reconnu dans l'intitulé") ? " — compte proposé d'après l'intitulé, confirmé" : " — compte proposé confirmé") : " — compte choisi à la main"}${p.justificatif ? "" : " — sans justificatif rattaché"}`;
  return {
    operationId, transactionId: p.transactionId, lignes: [{ compte: c.compte, montant: (p.montant / 100).toFixed(2) }],
    dateRattachement: c.date === p.datePaiement ? null : c.date, note, regleCle: null,
    // Catégorie posée aussi sur l'opération bancaire (rapprochement) ; jamais pour le règlement d'une facture fournisseur.
    categorie: facture ? null : categorieTransmise(c.categorie, c.compte),
  };
}
export const resumeChoix = (c: ChoixRattachement) => `${c.compte} — ${libelleCompte(c.compte)}`;


// Mots de la banque qui ne désignent ni le tiers ni l'objet : jamais utilisés pour rapprocher deux libellés.
const MOTS_BANQUE = new Set(["prelevement", "prlv", "sepa", "virement", "vir", "inst", "instantane", "emis", "recu", "motif", "ben", "ref", "refdo", "refben", "ech", "echeance",
  "emetteur", "mdt", "mandat", "carte", "paiement", "achat", "facture", "fact", "cb", "du", "de", "des", "le", "la", "les", "pour", "par", "europeen", "permanent", "web", "the", "and"]);
/** Mots significatifs d'un libellé bancaire : mots entiers en lettres (3 et plus), sans références chiffrées ni vocabulaire de la banque. */
export function motsLibelle(libelle: string | null | undefined): string[] {
  return [...new Set(sansAccents(libelle).split(/[^a-z0-9]+/).filter(m => m.length >= 3 && /^[a-z]+$/.test(m) && !MOTS_BANQUE.has(m)))].sort();
}
/**
 * Autres opérations de la fenêtre au libellé semblable : exactement les mêmes mots significatifs, même sens (sortie ou encaissement).
 * Une opération qui a une facture fournisseur compatible est écartée : elle demande son propre choix. Rien n'est classé ici.
 */
export function lignesSemblables(source: PropositionRattachement, toutes: Iterable<PropositionRattachement>): PropositionRattachement[] {
  const cle = motsLibelle(source.libelle).join(" ");
  if (!cle) return [];
  return [...toutes].filter(p => p.ecritureId !== source.ecritureId && p.sortie === source.sortie && p.factures.length === 0 && motsLibelle(p.libelle).join(" ") === cle);
}
/** Même compte et même catégorie que la ligne validée ; chaque opération garde sa propre date de paiement. */
export const choixRepris = (c: ChoixRattachement, p: PropositionRattachement): ChoixRattachement => ({ compte: c.compte, categorie: c.categorie, date: p.datePaiement, factureId: null });
