/**
 * Tableau de bord Comptabilité > Vue d'ensemble : calculs purs, en centimes entiers.
 * Lecture seule : aucune fonction d'ici n'écrit ni n'envoie quoi que ce soit.
 */
import { evenementCorbeille, suppressionsActives, type TraceCorbeilleFacture } from "./corbeilleFactures";

export const PREMIERE_ANNEE_TABLEAU = 2022;

export interface FactureTableau {
  id: string;
  numero?: string | null;
  date_emission: string | null;
  client_nom: string | null;
  type_financement: string | null;
  statut: string | null;
  montant_ht: number | string | null;
  montant_ttc: number | string | null;
}
export interface PaiementTableau { facture_id: string | null; date_paiement: string | null; montant: number | string | null }
export interface TransactionTableau {
  id?: string;
  date_operation: string | null;
  libelle: string | null;
  montant: number | string | null;
  banque?: string | null;
  reference?: string | null;
}
export type TraceTableau = TraceCorbeilleFacture & { type_financement?: string | null };

export const centimes = (v: number | string | null | undefined): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
export const sansAccents = (s: string | null | undefined): string =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const annee = (d: string | null | undefined): number | null => {
  const a = Number((d ?? "").slice(0, 4));
  return Number.isInteger(a) && a > 1900 ? a : null;
};

/** CPF = client « caisse des dépôts » (casse et accents ignorés) OU financement « cpf ». */
export function estFactureCpf(f: { client_nom?: string | null; type_financement?: string | null }): boolean {
  return sansAccents(f.client_nom).includes("caisse des depots") || sansAccents(f.type_financement) === "cpf";
}

/** Factures comptées : ni brouillon, ni annulée, ni actuellement à la corbeille. Les avoirs (négatifs) restent. */
export function facturesRetenues<T extends FactureTableau>(factures: T[], traces: TraceCorbeilleFacture[]): T[] {
  const corbeille = new Set(suppressionsActives(traces).map(t => t.facture_id));
  return factures.filter(f => f.statut !== "brouillon" && f.statut !== "annulee" && !corbeille.has(f.id));
}

export interface Cumul { ht: number; ttc: number; nb: number }
export interface LigneFacture { annee: number; cpf: Cumul; horsCpf: Cumul; total: Cumul }
const vide = (): Cumul => ({ ht: 0, ttc: 0, nb: 0 });
const anneesTableau = (anneeCourante: number) =>
  Array.from({ length: Math.max(0, anneeCourante - PREMIERE_ANNEE_TABLEAU + 1) }, (_, i) => PREMIERE_ANNEE_TABLEAU + i);

export function caFactureParAnnee(factures: FactureTableau[], traces: TraceCorbeilleFacture[], anneeCourante: number): LigneFacture[] {
  const lignes = new Map<number, LigneFacture>(anneesTableau(anneeCourante).map(a => [a, { annee: a, cpf: vide(), horsCpf: vide(), total: vide() }]));
  for (const f of facturesRetenues(factures, traces)) {
    const l = lignes.get(annee(f.date_emission) ?? -1);
    if (!l) continue;
    for (const c of [estFactureCpf(f) ? l.cpf : l.horsCpf, l.total]) {
      c.ht += centimes(f.montant_ht); c.ttc += centimes(f.montant_ttc); c.nb += 1;
    }
  }
  return [...lignes.values()];
}

const MOTIFS_INTERNES = [
  /payment from services pro/, /transfert/, /virement depuis boursobank/, /solde cl.{0,2}ture/, /cl.{0,2}ture compte/,
  /annul\w*.*cheq/, /cheq\w*.*annul/,
];
/** Virements internes ou de trésorerie : jamais du chiffre d'affaires. */
export function estVirementInterne(libelle: string | null | undefined): boolean {
  const l = sansAccents(libelle);
  return MOTIFS_INTERNES.some(m => m.test(l));
}

export type NatureCpf = "virement" | "remboursement_verse" | "remboursement_recu";
/** Mouvement bancaire CPF : virement reçu (+), paiement au fonds CPF (−), remboursement reçu du fonds (signe de la banque). */
export function natureMouvementCpf(t: TransactionTableau): NatureCpf | null {
  const l = sansAccents(t.libelle);
  if (!/\bcpf\b/.test(l) || estVirementInterne(l)) return null;
  const m = centimes(t.montant);
  if (m === 0) return null;
  if (m < 0) return "remboursement_verse";
  return /\b(refund|rembours\w*)\b/.test(l) ? "remboursement_recu" : "virement";
}

const jours = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
const numerosLibelle = (l: string | null) => ((l ?? "").match(/\d{9,}/g) ?? []).sort().join("+");

/**
 * Doublons écartés : même banque et même référence (import répété) ; ou même virement vu dans deux banques
 * (même montant, mêmes numéros de dossier dans le libellé, dates à 5 jours au plus).
 */
export function dedoublonnerTransactions<T extends TransactionTableau>(transactions: T[]): T[] {
  const refs = new Set<string>();
  const vus: { banque: string; cle: string; date: string }[] = [];
  const gardees: T[] = [];
  for (const t of [...transactions].sort((a, b) => (a.date_operation ?? "").localeCompare(b.date_operation ?? ""))) {
    const banque = sansAccents(t.banque);
    const ref = (t.reference ?? "").trim();
    if (ref) {
      const k = `${banque}|${ref}`;
      if (refs.has(k)) continue;
      refs.add(k);
    }
    const nums = numerosLibelle(t.libelle);
    if (nums && t.date_operation) {
      const cle = `${centimes(t.montant)}|${nums}`;
      if (vus.some(v => v.cle === cle && v.banque !== banque && jours(v.date, t.date_operation!) <= 5)) continue;
      vus.push({ banque, cle, date: t.date_operation });
    }
    gardees.push(t);
  }
  return gardees;
}

export interface LigneEncaisse {
  annee: number;
  /** Mois « AAAA-MM » réellement présents dans les relevés bancaires. */
  moisCouverts: string[];
  /** null = aucun relevé bancaire pour l'année : non disponible. */
  cpf: number | null;
  cpfVirements: number;
  cpfRemboursementsVerses: number;
  cpfRemboursementsRecus: number;
  horsCpf: number;
  total: number | null;
  factureTtc: number;
  /** Facturé TTC − encaissé ; null si l'encaissé n'est pas disponible. */
  ecart: number | null;
}
export interface SyntheseEncaisse {
  lignes: LigneEncaisse[];
  /** Période réellement couverte par les relevés, ex. { debut: "2025-12", fin: "2026-11" }. */
  periode: { debut: string; fin: string } | null;
  /** Mois couverts banque par banque : un compte sans relevé sur un mois n'y montre aucun virement. */
  couvertureParBanque: { banque: string; debut: string; fin: string; nbMois: number }[];
  /** Mois couverts par au moins un relevé mais sans aucun virement CPF : encaissé CPF probablement incomplet. */
  moisSansVirementCpf: string[];
  internesEcartes: { nb: number; montant: number };
  doublonsEcartes: number;
}

export function caEncaisseParAnnee(
  transactions: TransactionTableau[], paiements: PaiementTableau[], factures: FactureTableau[],
  traces: TraceCorbeilleFacture[], anneeCourante: number,
): SyntheseEncaisse {
  const uniques = dedoublonnerTransactions(transactions);
  const mois = [...new Set(transactions.map(t => (t.date_operation ?? "").slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort();
  const facture = caFactureParAnnee(factures, traces, anneeCourante);
  const corbeille = new Set(suppressionsActives(traces).map(t => t.facture_id));
  const parId = new Map(factures.map(f => [f.id, f]));
  const lignes = new Map<number, LigneEncaisse>(facture.map(f => [f.annee, {
    annee: f.annee, moisCouverts: mois.filter(m => m.startsWith(`${f.annee}-`)), cpf: null, cpfVirements: 0,
    cpfRemboursementsVerses: 0, cpfRemboursementsRecus: 0, horsCpf: 0, total: null, factureTtc: f.total.ttc, ecart: null,
  }]));
  const internesEcartes = { nb: 0, montant: 0 };
  const moisCpf = new Set<string>();
  const parBanque = new Map<string, Set<string>>();
  for (const t of transactions) {
    const m = (t.date_operation ?? "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(m)) continue;
    const b = (t.banque ?? "").trim() || "Banque non précisée";
    parBanque.set(b, (parBanque.get(b) ?? new Set()).add(m));
  }
  for (const t of uniques) {
    const m = centimes(t.montant);
    if (m > 0 && estVirementInterne(t.libelle)) { internesEcartes.nb += 1; internesEcartes.montant += m; continue; }
    const nature = natureMouvementCpf(t);
    const l = lignes.get(annee(t.date_operation) ?? -1);
    if (!nature || !l) continue;
    if (nature === "virement") { l.cpfVirements += m; moisCpf.add((t.date_operation ?? "").slice(0, 7)); }
    else if (nature === "remboursement_verse") l.cpfRemboursementsVerses += m;
    else l.cpfRemboursementsRecus += m;
  }
  for (const p of paiements) {
    const f = p.facture_id ? parId.get(p.facture_id) : undefined;
    const l = lignes.get(annee(p.date_paiement) ?? -1);
    if (!f || !l || estFactureCpf(f) || corbeille.has(f.id)) continue;
    l.horsCpf += centimes(p.montant);
  }
  for (const l of lignes.values()) {
    if (!l.moisCouverts.length) continue;
    l.cpf = l.cpfVirements + l.cpfRemboursementsVerses + l.cpfRemboursementsRecus;
    l.total = l.cpf + l.horsCpf;
    l.ecart = l.factureTtc - l.total;
  }
  return {
    lignes: [...lignes.values()],
    periode: mois.length ? { debut: mois[0], fin: mois[mois.length - 1] } : null,
    couvertureParBanque: [...parBanque.entries()].map(([banque, ms]) => {
      const tri = [...ms].sort();
      return { banque, debut: tri[0], fin: tri[tri.length - 1], nbMois: tri.length };
    }).sort((a, b) => a.debut.localeCompare(b.debut) || a.banque.localeCompare(b.banque)),
    moisSansVirementCpf: mois.filter(m => !moisCpf.has(m)),
    internesEcartes,
    doublonsEcartes: transactions.length - uniques.length,
  };
}

/* ---------- Journal des corrections ---------- */

export type TypeJournal = "corbeille" | "remise" | "modification";
export interface ChangementRevision { champ: string; avant: string; apres: string }
export interface EntreeJournal {
  id: string; type: TypeJournal; date: string; numero: string; client: string;
  montant: number | null; motif: string; cpf: boolean | null; changements: ChangementRevision[];
  /** Facture de l'ancien CRM dont le PDF n'a jamais été généré (repérée par son numéro C… ou IMP…). */
  pdfNonGenere: boolean;
}

/** Numéro de l'ancien CRM : commence par « C » suivi d'un chiffre, ou par « IMP ». Aucun état de génération n'est enregistré en base. */
export function numeroAncienCrm(...numeros: (string | null | undefined)[]): boolean {
  return numeros.some(n => /^(C\d|IMP)/i.test((n ?? "").trim()));
}
export interface RevisionTableau {
  id: string; created_at: string;
  av_numero: string | null; ap_numero: string | null;
  av_ht: string | number | null; ap_ht: string | number | null;
  av_ttc: string | number | null; ap_ttc: string | number | null;
  av_tva: string | number | null; ap_tva: string | number | null;
  ap_client?: string | null;
}

const euros = (c: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
const nombre = (v: string | number | null) => (v === null || v === undefined || v === "" ? null : Number(v));

/** Uniquement les champs réellement changés parmi n°, montant HT, montant TTC et taux de TVA. */
export function changementsRevision(r: RevisionTableau): ChangementRevision[] {
  const c: ChangementRevision[] = [];
  if ((r.av_numero ?? "") !== (r.ap_numero ?? "")) c.push({ champ: "N°", avant: r.av_numero ?? "—", apres: r.ap_numero ?? "—" });
  const montant = (champ: string, a: string | number | null, b: string | number | null) => {
    const [x, y] = [nombre(a), nombre(b)];
    if ((x === null ? null : centimes(x)) !== (y === null ? null : centimes(y)))
      c.push({ champ, avant: x === null ? "—" : euros(centimes(x)), apres: y === null ? "—" : euros(centimes(y)) });
  };
  montant("Montant HT", r.av_ht, r.ap_ht);
  montant("Montant TTC", r.av_ttc, r.ap_ttc);
  const [ta, tb] = [nombre(r.av_tva), nombre(r.ap_tva)];
  if (ta !== tb) c.push({ champ: "Taux TVA", avant: ta === null ? "—" : `${ta} %`, apres: tb === null ? "—" : `${tb} %` });
  return c;
}

export function journalCorrections(traces: TraceTableau[], revisions: RevisionTableau[]): EntreeJournal[] {
  const corbeille: EntreeJournal[] = traces.flatMap(t => {
    const e = evenementCorbeille(t);
    if (!e || !t.deleted_at) return [];
    return [{
      id: `c-${t.id}`, type: e.action === "remettre" ? "remise" as const : "corbeille" as const, date: t.deleted_at,
      numero: t.numero ?? "—", client: t.client_nom ?? "—", montant: t.montant_ttc === null ? null : centimes(t.montant_ttc),
      motif: t.motif ?? "", cpf: estFactureCpf(t), changements: [], pdfNonGenere: numeroAncienCrm(t.numero),
    }];
  });
  const modifs: EntreeJournal[] = revisions.map(r => ({
    id: `r-${r.id}`, type: "modification", date: r.created_at, numero: r.ap_numero ?? r.av_numero ?? "—",
    client: r.ap_client ?? "—", montant: null, motif: "", cpf: null, changements: changementsRevision(r),
    pdfNonGenere: numeroAncienCrm(r.av_numero, r.ap_numero),
  }));
  return [...corbeille, ...modifs].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

export interface FiltreJournal { du?: string; au?: string; type?: TypeJournal | "tous" }
/** Dates « AAAA-MM-JJ » incluses, comparées à la date de l'entrée (UTC). */
export function filtrerJournal(entrees: EntreeJournal[], f: FiltreJournal): EntreeJournal[] {
  return entrees.filter(e => {
    const jour = e.date.slice(0, 10);
    if (f.du && jour < f.du) return false;
    if (f.au && jour > f.au) return false;
    return !f.type || f.type === "tous" || e.type === f.type;
  });
}

/** Montants actuellement à la corbeille (mises à la corbeille non remises). */
export function totauxCorbeille(traces: TraceTableau[]) {
  const t = { cpf: { nb: 0, ttc: 0 }, horsCpf: { nb: 0, ttc: 0 }, total: { nb: 0, ttc: 0 } };
  for (const s of suppressionsActives(traces) as TraceTableau[]) {
    for (const c of [estFactureCpf(s) ? t.cpf : t.horsCpf, t.total]) { c.nb += 1; c.ttc += centimes(s.montant_ttc); }
  }
  return t;
}
