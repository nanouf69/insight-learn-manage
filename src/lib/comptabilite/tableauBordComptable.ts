/**
 * Tableau de bord Comptabilité > Vue d'ensemble : calculs purs, en centimes entiers.
 * Lecture seule : aucune fonction d'ici n'écrit ni n'envoie quoi que ce soit.
 */
import { evenementCorbeille, suppressionsActives, type TraceCorbeilleFacture } from "./corbeilleFactures";
import { CATEGORIES_HORS_CPF, classificateurHorsCpf, type CategorieHorsCpf, type ContexteFinanceurs } from "./financeursHorsCpf";

export const PREMIERE_ANNEE_TABLEAU = 2022;

export interface FactureTableau {
  id: string;
  numero?: string | null;
  date_emission: string | null;
  client_nom: string | null;
  client_siret?: string | null;
  apprenant_id?: string | null;
  type_financement: string | null;
  statut: string | null;
  montant_ht: number | string | null;
  montant_ttc: number | string | null;
}
export interface PaiementTableau { facture_id: string | null; date_paiement: string | null; montant: number | string | null }
export interface TransactionTableau {
  id?: string;
  justificatif_id?: string | null;
  date_operation: string | null;
  libelle: string | null;
  montant: number | string | null;
  banque?: string | null;
  reference?: string | null;
  categorie?: string | null;
  fournisseur_client?: string | null;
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
export type CumulsHorsCpf = Record<CategorieHorsCpf, Cumul>;
export interface LigneFacture { annee: number; cpf: Cumul; horsCpf: Cumul; horsCpfCategories: CumulsHorsCpf; total: Cumul }
const vide = (): Cumul => ({ ht: 0, ttc: 0, nb: 0 });
const categoriesVides = (): CumulsHorsCpf => Object.fromEntries(CATEGORIES_HORS_CPF.map(c => [c, vide()])) as CumulsHorsCpf;
const montantsVides = (): Record<CategorieHorsCpf, number> => Object.fromEntries(CATEGORIES_HORS_CPF.map(c => [c, 0])) as Record<CategorieHorsCpf, number>;
const anneesTableau = (anneeCourante: number) =>
  Array.from({ length: Math.max(0, anneeCourante - PREMIERE_ANNEE_TABLEAU + 1) }, (_, i) => PREMIERE_ANNEE_TABLEAU + i);
const ajouterCumul = (c: Cumul, f: FactureTableau) => {
  c.ht += centimes(f.montant_ht); c.ttc += centimes(f.montant_ttc); c.nb += 1;
};

export function caFactureParAnnee(
  factures: FactureTableau[], traces: TraceCorbeilleFacture[], anneeCourante: number, contexte: ContexteFinanceurs = {},
): LigneFacture[] {
  const lignes = new Map<number, LigneFacture>(anneesTableau(anneeCourante).map(a => [a, {
    annee: a, cpf: vide(), horsCpf: vide(), horsCpfCategories: categoriesVides(), total: vide(),
  }]));
  const classer = classificateurHorsCpf(contexte);
  for (const f of facturesRetenues(factures, traces)) {
    const l = lignes.get(annee(f.date_emission) ?? -1);
    if (!l) continue;
    const cpf = estFactureCpf(f);
    ajouterCumul(cpf ? l.cpf : l.horsCpf, f);
    if (!cpf) ajouterCumul(l.horsCpfCategories[classer(f)], f);
    ajouterCumul(l.total, f);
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
/** Libellé bancaire CPF : contient « CPF » ou « Caisse des Dépôts » (casse et accents ignorés). */
export function estLibelleCpf(libelle: string | null | undefined): boolean {
  const l = sansAccents(libelle);
  return /\bcpf\b/.test(l) || l.includes("caisse des depots");
}
/** Mouvement bancaire CPF : virement reçu (+), paiement au fonds CPF (−), remboursement reçu du fonds (signe de la banque). */
export function natureMouvementCpf(t: TransactionTableau): NatureCpf | null {
  const l = sansAccents(t.libelle);
  if (!estLibelleCpf(l) || estVirementInterne(l)) return null;
  const m = centimes(t.montant);
  if (m === 0) return null;
  if (m < 0) return "remboursement_verse";
  return /\b(refund|rembours\w*)\b/.test(l) ? "remboursement_recu" : "virement";
}

const jours = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
const numerosLibelle = (l: string | null) => ((l ?? "").match(/\d{9,}/g) ?? []).sort().join("+");

/**
 * Doublons écartés : même date, même montant et même libellé (import répété) ; même banque et même référence ;
 * ou même virement vu dans deux banques (même montant, mêmes numéros de dossier dans le libellé, dates à 5 jours au plus).
 */
export function dedoublonnerTransactions<T extends TransactionTableau>(transactions: T[]): T[] {
  const refs = new Set<string>();
  const identiques = new Set<string>();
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
    if (t.date_operation && sansAccents(t.libelle)) {
      const k = `${t.date_operation.slice(0, 10)}|${centimes(t.montant)}|${sansAccents(t.libelle)}`;
      if (identiques.has(k)) continue;
      identiques.add(k);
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

/* ---------- Relevés de la Caisse des Dépôts (cpf_exports) ---------- */

/** Ligne d'un relevé de la Caisse des Dépôts, telle que lue par lireReglementsCpf. */
export interface LigneReleveCdc {
  dossier: string; numero: string; type: string; montantReglement: number; statut: string; dateReglement: string | null;
}
export interface ReglementsCdc {
  /** Lignes FACTURE et AVANCE « Versé » datées, dédoublonnées entre imports. */
  lignes: { dossier: string; numero: string; montant: number; dateReglement: string; type: string }[];
  /** Lignes « Versé » sans date de règlement : jamais comptées, signalées à part. */
  sansDate: { nb: number; montant: number };
  doublonsEntreImports: number;
}
const cleNumero = (s: string) => s.normalize("NFKC").trim().toUpperCase().replace(/\s+/g, "");

/**
 * Règlements versés par la Caisse des Dépôts : lignes FACTURE et AVANCE au statut « Versé ».
 * Une même ligne (dossier + n° de facture + montant) présente dans plusieurs imports n'est comptée qu'une fois ;
 * les répétitions à l'intérieur d'un même import sont conservées.
 */
export function reglementsCdcVerses(imports: LigneReleveCdc[][]): ReglementsCdc {
  const retenues = new Map<string, LigneReleveCdc[]>();
  let lues = 0;
  for (const lignesImport of imports) {
    const parCle = new Map<string, LigneReleveCdc[]>();
    for (const l of lignesImport) {
      const type = l.type.trim().toUpperCase();
      if ((type !== "FACTURE" && type !== "AVANCE") || sansAccents(l.statut) !== "verse") continue;
      lues += 1;
      const cle = `${cleNumero(l.dossier)}|${cleNumero(l.numero)}|${centimes(l.montantReglement)}`;
      parCle.set(cle, [...(parCle.get(cle) ?? []), l]);
    }
    for (const [cle, groupe] of parCle) if (groupe.length > (retenues.get(cle)?.length ?? 0)) retenues.set(cle, groupe);
  }
  const r: ReglementsCdc = { lignes: [], sansDate: { nb: 0, montant: 0 }, doublonsEntreImports: 0 };
  let gardees = 0;
  for (const groupe of retenues.values()) for (const l of groupe) {
    gardees += 1;
    const montant = centimes(l.montantReglement);
    if (l.dateReglement) r.lignes.push({ dossier: cleNumero(l.dossier), numero: cleNumero(l.numero), montant, dateReglement: l.dateReglement, type: l.type.trim().toUpperCase() });
    else { r.sansDate.nb += 1; r.sansDate.montant += montant; }
  }
  r.doublonsEntreImports = lues - gardees;
  return r;
}

export type SourceCpf = "cdc" | "banque";
export interface LigneEncaisse {
  annee: number;
  /** Mois « AAAA-MM » réellement présents dans les relevés bancaires. */
  moisCouverts: string[];
  /** null = aucune source (ni relevé de la Caisse des Dépôts, ni relevé bancaire) pour l'année. */
  cpf: number | null;
  /** Règlements du relevé de la Caisse des Dépôts, à leur date de règlement. */
  cpfCdc: number;
  /** Virements CPF de la banque, seulement pour les mois qu'aucun relevé de la Caisse des Dépôts ne couvre. */
  cpfVirements: number;
  cpfRemboursementsVerses: number;
  cpfRemboursementsRecus: number;
  /** Source utilisée mois par mois pour l'encaissé CPF. */
  sourcesParMois: { mois: string; source: SourceCpf; montant: number }[];
  horsCpf: number;
  horsCpfCategories: Record<CategorieHorsCpf, number>;
  total: number | null;
  factureTtc: number;
  /** Facturé TTC − encaissé ; null si l'encaissé n'est pas disponible. */
  ecart: number | null;
}
/** Une ligne réellement additionnée dans le CA encaissé : sert au détail affiché au clic sur un montant. */
export interface MouvementEncaisse {
  annee: number;
  colonne: "cpf" | CategorieHorsCpf;
  origine: "cdc" | "banque" | "remboursement_verse" | "remboursement_recu" | "paiement";
  montant: number;
  date: string;
  factureId?: string;
  numero?: string;
  dossier?: string;
  type?: string;
  libelle?: string;
}
export interface SyntheseEncaisse {
  lignes: LigneEncaisse[];
  /** Toutes les lignes additionnées dans les colonnes encaissées, une par règlement, virement ou paiement. */
  mouvements: MouvementEncaisse[];
  /** Période réellement couverte par les relevés bancaires, ex. { debut: "2025-12", fin: "2026-11" }. */
  periode: { debut: string; fin: string } | null;
  /** Mois couverts banque par banque : un compte sans relevé sur un mois n'y montre aucun virement. */
  couvertureParBanque: { banque: string; debut: string; fin: string; nbMois: number }[];
  /** Mois sans relevé de la Caisse des Dépôts, couverts par un relevé bancaire mais sans aucun virement CPF. */
  moisSansVirementCpf: string[];
  internesEcartes: { nb: number; montant: number };
  doublonsEcartes: number;
  cdc: {
    nbLignes: number; sansDate: { nb: number; montant: number }; doublonsEntreImports: number;
    /** Première et dernière date de règlement lues dans les relevés de la Caisse des Dépôts. */
    premierReglement: string | null; dernierReglement: string | null;
  };
  /** Virements bancaires CPF non comptés car leur mois (ou leur dossier au même montant) est déjà couvert par un relevé de la Caisse des Dépôts. */
  banqueDejaCouverte: { nb: number; montant: number };
}

export function caEncaisseParAnnee(
  transactions: TransactionTableau[], paiements: PaiementTableau[], factures: FactureTableau[],
  traces: TraceCorbeilleFacture[], anneeCourante: number, importsCdc: LigneReleveCdc[][] = [], contexte: ContexteFinanceurs = {},
): SyntheseEncaisse {
  const uniques = dedoublonnerTransactions(transactions);
  const mois = [...new Set(transactions.map(t => (t.date_operation ?? "").slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort();
  const facture = caFactureParAnnee(factures, traces, anneeCourante, contexte);
  const classer = classificateurHorsCpf(contexte);
  const corbeille = new Set(suppressionsActives(traces).map(t => t.facture_id));
  const parId = new Map(factures.map(f => [f.id, f]));
  const lignes = new Map<number, LigneEncaisse>(facture.map(f => [f.annee, {
    annee: f.annee, moisCouverts: mois.filter(m => m.startsWith(`${f.annee}-`)), cpf: null, cpfCdc: 0, cpfVirements: 0,
    cpfRemboursementsVerses: 0, cpfRemboursementsRecus: 0, sourcesParMois: [], horsCpf: 0, horsCpfCategories: montantsVides(),
    total: null, factureTtc: f.total.ttc, ecart: null,
  }]));

  const mouvements: MouvementEncaisse[] = [];
  const cdc = reglementsCdcVerses(importsCdc);
  const cdcParMois = new Map<string, number>();
  const cdcDossierMontant = new Set<string>();
  for (const r of cdc.lignes) {
    const m = r.dateReglement.slice(0, 7);
    cdcParMois.set(m, (cdcParMois.get(m) ?? 0) + r.montant);
    cdcDossierMontant.add(`${r.dossier}|${r.montant}`);
    const l = lignes.get(annee(r.dateReglement) ?? -1);
    if (l) {
      l.cpfCdc += r.montant;
      mouvements.push({ annee: l.annee, colonne: "cpf", origine: "cdc", montant: r.montant, date: r.dateReglement, numero: r.numero, dossier: r.dossier, type: r.type });
    }
  }
  const datesCdc = cdc.lignes.map(r => r.dateReglement).sort();

  const internesEcartes = { nb: 0, montant: 0 };
  const banqueDejaCouverte = { nb: 0, montant: 0 };
  const banqueParMois = new Map<string, number>();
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
    const mouvementBanque = (origine: MouvementEncaisse["origine"]) =>
      mouvements.push({ annee: l.annee, colonne: "cpf", origine, montant: m, date: (t.date_operation ?? "").slice(0, 10), libelle: t.libelle ?? "" });
    if (nature === "remboursement_verse") { l.cpfRemboursementsVerses += m; mouvementBanque("remboursement_verse"); continue; }
    if (nature === "remboursement_recu") { l.cpfRemboursementsRecus += m; mouvementBanque("remboursement_recu"); continue; }
    const moisOp = (t.date_operation ?? "").slice(0, 7);
    const dejaAuReleve = ((t.libelle ?? "").match(/\d{9,}/g) ?? []).some(n => cdcDossierMontant.has(`${n}|${m}`));
    if (cdcParMois.has(moisOp) || dejaAuReleve) { banqueDejaCouverte.nb += 1; banqueDejaCouverte.montant += m; continue; }
    l.cpfVirements += m;
    mouvementBanque("banque");
    banqueParMois.set(moisOp, (banqueParMois.get(moisOp) ?? 0) + m);
  }
  for (const p of paiements) {
    const f = p.facture_id ? parId.get(p.facture_id) : undefined;
    const l = lignes.get(annee(p.date_paiement) ?? -1);
    if (!f || !l || estFactureCpf(f) || corbeille.has(f.id)) continue;
    const montant = centimes(p.montant);
    const categorie = classer(f);
    l.horsCpf += montant;
    l.horsCpfCategories[categorie] += montant;
    mouvements.push({ annee: l.annee, colonne: categorie, origine: "paiement", montant, date: (p.date_paiement ?? "").slice(0, 10), factureId: f.id });
  }
  for (const l of lignes.values()) {
    const prefixe = `${l.annee}-`;
    const moisAnnee = [...new Set([...cdcParMois.keys(), ...l.moisCouverts].filter(m => m.startsWith(prefixe)))].sort();
    l.sourcesParMois = moisAnnee.map(m => cdcParMois.has(m)
      ? { mois: m, source: "cdc" as const, montant: cdcParMois.get(m)! }
      : { mois: m, source: "banque" as const, montant: banqueParMois.get(m) ?? 0 });
    if (!moisAnnee.length) continue;
    l.cpf = l.cpfCdc + l.cpfVirements + l.cpfRemboursementsVerses + l.cpfRemboursementsRecus;
    l.total = l.cpf + l.horsCpf;
    l.ecart = l.factureTtc - l.total;
  }
  return {
    lignes: [...lignes.values()],
    mouvements,
    periode: mois.length ? { debut: mois[0], fin: mois[mois.length - 1] } : null,
    couvertureParBanque: [...parBanque.entries()].map(([banque, ms]) => {
      const tri = [...ms].sort();
      return { banque, debut: tri[0], fin: tri[tri.length - 1], nbMois: tri.length };
    }).sort((a, b) => a.debut.localeCompare(b.debut) || a.banque.localeCompare(b.banque)),
    moisSansVirementCpf: mois.filter(m => !cdcParMois.has(m) && !banqueParMois.has(m)),
    internesEcartes,
    doublonsEcartes: transactions.length - uniques.length,
    cdc: {
      nbLignes: cdc.lignes.length, sansDate: cdc.sansDate, doublonsEntreImports: cdc.doublonsEntreImports,
      premierReglement: datesCdc[0] ?? null, dernierReglement: datesCdc[datesCdc.length - 1] ?? null,
    },
    banqueDejaCouverte,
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
