/**
 * Vue d'ensemble : liste des factures (et règlements) qui composent un montant affiché.
 * Calcul pur, en centimes entiers, lecture seule : même périmètre que la cellule cliquée, rien n'est écrit.
 */
import type { TraceCorbeilleFacture } from "./corbeilleFactures";
import type { AvanceCpf, FactureCpfAttente, SyntheseCpfAttente, VersementCpfPrevu } from "./cpfEnAttentePaiement";
import {
  classificateurHorsCpf, nomsApprenantsFacture, type CategorieHorsCpf, type ContexteFinanceurs,
} from "./financeursHorsCpf";
import { datesBanqueHorsCpf, type DateBanqueHorsCpf, type SourcesHorsCpf } from "./datesBanqueHorsCpf";
import {
  centimes, estFactureCpf, facturesRetenues, PREMIERE_ANNEE_TABLEAU,
  type FactureTableau, type MouvementEncaisse, type SyntheseEncaisse, type TransactionTableau,
} from "./tableauBordComptable";

export interface LigneComposition {
  cle: string;
  /** Facture du CRM à ouvrir ; null quand la ligne n'est rattachée à aucune facture (avance, virement, remboursement). */
  factureId: string | null;
  numero: string;
  date: string | null;
  client: string;
  apprenant: string;
  montant: number;
  statut: string;
  /** Ligne de règlement correspondante (relevé de la Caisse des Dépôts, paiement ou virement). */
  reglement: string | null;
  /** Dates réelles de crédits bancaires, sans déduire un paiement intégral. null = lecture non disponible. */
  datesBanque?: string[] | null;
  /** Crédits bancaires dont le libellé porte seulement le n° de dossier CPF (acompte ou virement sans n° de facture),
   * retenus uniquement quand ce dossier correspond à une seule facture CPF. */
  datesBanqueDossier?: { date: string; nature: "acompte" | "dossier" }[];
  /** Crédits bancaires des factures hors CPF, avec la preuve qui les relie à la facture (n°, paiement enregistré ou nom). */
  datesBanqueAutres?: DateBanqueHorsCpf[];
  datesEncaisse?: { date: string; source: "Relevé CDC — versé" | "Paiement enregistré" }[];
}
export interface Composition {
  titre: string;
  lignes: LigneComposition[];
  total: number;
  /** Nombre de factures distinctes du CRM. */
  nbFactures: number;
  /** Lignes sans facture du CRM (avances, virements, remboursements). */
  nbSansFacture: number;
}
export type ColonneMontant = "cpf" | CategorieHorsCpf | "horsCpf" | "total";

const STATUTS_CRM: Record<string, string> = {
  en_attente: "en attente", payee: "payée", partiellement_payee: "partiellement payée", en_retard: "en retard", annulee: "annulée", brouillon: "brouillon",
};
export const libelleStatutCrm = (s: string | null | undefined) => (s ? `CRM : ${STATUTS_CRM[s] ?? s}` : "—");
const jour = (d: string | null | undefined) => (d && d.length >= 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "date inconnue");
const anneeDate = (d: string | null | undefined) => {
  const a = Number((d ?? "").slice(0, 4));
  return Number.isInteger(a) && a > 1900 ? a : null;
};
const cleNumero = (s: string | null | undefined) => (s ?? "").normalize("NFKC").trim().toUpperCase().replace(/\s+/g, "");

export function composer(titre: string, lignes: LigneComposition[]): Composition {
  const ids = new Set(lignes.map(l => l.factureId).filter(Boolean));
  return {
    titre, lignes, total: lignes.reduce((t, l) => t + l.montant, 0),
    nbFactures: ids.size, nbSansFacture: lignes.filter(l => !l.factureId).length,
  };
}
/** Numéros des factures de la liste, sans doublon, un par ligne : texte copié par le bouton du panneau. */
export const numerosComposition = (c: Composition): string =>
  [...new Set(c.lignes.filter(l => l.factureId).map(l => l.numero).filter(n => n && n !== "—"))].join("\n");

/** Affichage seul : lien justificatif→facture, ou libellé CPF à numéro de facture exact et unique.
 * À défaut de numéro de facture, un libellé « CPF <dossier> » (acompte ou virement au dossier seul) est rattaché
 * uniquement si ce dossier correspond à une seule facture CPF (dossier de la facture ou relevé Caisse des Dépôts),
 * avec une mention distincte. Un nom, un montant similaire ou une date CDC ne prouvent jamais la réception. */
export function avecDatesReceptionBanque(
  c: Composition, factures: (FactureTableau & { numero_dossier_cpf?: string | null })[], transactions: TransactionTableau[] | null,
  justificatifs: { id: string; facture_id: string | null }[] | null,
  lignesCdc: { dossier: string; numero: string; type: string }[] = [],
  horsCpf?: SourcesHorsCpf,
): Composition {
  if (!transactions || !justificatifs) return { ...c, lignes: c.lignes.map(l => ({ ...l, datesBanque: null })) };
  const parNumero = new Map<string, string[]>();
  const parDossier = new Map<string, Set<string>>();
  const ids = new Set(factures.map(f => f.id));
  const lier = (dossier: string | null | undefined, id: string) => {
    for (const d of (dossier ?? "").split(/[\s/,;|+]+/).map(cleNumero)) if (/^\d{6,}$/.test(d)) parDossier.set(d, (parDossier.get(d) ?? new Set()).add(id));
  };
  for (const f of factures.filter(estFactureCpf)) {
    const k = cleNumero(f.numero);
    if (k) parNumero.set(k, [...(parNumero.get(k) ?? []), f.id]);
    if (f.statut !== "brouillon" && f.statut !== "annulee") lier(f.numero_dossier_cpf, f.id);
  }
  for (const l of lignesCdc) {
    if (l.type.trim().toUpperCase() === "AVANCE") continue;
    const cibles = parNumero.get(cleNumero(l.numero)) ?? [];
    if (cibles.length === 1) lier(l.dossier, cibles[0]);
  }
  const recus = new Map(justificatifs.map(j => [j.id, j.facture_id]));
  const dates = new Map<string, Set<string>>();
  const datesDossier = new Map<string, Map<string, "acompte" | "dossier">>();
  for (const t of transactions) {
    if (!(Number(t.montant) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(t.date_operation ?? "")) continue;
    const libelle = (t.libelle ?? "").trim();
    const explicite = t.justificatif_id ? recus.get(t.justificatif_id) : null;
    const dossierSeul = /(?:^|\s)CPF\s+(\d{6,})(?:\s+(acompte)\S*)?\s*$/i.exec(libelle);
    if (dossierSeul && !(explicite && ids.has(explicite))) {
      const cibles = parDossier.get(cleNumero(dossierSeul[1]));
      if (cibles?.size === 1) {
        const id = [...cibles][0], liste = datesDossier.get(id) ?? new Map<string, "acompte" | "dossier">();
        liste.set(t.date_operation!, dossierSeul[2] ? "acompte" : liste.get(t.date_operation!) ?? "dossier"); datesDossier.set(id, liste);
      }
      continue;
    }
    const m = /(?:^|\s)CPF\s+\d{6,}\s+(\S+)\s*$/i.exec(libelle);
    const candidats = m ? parNumero.get(cleNumero(m[1])) ?? [] : [];
    const cible = explicite && ids.has(explicite) ? explicite : candidats.length === 1 ? candidats[0] : null;
    // Deux sources contradictoires ne sont pas une preuve d'affectation.
    if (!cible || (explicite && m && (candidats.length !== 1 || candidats[0] !== explicite))) continue;
    const liste = dates.get(cible) ?? new Set<string>();
    liste.add(t.date_operation!); dates.set(cible, liste);
  }
  const autres = horsCpf ? datesBanqueHorsCpf(factures, transactions, justificatifs, horsCpf) : new Map<string, DateBanqueHorsCpf[]>();
  return { ...c, lignes: c.lignes.map(l => ({
    ...l,
    datesBanqueAutres: l.factureId ? (autres.get(l.factureId) ?? []).filter(d => !dates.get(l.factureId!)?.has(d.date)) : [],
    datesBanque: l.factureId ? [...(dates.get(l.factureId) ?? [])].sort() : l.datesBanque ?? [],
    datesBanqueDossier: l.factureId ? [...(datesDossier.get(l.factureId) ?? [])].map(([date, nature]) => ({ date, nature })).sort((a, b) => a.date.localeCompare(b.date)) : [],
  })) };
}

export interface SourcesComposition {
  factures: FactureTableau[]; traces: TraceCorbeilleFacture[]; contexte?: ContexteFinanceurs; anneeCourante: number;
}

/** Reprend exactement les liens et mouvements du CA encaissé, toutes années de règlement confondues.
 * Les dates CDC/paiement restent distinctes d'une réception bancaire. Aucune somme ni statut n'est changé. */
export function avecDatesCaEncaisse(c: Composition, p: SourcesComposition, s: SyntheseEncaisse): Composition {
  const parId = new Map<string, NonNullable<LigneComposition["datesEncaisse"]>>();
  for (const annee of new Set(s.mouvements.map(m => m.annee))) {
    for (const l of compositionEncaisse(p, s, annee, "total", "Dates du CA encaissé").lignes) {
      if (!l.factureId) continue;
      const dates = parId.get(l.factureId) ?? [];
      for (const d of l.datesEncaisse ?? []) if (!dates.some(x => x.date === d.date && x.source === d.source)) dates.push(d);
      parId.set(l.factureId, dates);
    }
  }
  return { ...c, lignes: c.lignes.map(l => ({ ...l, datesEncaisse: l.factureId ? (parId.get(l.factureId) ?? []).sort((a, b) => a.date.localeCompare(b.date) || a.source.localeCompare(b.source)) : l.datesEncaisse ?? [] })) };
}
const triLignes = (a: LigneComposition, b: LigneComposition) =>
  (a.date ?? "").localeCompare(b.date ?? "") || a.numero.localeCompare(b.numero) || a.cle.localeCompare(b.cle);
const dansColonne = (colonne: ColonneMontant, c: "cpf" | CategorieHorsCpf) =>
  colonne === "total" || colonne === c || (colonne === "horsCpf" && c !== "cpf");

/** Factures qui composent une cellule du CA facturé (année null = ligne Total du tableau). */
export function compositionFacture(
  p: SourcesComposition, annee: number | null, colonne: ColonneMontant, base: "ht" | "ttc", titre: string,
): Composition {
  const contexte = p.contexte ?? {};
  const classer = classificateurHorsCpf(contexte);
  const lignes: LigneComposition[] = [];
  for (const f of facturesRetenues(p.factures, p.traces)) {
    const a = anneeDate(f.date_emission);
    if (a === null || a < PREMIERE_ANNEE_TABLEAU || a > p.anneeCourante || (annee !== null && a !== annee)) continue;
    if (!dansColonne(colonne, estFactureCpf(f) ? "cpf" : classer(f))) continue;
    lignes.push({
      cle: f.id, factureId: f.id, numero: f.numero?.trim() || "—", date: f.date_emission, client: f.client_nom?.trim() || "—",
      apprenant: nomsApprenantsFacture(f, contexte).join(" · ") || "—",
      montant: centimes(base === "ht" ? f.montant_ht : f.montant_ttc), statut: libelleStatutCrm(f.statut), reglement: null,
    });
  }
  return composer(titre, lignes.sort(triLignes));
}

/** Règlements, virements et paiements qui composent une cellule du CA encaissé, avec la facture du CRM quand elle est identifiée. */
export function compositionEncaisse(
  p: SourcesComposition, synthese: SyntheseEncaisse, annee: number, colonne: ColonneMontant, titre: string,
): Composition {
  const contexte = p.contexte ?? {};
  const parId = new Map(p.factures.map(f => [f.id, f]));
  // Une facture CPF active n'est liée à un règlement que si son numéro exact est unique.
  const parNumero = new Map<string, FactureTableau[]>();
  for (const f of facturesRetenues(p.factures, p.traces).filter(estFactureCpf)) {
    const k = cleNumero(f.numero);
    if (k) parNumero.set(k, [...(parNumero.get(k) ?? []), f]);
  }
  const unique = (numeros: string[]) => {
    const trouvees = [...new Set(numeros.flatMap(n => parNumero.get(cleNumero(n)) ?? []))];
    return trouvees.length === 1 ? trouvees[0] : undefined;
  };
  const ligne = (m: MouvementEncaisse, i: number): LigneComposition => {
    const f = m.origine === "paiement" ? (m.factureId ? parId.get(m.factureId) : undefined)
      : m.origine === "cdc" ? (m.type === "AVANCE" ? undefined : unique([m.numero ?? ""]))
      : unique((m.libelle ?? "").match(/[A-Z]*\d{6,}/gi) ?? []);
    const [statut, reglement] =
      m.origine === "paiement" ? [libelleStatutCrm(f?.statut), `Paiement enregistré le ${jour(m.date)}`]
      : m.origine === "cdc" ? ["Versé (relevé Caisse des Dépôts)", `Relevé Caisse des Dépôts — ${m.type === "AVANCE" ? "avance" : "facture"} réglée le ${jour(m.date)}, dossier ${m.dossier || "—"}`]
      : m.origine === "banque" ? ["Virement reçu (banque)", `Virement bancaire du ${jour(m.date)} — ${m.libelle || "sans libellé"}`]
      : m.origine === "remboursement_recu" ? ["Remboursement reçu du fonds CPF", `Banque, ${jour(m.date)} — ${m.libelle || "sans libellé"}`]
      : ["Payé au fonds CPF (déduit)", `Banque, ${jour(m.date)} — ${m.libelle || "sans libellé"}`];
    return {
      cle: `${m.origine}-${i}`, factureId: f?.id ?? null,
      numero: f?.numero?.trim() || m.numero || "—", date: f?.date_emission ?? null,
      client: f?.client_nom?.trim() || (m.colonne === "cpf" ? "Caisse des Dépôts" : "—"),
      apprenant: f ? nomsApprenantsFacture(f, contexte).join(" · ") || "—" : "—",
      montant: m.montant, statut, reglement,
      datesBanque: ["banque", "remboursement_recu"].includes(m.origine) ? [m.date] : [],
      datesEncaisse: m.origine === "cdc" ? [{ date: m.date, source: "Relevé CDC — versé" }]
        : m.origine === "paiement" ? [{ date: m.date, source: "Paiement enregistré" }] : [],
    };
  };
  const lignes = synthese.mouvements
    .map((m, i) => ({ m, i })).filter(({ m }) => m.annee === annee && dansColonne(colonne, m.colonne))
    .sort((a, b) => a.m.date.localeCompare(b.m.date) || a.i - b.i).map(({ m, i }) => ligne(m, i));
  return composer(titre, lignes);
}

const ligneAttente = (f: FactureCpfAttente, reglement: string | null): LigneComposition => ({
  cle: `facture:${f.id}`, factureId: f.id, numero: f.numero, date: f.dateEmission, client: f.client ?? "—", apprenant: f.apprenant,
  montant: f.montant, statut: f.statut, reglement,
});
const ligneAvance = (a: AvanceCpf, reglement: string | null): LigneComposition => ({
  cle: `avance:${a.dossier}|${a.numero}|${a.dateEmission}`, factureId: null, numero: a.numero, date: a.dateEmission, client: "Caisse des Dépôts",
  apprenant: a.eleve, montant: a.montant, statut: `Avance — ${a.statut}`, reglement: reglement ?? `Avance du dossier ${a.dossier}`,
});

/** Factures et avances d'une catégorie « CPF en attente de paiement ». */
export function compositionAttente(titre: string, factures: FactureCpfAttente[], avances: AvanceCpf[] = []): Composition {
  const prevu = (d: string | null) => (d ? `Paiement annoncé par la Caisse des Dépôts le ${jour(d)}` : null);
  return composer(titre, [
    ...factures.map(f => ligneAttente(f, prevu(f.datePrevue))),
    ...avances.map(a => ligneAvance(a, a.datePrevue ? `${prevu(a.datePrevue)} — dossier ${a.dossier}` : null)),
  ]);
}

/** Factures et avances d'un montant du bloc « Prochains versements CPF ». */
export function compositionVersements(titre: string, versements: VersementCpfPrevu[], s: SyntheseCpfAttente): Composition {
  const factures = new Map([...s.enAttenteReleve, ...s.pasEncoreReleve].map(f => [`facture:${f.id}`, f]));
  const avances = new Map(s.avancesEnAttente.map(a => [`avance:${a.dossier}|${a.numero}|${a.dateEmission}`, a]));
  return composer(titre, versements.map((v, i) => {
    const reglement = `Versement ${v.source === "annoncee_cdc" ? "annoncé par la Caisse des Dépôts" : "estimé (émission + 30 jours)"} le ${jour(v.date)}`;
    const f = factures.get(v.cle);
    const a = avances.get(v.cle);
    const base = f ? ligneAttente(f, reglement) : a ? ligneAvance(a, `${reglement} — dossier ${a.dossier}`) : {
      cle: v.cle, factureId: null, numero: v.numero, date: null, client: "—", apprenant: v.apprenant, montant: v.montant,
      statut: v.nature === "avance" ? "Avance" : "Facture", reglement,
    };
    return { ...base, cle: `${v.cle}-${i}`, montant: v.montant };
  }));
}
