/**
 * Journal comptable reconstitué en partie double, à partir des sources déjà dans l'application. Calcul pur, en centimes entiers.
 *
 * Principes (comptabilité d'engagement) :
 *  - le chiffre d'affaires vient des factures définitives (avoirs en négatif), à leur date d'émission ; un encaissement solde la créance,
 *    il n'est jamais un produit une seconde fois ;
 *  - un crédit bancaire n'est pas un produit et un débit n'est pas une charge par nature : sans preuve suffisante, l'opération
 *    reste dans un compte d'attente « à vérifier », visible et chiffrée ;
 *  - chaque écriture est équilibrée (débit = crédit) : aucun poste d'ajustement n'est créé.
 */
import { centimes, estFactureCpf, estVirementInterne, facturesRetenues, sansAccents, type TraceCorbeilleFactureLike } from "./sourcesCommunes";
import {
  ATTENTE_ENCAISSEMENTS, ATTENTE_FOURNISSEURS, ATTENTE_SORTIES, BANQUES, CLASSEMENT_MANUEL, COMPTE_PAR_CATEGORIE, COMPTE_VENTE, SEUIL_IMMOBILISATION_CENTIMES,
  familleFormation, libelleCompte,
} from "./planComptable";
import { etatCategorie } from "./categorieCommune";

export type Confiance = "certaine" | "moyenne" | "a_verifier";
export type SourceEcriture = "facture" | "banque" | "caisse" | "fournisseur" | "ouverture" | "inventaire";
export interface LigneEcriture { compte: string; debit: number; credit: number }
/**
 * Date de paiement (charge) ou d'encaissement (produit) d'une écriture, pour l'affichage seul : jamais utilisée dans un calcul.
 *  - « regle » : prouvé par le relevé bancaire (ou des espèces enregistrées) ; « declare » : date connue par le relevé de la Caisse des Dépôts
 *    ou un paiement enregistré, sans mouvement retrouvé en banque ; « partiel » : une partie seulement ; « sans_date » : marquée payée sans date ;
 *  - « non_regle » : facture ni payée ni encaissée à ce jour ; « sans_objet » : avoir, ouverture, inventaire.
 */
export interface Reglement { nature: "paiement" | "encaissement"; etat: "regle" | "declare" | "partiel" | "sans_date" | "non_regle" | "sans_objet"; dates: string[]; texte: string; reste: number | null }
export interface Ecriture {
  id: string; source: SourceEcriture;
  dateOperation: string; dateRattachement: string;
  tiers: string; libelle: string; piece: string;
  ht: number | null; tva: number | null; ttc: number | null;
  statut: string; justification: string; confiance: Confiance;
  financement: "CPF" | "Hors CPF" | null;
  lien: { type: "facture" | "transaction"; id: string } | null;
  /** Proposition de classement pour une opération en attente. */
  proposition: string | null;
  reglement: Reglement | null;
  /** Charge comptée par analogie (même libellé déjà classé au moins 3 fois, sans exception) : proposition à valider par un administrateur. */
  analogie?: { categorie: string; compte: string; decisions: number; reserve: string | null } | null;
  lignes: LigneEcriture[];
}

export interface FactureEtat {
  id: string; numero: string | null; date_emission: string | null; client_nom: string | null; type_financement: string | null; statut: string | null;
  montant_ht: number | string | null; montant_tva: number | string | null; montant_ttc: number | string | null;
  apprenant_id?: string | null; type_prestation?: string | null; date_paiement?: string | null;
}
export interface TransactionEtat {
  id: string; date_operation: string | null; libelle: string | null; montant: number | string | null; banque: string | null; reference?: string | null;
  categorie?: string | null; fournisseur_client?: string | null; justificatif_id?: string | null; source?: string | null; releve_id?: string | null;
  created_at?: string | null; updated_at?: string | null;
}
export interface ClassementEtat { id: string; transaction_id: string; lignes: { compte: string; montant: number | string }[]; date_rattachement: string | null; note: string | null; cree_le: string | null; annule_le: string | null; categorie?: string | null; categorie_synchronisee?: boolean | null }
export interface RegleEtat { id: string; libelle_cle: string; sens: number; compte: string; annule_le: string | null }
export interface EcritureManuelleEtat { id: string; piece_id: string; type: "ouverture" | "inventaire"; date_ecriture: string; compte: string; libelle: string; debit: number | string; credit: number | string; piece_justificative: string | null; annule_le: string | null }
export interface FactureFournisseurEtat { id: string; fournisseur: string; montant: number | string | null; statut: string | null; date_facture: string | null; mois_annee: string | null; date_paiement: string | null; numero_facture: string | null }
export interface PaiementFournisseurEtat { id: string; facture_id: string | null; montant: number | string | null; date_paiement: string | null }
export interface NoteFraisEtat { id: string; date_depense: string | null; montant: number | string | null; description: string | null; statut: string | null }
export interface ReleveEtat { banque: string | null; mois_annee: string | null; nom_fichier: string | null }
/** Résultat de la recherche de facture pour un crédit bancaire (issu de analyserVirements). */
export interface AnalyseCredit { ids: string[]; resultat: "retrouvee" | "a_verifier" | "non_retrouvee" | "non_commercial"; motif: string; factureId: string | null; emetteur: string }

export interface SourcesEtats {
  factures: FactureEtat[]; traces: TraceCorbeilleFactureLike[];
  paiementsClients: { id: string; facture_id: string | null; date_paiement: string | null; montant: number | string | null; moyen_paiement?: string | null }[];
  apprenants: { id: string; nom?: string | null; prenom?: string | null; formation_choisie?: string | null; type_apprenant?: string | null }[];
  transactions: TransactionEtat[]; analysesCredits: AnalyseCredit[];
  facturesFournisseurs: FactureFournisseurEtat[]; paiementsFournisseurs: PaiementFournisseurEtat[];
  notesFrais: NoteFraisEtat[]; releves: ReleveEtat[];
  classements: ClassementEtat[]; regles: RegleEtat[]; ecrituresManuelles: EcritureManuelleEtat[];
  /** Règlements « Versé » des relevés de la Caisse des Dépôts (n° de facture exact), pour la date d'encaissement des factures CPF. */
  reglementsCdc?: { numero: string; date: string; montant: number }[];
}

export interface Constat { cle: string; niveau: "rouge" | "orange"; titre: string; nb: number; montant: number | null; consequence: string; ecritureIds?: string[] }
export interface Journal { ecritures: Ecriture[]; constats: Constat[]; doublonsEcartes: number; operationsNulles: number }

const DATE = /^\d{4}-\d{2}-\d{2}/;
const jour = (d: string | null | undefined) => (d && DATE.test(d) ? d.slice(0, 10) : null);
const fr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const ecartJours = (a: string, b: string) => Math.abs(Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000));
const euros = (c: number) => `${(c / 100).toFixed(2).replace(".", ",")} €`;

/** Libellé bancaire réduit à sa partie stable (sans dates, numéros ni références), pour retrouver des décisions identiques. */
export function cleLibelle(libelle: string | null | undefined): string {
  return sansAccents(libelle).replace(/\b\d+[\d/.\-:]*\b/g, " ").replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim();
}
export const compteBanque = (banque: string | null | undefined) => BANQUES.find(b => b.motif.test(sansAccents(banque)))?.compte ?? "5129";
export const categorieValidee = (categorie: string | null | undefined) => COMPTE_PAR_CATEGORIE[sansAccents(categorie).replace(/ /g, "_")] ? sansAccents(categorie).replace(/ /g, "_") : null;

/**
 * Opérations bancaires réelles. Une opération importée plusieurs fois n'est comptée qu'une fois :
 *  - avec référence de la banque : une ligne par référence ;
 *  - sans référence : des lignes identiques dans un même import sont de vraies opérations distinctes (ex. plusieurs paiements
 *    de même montant le même jour) ; seules les répétitions d'un import à l'autre sont écartées.
 * Aucune opération n'est écartée du seul fait que date, libellé et montant sont identiques.
 */
export function operationsReelles<T extends TransactionEtat>(transactions: T[]): { operations: T[]; copies: Map<string, string[]>; ecartees: number } {
  const copies = new Map<string, string[]>();
  const operations: T[] = [];
  const parRef = new Map<string, T[]>(), sansRef = new Map<string, T[]>();
  for (const t of transactions) {
    const ref = (t.reference ?? "").trim();
    const k = ref ? `${sansAccents(t.banque)}|${ref}` : `${sansAccents(t.banque)}|${jour(t.date_operation)}|${centimes(t.montant)}|${sansAccents(t.libelle)}`;
    const m = ref ? parRef : sansRef;
    m.set(k, [...(m.get(k) ?? []), t]);
  }
  const rang = (t: T) => (categorieValidee(t.categorie) ? 2 : 0) + (t.justificatif_id ? 1 : 0);
  for (const groupe of parRef.values()) {
    const garde = [...groupe].sort((a, b) => rang(b) - rang(a) || (b.updated_at ?? "").localeCompare(a.updated_at ?? "") || a.id.localeCompare(b.id))[0];
    operations.push(garde);
    copies.set(garde.id, groupe.map(t => t.id));
  }
  for (const groupe of sansRef.values()) {
    const tri = [...groupe].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.id.localeCompare(b.id));
    const lots: T[][] = [];
    for (const t of tri) {
      const lot = lots[lots.length - 1], dernier = lot?.[lot.length - 1];
      const memeImport = dernier && (dernier.source ?? "") === (t.source ?? "") && (dernier.releve_id ?? "") === (t.releve_id ?? "")
        && Math.abs(Date.parse(t.created_at ?? "") - Date.parse(dernier.created_at ?? "")) <= 120_000;
      if (memeImport || (dernier && !t.created_at && !dernier.created_at)) lot.push(t); else lots.push([t]);
    }
    const retenu = [...lots].sort((a, b) => b.length - a.length)[0];
    const autres = tri.filter(t => !retenu.includes(t)).map(t => t.id);
    retenu.forEach((t, i) => { operations.push(t); copies.set(t.id, i === 0 ? [t.id, ...autres] : [t.id]); });
  }
  operations.sort((a, b) => (a.date_operation ?? "").localeCompare(b.date_operation ?? "") || a.id.localeCompare(b.id));
  return { operations, copies, ecartees: transactions.length - operations.length };
}

/** Indices lus dans le libellé : ils ne classent rien, ils préremplissent seulement la proposition faite à l'administrateur. */
const INDICES_LIBELLE: { motif: RegExp; proposition: string }[] = [
  { motif: /compte courant/, proposition: "Compte courant d'associé (455)" },
  { motif: /achat vehicule|vehicule/, proposition: "Immobilisation — matériel de transport (2182)" },
  { motif: /\bis\b|impot.*societe/, proposition: "État — impôt sur les bénéfices (444)" },
  { motif: /impot|sie |dgfip|tresor public/, proposition: "Impôts et taxes (635) ou impôt sur les bénéfices (444) selon l'avis" },
  { motif: /urssaf|^ur /, proposition: "Cotisations sociales (645)" },
  { motif: /salaire/, proposition: "Rémunérations du personnel (641)" },
  { motif: /retraite|prevoyance/, proposition: "Cotisations de retraite et prévoyance (645)" },
  { motif: /prestat/, proposition: "Sous-traitance ou règlement d'une facture fournisseur (611 / 401)" },
  { motif: /loyer|habitat/, proposition: "Loyer (6132)" },
  { motif: /emprunt|pret |echeance/, proposition: "Emprunt : capital (164) et intérêts (661) selon l'échéancier" },
  { motif: /rembours/, proposition: "Remboursement à un client (411) ou autre selon la pièce" },
];

const finDeMois = (moisAnnee: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})$/.exec(moisAnnee ?? "");
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0));
  return d.toISOString().slice(0, 10);
};

export function construireJournal(s: SourcesEtats): Journal {
  const ecritures: Ecriture[] = [];
  const constats: Constat[] = [];
  const ajouter = (e: Omit<Ecriture, "ht" | "tva" | "ttc" | "financement" | "lien" | "proposition" | "reglement"> & Partial<Ecriture>) => {
    const lignes = e.lignes.filter(l => l.debit !== 0 || l.credit !== 0);
    const d = lignes.reduce((t, l) => t + l.debit, 0), c = lignes.reduce((t, l) => t + l.credit, 0);
    if (d !== c) throw new Error(`Écriture non équilibrée (${e.id}) : débit ${d} ≠ crédit ${c}`);
    if (lignes.length) ecritures.push({ ht: null, tva: null, ttc: null, financement: null, lien: null, proposition: null, reglement: null, ...e, lignes });
  };
  const constat = (c: Constat) => { if (c.nb > 0) constats.push(c); };

  // 1. Ventes : factures définitives, avoirs en négatif. Brouillons, annulées et corbeille exclus.
  const apprenants = new Map(s.apprenants.map(a => [a.id, a]));
  const retenues = facturesRetenues(s.factures, s.traces);
  const facturesParId = new Map(retenues.map(f => [f.id, f]));
  const sansDate: string[] = [], tvaIncoherente: string[] = [];
  for (const f of retenues) {
    const date = jour(f.date_emission);
    if (!date) { sansDate.push(f.id); continue; }
    const ttc = centimes(f.montant_ttc), tva = centimes(f.montant_tva), htSaisi = centimes(f.montant_ht);
    if (ttc === 0 && htSaisi === 0) continue;
    const ht = ttc - tva;
    if (ht !== htSaisi) tvaIncoherente.push(f.id);
    const ap = f.apprenant_id ? apprenants.get(f.apprenant_id) : undefined;
    const famille = familleFormation(f.type_prestation, ap?.formation_choisie, ap?.type_apprenant);
    const avoir = ttc < 0;
    const pos = (v: number) => (v > 0 ? v : 0), neg = (v: number) => (v < 0 ? -v : 0);
    ajouter({
      id: `facture:${f.id}`, source: "facture", dateOperation: date, dateRattachement: date,
      tiers: f.client_nom?.trim() || "Client non renseigné", libelle: `${avoir ? "Avoir" : "Facture"} ${f.numero ?? "sans numéro"} — ${famille}`, piece: f.numero ?? "",
      ht, tva, ttc, statut: f.statut === "payee" ? "Marquée payée dans le CRM" : "Non marquée payée dans le CRM",
      justification: `${avoir ? "Avoir" : "Facture"} définitive rattachée à sa date d'émission ; formation ${famille === "Non identifiée" ? "non identifiée (ni prestation ni fiche apprenant)" : "lue sur la prestation ou la fiche de l'apprenant"}${tva === 0 ? " ; aucune TVA sur la facture" : ""}${ht !== htSaisi ? " ; HT saisi différent de TTC − TVA : le HT retenu est TTC − TVA" : ""}.`,
      confiance: famille === "Non identifiée" || ht !== htSaisi ? "moyenne" : "certaine", financement: estFactureCpf(f) ? "CPF" : "Hors CPF", lien: { type: "facture", id: f.id },
      lignes: [
        { compte: "411", debit: pos(ttc), credit: neg(ttc) },
        { compte: COMPTE_VENTE[famille], debit: neg(ht), credit: pos(ht) },
        { compte: "44571", debit: neg(tva), credit: pos(tva) },
      ],
    });
  }
  constat({ cle: "factures_sans_date", niveau: "rouge", titre: "Factures sans date d'émission, non comptées", nb: sansDate.length, montant: null, consequence: "Le chiffre d'affaires est minoré de ces factures tant que leur date manque." });
  constat({ cle: "factures_tva_incoherente", niveau: "orange", titre: "Factures dont le HT saisi diffère de TTC − TVA", nb: tvaIncoherente.length, montant: null, consequence: "Le produit retenu est TTC − TVA ; à confirmer sur la facture.", ecritureIds: tvaIncoherente.map(id => `facture:${id}`) });

  // 2. Règlements clients en espèces (jamais visibles en banque) : la créance est soldée par la caisse.
  type Versement = { date: string; montant: number };
  const pousser = (m: Map<string, Versement[]>, k: string, v: Versement) => m.set(k, [...(m.get(k) ?? []), v]);
  const encBanque = new Map<string, Versement[]>(), encEspeces = new Map<string, Versement[]>(), payBanque = new Map<string, Versement[]>(), payDeclare = new Map<string, Versement[]>();
  const fournisseursParId = new Map<string, FactureFournisseurEtat>();
  for (const p of s.paiementsClients) {
    const f = p.facture_id ? facturesParId.get(p.facture_id) : undefined, date = jour(p.date_paiement), m = centimes(p.montant);
    if (!f || !date || m <= 0 || sansAccents(p.moyen_paiement) !== "especes") continue;
    ajouter({
      id: `especes:${p.id}`, source: "caisse", dateOperation: date, dateRattachement: date, tiers: f.client_nom?.trim() || "Client", piece: f.numero ?? "",
      libelle: `Règlement en espèces de la facture ${f.numero ?? ""}`, ttc: m, reglement: { nature: "encaissement", etat: "regle", dates: [date], texte: `Reçu en espèces le ${fr(date)}`, reste: 0 }, statut: "Paiement enregistré dans le CRM", confiance: "moyenne",
      justification: "Paiement en espèces enregistré sur la facture ; le dépôt en banque n'est pas rapproché.", lien: { type: "facture", id: f.id },
      lignes: [{ compte: "531", debit: m, credit: 0 }, { compte: "411", debit: 0, credit: m }],
    });
    pousser(encEspeces, f.id, { date, montant: m });
  }

  // 3. Banque.
  const { operations, copies, ecartees } = operationsReelles(s.transactions.filter(t => jour(t.date_operation)));
  const nulles = operations.filter(t => centimes(t.montant) === 0).length;
  const mouvements = operations.filter(t => centimes(t.montant) !== 0);
  const idsDe = (t: TransactionEtat) => copies.get(t.id) ?? [t.id];
  const classementPar = new Map<string, ClassementEtat>();
  for (const c of s.classements) if (!c.annule_le) classementPar.set(c.transaction_id, c);
  const regles = new Map(s.regles.filter(r => !r.annule_le).map(r => [`${r.libelle_cle}|${r.sens}`, r]));
  const analysePar = new Map<string, AnalyseCredit>();
  for (const a of s.analysesCredits) for (const id of a.ids) analysePar.set(id, a);
  // Deux crédits strictement identiques partagent la même recherche de facture.
  const cleCredit = (t: TransactionEtat) => `${jour(t.date_operation)}|${centimes(t.montant)}|${sansAccents(t.libelle)}|${sansAccents(t.banque)}`;
  const analyseParCle = new Map<string, AnalyseCredit>();
  for (const t of s.transactions) { const a = analysePar.get(t.id); if (a) analyseParCle.set(cleCredit(t), a); }

  // Décisions passées : pour un même libellé stable et un même sens, catégories validées déjà posées.
  const historique = new Map<string, Map<string, number>>();
  for (const t of mouvements) {
    const cat = categorieValidee(t.categorie), k = `${cleLibelle(t.libelle)}|${Math.sign(centimes(t.montant))}`;
    if (!cat || cleLibelle(t.libelle).length < 3) continue;
    const m = historique.get(k) ?? new Map<string, number>();
    m.set(cat, (m.get(cat) ?? 0) + 1);
    historique.set(k, m);
  }

  // Factures fournisseurs : charge à la date de facture (ou au mois de prestation déclaré), dette soldée par le paiement retrouvé en banque.
  const debitsLibres = mouvements.filter(t => centimes(t.montant) < 0 && !idsDe(t).some(id => classementPar.has(id)));
  const pris = new Set<string>();
  const reglementFournisseur = new Map<string, { facture: FactureFournisseurEtat }>();
  const ffSansDate: FactureFournisseurEtat[] = [];
  let nonRetrouves = 0, montantNonRetrouve = 0;
  const idsNonRetrouves: string[] = [];
  for (const ff of s.facturesFournisseurs) {
    const montant = centimes(ff.montant);
    if (montant <= 0) continue;
    const rattachement = jour(ff.date_facture) ?? finDeMois(ff.mois_annee);
    if (!rattachement) { ffSansDate.push(ff); continue; }
    fournisseursParId.set(ff.id, ff);
    ajouter({
      id: `fournisseur:${ff.id}`, source: "fournisseur", dateOperation: jour(ff.date_facture) ?? rattachement, dateRattachement: rattachement,
      tiers: ff.fournisseur, libelle: `Facture fournisseur ${ff.numero_facture ?? ""} ${ff.mois_annee ? `(prestation ${ff.mois_annee})` : ""}`.replace(/\s+/g, " ").trim(), piece: ff.numero_facture ?? "",
      ttc: montant, statut: ff.statut === "paye" ? "Marquée payée" : "En attente de paiement", confiance: "moyenne",
      justification: `Facture déposée par le fournisseur, rattachée ${jour(ff.date_facture) ? "à sa date" : "au dernier jour du mois de prestation déclaré"} ; montant repris tel quel (HT et TVA non précisés).`,
      lignes: [{ compte: "611", debit: montant, credit: 0 }, { compte: "401", debit: 0, credit: montant }],
    });
    const paiements = s.paiementsFournisseurs.filter(p => p.facture_id === ff.id && centimes(p.montant) > 0 && jour(p.date_paiement));
    const declares = paiements.length ? paiements.map(p => ({ id: p.id, montant: centimes(p.montant), date: jour(p.date_paiement)! }))
      : ff.statut === "paye" && jour(ff.date_paiement) ? [{ id: `facture-${ff.id}`, montant, date: jour(ff.date_paiement)! }] : [];
    for (const p of declares) {
      const candidats = debitsLibres.filter(t => !pris.has(t.id) && -centimes(t.montant) === p.montant && ecartJours(jour(t.date_operation)!, p.date) <= 5);
      const libelles = new Set(candidats.map(t => `${sansAccents(t.libelle)}|${sansAccents(t.banque)}`));
      if (candidats.length && libelles.size === 1) {
        const t = [...candidats].sort((a, b) => ecartJours(jour(a.date_operation)!, p.date) - ecartJours(jour(b.date_operation)!, p.date) || a.id.localeCompare(b.id))[0];
        pris.add(t.id);
        reglementFournisseur.set(t.id, { facture: ff });
        pousser(payBanque, ff.id, { date: jour(t.date_operation)!, montant: p.montant });
      } else {
        nonRetrouves += 1; montantNonRetrouve += p.montant; idsNonRetrouves.push(`paiement-fournisseur:${p.id}`);
        pousser(payDeclare, ff.id, { date: p.date, montant: p.montant });
        ajouter({
          id: `paiement-fournisseur:${p.id}`, source: "fournisseur", dateOperation: p.date, dateRattachement: p.date, tiers: ff.fournisseur, piece: ff.numero_facture ?? "",
          libelle: `Paiement déclaré de la facture fournisseur ${ff.numero_facture ?? ff.mois_annee ?? ""}`.trim(), ttc: p.montant, statut: "Paiement déclaré, non retrouvé en banque", confiance: "a_verifier",
          reglement: { nature: "paiement", etat: "declare", dates: [p.date], texte: `Paiement déclaré le ${fr(p.date)} (non retrouvé en banque)`, reste: 0 },
          justification: candidats.length ? "Plusieurs sorties bancaires différentes de même montant à une date proche : aucune n'est choisie d'office."
            : "Aucune sortie bancaire de ce montant à une date proche (relevé non importé, ou paiement groupé).",
          proposition: "Rapprocher au débit bancaire correspondant, ou importer le relevé manquant",
          lignes: [{ compte: "401", debit: p.montant, credit: 0 }, { compte: ATTENTE_FOURNISSEURS, debit: 0, credit: p.montant }],
        });
      }
    }
  }
  constat({ cle: "fournisseurs_sans_date", niveau: "orange", titre: "Factures fournisseurs sans date ni mois de prestation, non comptées", nb: ffSansDate.length, montant: ffSansDate.reduce((t, f) => t + centimes(f.montant), 0), consequence: "Charges minorées d'autant ; complétez la date de facture." });
  constat({ cle: "paiements_fournisseurs_non_retrouves", niveau: "orange", titre: "Paiements fournisseurs déclarés, non retrouvés en banque", nb: nonRetrouves, montant: montantNonRetrouve, consequence: "La charge est comptée une fois par la facture ; si la sortie bancaire existe sous un autre montant, elle figure aussi dans les opérations à classer : ne pas la classer en charge une seconde fois.", ecritureIds: idsNonRetrouves });

  const aClasser: string[] = [], aIdentifier: string[] = [], deduits: string[] = [], materiel: string[] = [], ecartsCategorie: string[] = [];
  let montantEcartsCategorie = 0;
  let montantAClasser = 0, montantAIdentifier = 0, montantDeduits = 0;
  for (const t of mouvements) {
    const date = jour(t.date_operation)!, m = centimes(t.montant), abs = Math.abs(m), banque = compteBanque(t.banque), sortie = m < 0;
    const id = `banque:${t.id}`;
    const base = {
      id, source: "banque" as const, dateOperation: date, tiers: t.fournisseur_client?.trim() || "", libelle: (t.libelle ?? "").trim() || "Sans libellé",
      piece: (t.reference ?? "").trim(), ttc: abs, statut: t.justificatif_id ? "Justificatif rattaché" : "Sans justificatif rattaché", lien: { type: "transaction" as const, id: t.id },
      reglement: { nature: sortie ? "paiement" as const : "encaissement" as const, etat: "regle" as const, dates: [date], texte: `${sortie ? "Payé" : "Reçu"} le ${fr(date)} (relevé bancaire)`, reste: 0 },
    };
    const banqueLigne: LigneEcriture = sortie ? { compte: banque, debit: 0, credit: abs } : { compte: banque, debit: abs, credit: 0 };
    const contre = (compte: string, montant = abs): LigneEcriture => (sortie ? { compte, debit: montant, credit: 0 } : { compte, debit: 0, credit: montant });
    /** Charge ou produit rattaché à une autre date que le paiement : passage par un compte de régularisation, sans rien inventer. */
    const poser = (lignes: LigneEcriture[], rattachement: string | null, reste: Pick<Ecriture, "justification" | "confiance"> & Partial<Ecriture>) => {
      const r = rattachement && rattachement !== date ? rattachement : null;
      if (!r) { ajouter({ ...base, dateRattachement: date, ...reste, lignes: [banqueLigne, ...lignes] }); return; }
      const transit = sortie ? (r < date ? "408" : "486") : (r < date ? "4181" : "487");
      const transitInverse: LigneEcriture = sortie ? { compte: transit, debit: 0, credit: abs } : { compte: transit, debit: abs, credit: 0 };
      ajouter({ ...base, id: `${id}:rattachement`, dateRattachement: r, ...reste, justification: `${reste.justification} Rattaché au ${fr(r)}, réglé le ${fr(date)}.`, lignes: [...lignes, transitInverse] });
      ajouter({ ...base, dateRattachement: date, ...reste, justification: `Règlement du ${fr(date)} d'une opération rattachée au ${fr(r)}.`, lignes: [banqueLigne, contre(transit)] });
    };
    const attente = (justification: string, proposition: string | null) => {
      if (sortie) { aClasser.push(id); montantAClasser += abs; } else { aIdentifier.push(id); montantAIdentifier += abs; }
      poser([contre(sortie ? ATTENTE_SORTIES : ATTENTE_ENCAISSEMENTS)], null, { justification, confiance: "a_verifier", proposition });
    };

    const classement = idsDe(t).map(x => classementPar.get(x)).find(Boolean);
    if (classement) {
      const ecart = etatCategorie(t.categorie, classement).ecart;
      if (ecart) { ecartsCategorie.push(id); montantEcartsCategorie += abs; }
      const lignes = classement.lignes.map(l => contre(l.compte, centimes(l.montant)));
      if (lignes.reduce((x, l) => x + l.debit + l.credit, 0) === abs) {
        poser(lignes, jour(classement.date_rattachement), { confiance: "certaine", statut: `Classée par un administrateur — ${t.justificatif_id ? "justificatif rattaché" : "sans justificatif rattaché"}`, justification: `Classement validé par un administrateur${classement.cree_le ? ` le ${fr(classement.cree_le.slice(0, 10))}` : ""}${classement.note ? ` — ${classement.note}` : ""}.` });
        continue;
      }
    }
    const reglement = reglementFournisseur.get(t.id);
    if (reglement) {
      poser([contre("401")], null, { tiers: reglement.facture.fournisseur, piece: reglement.facture.numero_facture ?? base.piece, confiance: "certaine", justification: "Sortie bancaire de même montant, à une date proche du paiement enregistré sur la facture fournisseur : elle solde la dette, la charge est déjà comptée par la facture." });
      continue;
    }
    const carte = (banque === "5123" && !sortie && /reglement|prelevement automatique|paiement recu|merci/.test(sansAccents(t.libelle))) || (banque !== "5123" && /american express|\bamex\b/.test(sansAccents(t.libelle)));
    const interne = carte || estVirementInterne(t.libelle);
    const analyse = sortie ? undefined : analysePar.get(t.id) ?? analyseParCle.get(cleCredit(t));
    const cat = categorieValidee(t.categorie), brut = sansAccents(t.categorie).replace(/ /g, "_");
    if (interne) {
      poser([contre("58")], null, { confiance: carte ? "certaine" : "moyenne", justification: carte ? "Règlement de la carte American Express par la banque : mouvement entre vos comptes, ni produit ni charge." : "Libellé de transfert entre vos propres comptes : ni produit ni charge." });
      continue;
    }
    if (brut === "virement_interne" && analyse?.resultat !== "retrouvee") {
      attente("Catégorie « virement interne » posée dans le rapprochement, mais le libellé ne désigne pas un de vos comptes : à confirmer avant de l'écarter du résultat.", "Virement interne (58) si l'autre compte est bien le vôtre");
      continue;
    }
    if (!sortie) {
      const facture = analyse?.factureId ? facturesParId.get(analyse.factureId) : undefined;
      if (analyse?.resultat === "retrouvee" && facture) {
        pousser(encBanque, facture.id, { date, montant: abs });
        poser([contre("411")], null, { tiers: facture.client_nom?.trim() || analyse.emetteur, piece: facture.numero ?? base.piece, confiance: "certaine", financement: estFactureCpf(facture) ? "CPF" : "Hors CPF", justification: `Encaissement de la facture ${facture.numero ?? ""} — ${analyse.motif} Il solde la créance : ce n'est pas un produit supplémentaire.` });
        continue;
      }
      if (analyse?.resultat === "non_commercial" && /subvention/i.test(analyse.motif)) {
        poser([contre("74")], null, { tiers: analyse.emetteur, confiance: "moyenne", justification: `${analyse.motif} Classé en subvention d'exploitation d'après le libellé de l'organisme payeur ; à confirmer par la notification.` });
        continue;
      }
      if (cat) {
        attente(`Crédit rangé dans la catégorie « ${cat} » du rapprochement : un remboursement ou un avoir se confirme par la pièce, il n'est ni produit ni diminution de charge d'office.`, `Diminution de la charge ${COMPTE_PAR_CATEGORIE[cat].compte} si c'est un remboursement`);
        continue;
      }
      if (analyse?.resultat === "non_commercial") { attente(`${analyse.motif} Ni produit ni facture : la nature exacte (remboursement, apport, indemnité) reste à confirmer par la pièce.`, /apport/i.test(analyse.motif) ? "Compte courant d'associé (455) ou capital" : "Diminution de la charge remboursée, ou produit selon la pièce"); continue; }
      attente(analyse ? `${analyse.resultat === "non_retrouvee" ? "Encaissement commercial sans facture (« facture à faire »)" : "Encaissement dont la facture reste à confirmer"} — ${analyse.motif}` : "Crédit bancaire sans facture ni catégorie : il n'est pas compté en produit.",
        analyse?.resultat === "non_retrouvee" ? "Créer la facture depuis « Virements reçus sans facture associée »" : "Rapprocher à la facture dans « Virements reçus sans facture associée »");
      continue;
    }
    // Sorties.
    const cle = cleLibelle(t.libelle), regle = regles.get(`${cle}|-1`);
    if (regle) { poser([contre(regle.compte)], null, { confiance: "certaine", statut: "Règle validée", justification: `Règle de classement validée par un administrateur pour le libellé « ${cle} » : ${regle.compte} ${libelleCompte(regle.compte)}.` }); continue; }
    const versCompte = (c: string, origine: string, confiance: Confiance, decisions = 0) => {
      const def = COMPTE_PAR_CATEGORIE[c];
      if (c === "materiel" && abs >= SEUIL_IMMOBILISATION_CENTIMES) { materiel.push(id); attente(`Catégorie « matériel » pour ${euros(abs)} : au-delà de 500 €, charge ou immobilisation selon la facture.`, "Immobilisation corporelle (2183) ou petit équipement (6063)"); return; }
      if (c === "impots" && /\bis\b|impot.*societe|acompte is/.test(sansAccents(t.libelle))) {
        poser([contre("444")], null, { confiance: "moyenne", justification: `${origine} Le libellé désigne l'impôt sur les bénéfices : paiement porté au compte de l'État ; la charge d'impôt de l'exercice n'est pas connue.` });
        return;
      }
      if (confiance === "moyenne") { deduits.push(id); montantDeduits += abs; }
      poser([contre(def.compte)], null, { confiance: def.reserve ? "moyenne" : confiance, analogie: confiance === "moyenne" ? { categorie: c, compte: def.compte, decisions, reserve: def.reserve ?? null } : null, justification: `${origine} Compte ${def.compte} ${libelleCompte(def.compte)}${def.reserve ? ` — ${def.reserve}` : ""}. TVA non ventilée : le montant payé est repris en entier.` });
    };
    if (cat) { versCompte(cat, `Catégorie « ${cat} » validée dans le rapprochement bancaire.`, "certaine"); continue; }
    // Catégorie commune sans compte de charge automatique (remboursement client, amende, expert-comptable, paiement CPF) posée dans le rapprochement.
    const manuelle = CLASSEMENT_MANUEL[brut];
    if (manuelle) {
      poser([contre(manuelle.compte)], null, { confiance: "moyenne", justification: `Catégorie « ${brut} » posée dans le rapprochement bancaire. Compte ${manuelle.compte} ${libelleCompte(manuelle.compte)}${manuelle.reserve ? ` — ${manuelle.reserve}` : ""}. TVA non ventilée : le montant payé est repris en entier.` });
      continue;
    }
    const passe = historique.get(`${cle}|-1`);
    const total = passe ? [...passe.values()].reduce((a, b) => a + b, 0) : 0;
    if (passe && passe.size === 1 && total >= 3) { const c = [...passe.keys()][0]; versCompte(c, `Même libellé que ${total} opérations déjà classées « ${c} » dans le rapprochement, sans exception.`, "moyenne", total); continue; }
    const majoritaire = passe ? [...passe.entries()].sort((a, b) => b[1] - a[1])[0][0] : null;
    const indice = INDICES_LIBELLE.find(i => i.motif.test(sansAccents(t.libelle)))?.proposition ?? null;
    attente(brut && !["inconnu", "autre"].includes(brut) ? `Catégorie « ${t.categorie} » : libellé technique de la banque, pas un classement comptable.` : "Sortie bancaire sans catégorie validée : elle n'est pas comptée en charge.",
      majoritaire ? `« ${majoritaire} » (${passe!.get(majoritaire)} décision(s) sur ${total} pour ce libellé)` : indice);
  }
  constat({ cle: "sorties_a_classer", niveau: "rouge", titre: "Sorties bancaires non classées (compte d'attente)", nb: aClasser.length, montant: montantAClasser, consequence: "Ces sorties ne sont dans aucune charge : le résultat est surévalué d'autant, au plus, tant qu'elles ne sont pas classées (certaines sont des immobilisations, des remboursements ou des mouvements de bilan).", ecritureIds: aClasser });
  constat({ cle: "encaissements_a_identifier", niveau: "orange", titre: "Encaissements sans facture certaine (compte d'attente)", nb: aIdentifier.length, montant: montantAIdentifier, consequence: "Ces encaissements ne sont pas comptés en produit. S'ils règlent une vente non facturée, le chiffre d'affaires est minoré ; s'ils règlent une facture existante, la créance client reste ouverte à tort.", ecritureIds: aIdentifier });
  constat({ cle: "classements_deduits", niveau: "orange", titre: "Charges classées par analogie avec vos décisions passées", nb: deduits.length, montant: montantDeduits, consequence: "Comptées en charge d'après le même libellé déjà classé au moins 3 fois sans exception ; à valider par une règle ou à corriger.", ecritureIds: deduits });
  constat({ cle: "categories_en_ecart", niveau: "orange", titre: "Catégorie du rapprochement différente du classement comptable (à revoir)", nb: ecartsCategorie.length, montant: montantEcartsCategorie, consequence: "Le classement validé par un administrateur est compté ; la catégorie affichée dans le rapprochement ne lui correspond pas. Annulez le classement ou corrigez la catégorie : rien n'est tranché d'office.", ecritureIds: ecartsCategorie });
  constat({ cle: "materiel_a_qualifier", niveau: "orange", titre: "Achats de matériel de 500 € et plus à qualifier (charge ou immobilisation)", nb: materiel.length, montant: null, consequence: "Tant que la nature n'est pas choisie, ni charge ni immobilisation n'est comptée.", ecritureIds: materiel });

  // 4. Balance d'ouverture et écritures d'inventaire saisies par un administrateur.
  const pieces = new Map<string, EcritureManuelleEtat[]>();
  for (const l of s.ecrituresManuelles) if (!l.annule_le) pieces.set(l.piece_id, [...(pieces.get(l.piece_id) ?? []), l]);
  for (const [piece, lignes] of pieces) {
    const date = jour(lignes[0].date_ecriture);
    if (!date) continue;
    ajouter({
      id: `manuelle:${piece}`, source: lignes[0].type, dateOperation: date, dateRattachement: date, tiers: "", piece: lignes[0].piece_justificative ?? "",
      libelle: lignes[0].type === "ouverture" ? "Balance d'ouverture" : lignes.map(l => l.libelle).filter((x, i, a) => a.indexOf(x) === i).join(" / "),
      statut: "Saisie par un administrateur", confiance: "certaine", justification: lignes[0].type === "ouverture" ? "Balance d'ouverture saisie par un administrateur." : "Écriture d'inventaire saisie par un administrateur.",
      lignes: lignes.map(l => ({ compte: l.compte, debit: centimes(l.debit), credit: centimes(l.credit) })),
    });
  }

  // 4 bis. Date de paiement ou d'encaissement de chaque facture (affichage seul : aucune ligne comptable n'en dépend).
  const cleNumero = (x: string | null | undefined) => (x ?? "").normalize("NFKC").trim().toUpperCase().replace(/\s+/g, "");
  const cdcParNumero = new Map<string, Versement[]>();
  for (const r of s.reglementsCdc ?? []) if (jour(r.date) && cleNumero(r.numero)) pousser(cdcParNumero, cleNumero(r.numero), { date: jour(r.date)!, montant: r.montant });
  const crmParFacture = new Map<string, Versement[]>();
  for (const p of s.paiementsClients) if (p.facture_id && jour(p.date_paiement) && centimes(p.montant) > 0 && sansAccents(p.moyen_paiement) !== "especes") pousser(crmParFacture, p.facture_id, { date: jour(p.date_paiement)!, montant: centimes(p.montant) });
  const jours = (v: Versement[]) => [...new Set(v.map(x => x.date))].sort();
  const liste = (v: Versement[]) => jours(v).map(fr).join(", ");
  const somme = (v: Versement[]) => v.reduce((t, x) => t + x.montant, 0);
  for (const e of ecritures) {
    if (e.source === "facture" && e.lien) {
      const f = facturesParId.get(e.lien.id), ttc = e.ttc ?? 0;
      if (!f) continue;
      if (ttc <= 0) { e.reglement = { nature: "encaissement", etat: "sans_objet", dates: [], texte: "Avoir : rien à encaisser", reste: null }; continue; }
      const banque = [...(encBanque.get(f.id) ?? []), ...(encEspeces.get(f.id) ?? [])], especes = (encEspeces.get(f.id) ?? []).length > 0;
      const cdc = cdcParNumero.get(cleNumero(f.numero)) ?? [], crm = crmParFacture.get(f.id) ?? [];
      const [preuve, v] = banque.length ? ["banque", banque] as const : cdc.length ? ["cdc", cdc] as const : crm.length ? ["crm", crm] as const : ["aucune", [] as Versement[]] as const;
      const reste = Math.max(0, ttc - somme(v));
      if (preuve === "aucune") {
        const saisie = jour(f.date_paiement);
        e.reglement = saisie ? { nature: "encaissement", etat: "declare", dates: [saisie], texte: `Date de paiement saisie sur la facture : ${fr(saisie)} (encaissement non retrouvé en banque)`, reste: 0 }
          : f.statut === "payee" ? { nature: "encaissement", etat: "sans_date", dates: [], texte: "Marquée payée dans le CRM — date d'encaissement non connue", reste: 0 }
          : { nature: "encaissement", etat: "non_regle", dates: [], texte: "NON ENCAISSÉE à ce jour", reste: ttc };
        continue;
      }
      const origine = preuve === "banque" ? (especes ? "banque et espèces" : "retrouvé en banque") : preuve === "cdc" ? "relevé de la Caisse des Dépôts ; virement non relié en banque" : "paiement enregistré dans le CRM, non retrouvé en banque";
      const autres = preuve === "banque" ? crm.filter(p => !v.some(x => x.date === p.date)) : [];
      e.reglement = reste > 0
        ? { nature: "encaissement", etat: "partiel", dates: jours(v), reste, texte: `ENCAISSÉE EN PARTIE : ${euros(somme(v))} le ${liste(v)} (${origine}) — reste ${euros(reste)} non encaissé${autres.length ? ` ; autre(s) paiement(s) enregistré(s) dans le CRM le ${liste(autres)}, non retrouvé(s) en banque` : ""}` }
        : { nature: "encaissement", etat: preuve === "banque" ? "regle" : "declare", dates: jours(v), reste: 0, texte: `Encaissée le ${liste(v)} (${origine})` };
    } else if (e.source === "fournisseur" && e.id.startsWith("fournisseur:")) {
      const ff = fournisseursParId.get(e.id.slice("fournisseur:".length)), montant = e.ttc ?? 0;
      if (!ff) continue;
      const banque = payBanque.get(ff.id) ?? [], declares = payDeclare.get(ff.id) ?? [], tous = [...banque, ...declares];
      const reste = Math.max(0, montant - somme(tous));
      const detail = [banque.length ? `le ${liste(banque)} (sortie retrouvée en banque)` : "", declares.length ? `paiement déclaré le ${liste(declares)} (non retrouvé en banque)` : ""].filter(Boolean).join(" ; ");
      e.reglement = !tous.length
        ? (ff.statut === "paye" ? { nature: "paiement", etat: "sans_date", dates: [], texte: "Marquée payée — date de paiement non connue", reste: 0 } : { nature: "paiement", etat: "non_regle", dates: [], texte: "NON PAYÉE à ce jour", reste: montant })
        : reste > 0 ? { nature: "paiement", etat: "partiel", dates: jours(tous), reste, texte: `PAYÉE EN PARTIE : ${euros(somme(tous))} ${detail} — reste ${euros(reste)} non payé` }
        : { nature: "paiement", etat: banque.length && !declares.length ? "regle" : "declare", dates: jours(tous), reste: 0, texte: banque.length ? `Payée ${detail}` : `Payée : ${detail}` };
    } else if (e.source === "ouverture" || e.source === "inventaire") {
      e.reglement = { nature: "paiement", etat: "sans_objet", dates: [], texte: "Écriture saisie : pas de paiement", reste: null };
    }
  }

  // 5. Constats sur les sources elles-mêmes.
  const notes = s.notesFrais.filter(n => centimes(n.montant) > 0);
  constat({ cle: "notes_frais_non_comptees", niveau: "orange", titre: "Notes de frais non comptées", nb: notes.length, montant: notes.reduce((t, n) => t + centimes(n.montant), 0), consequence: "Le payeur (société ou dirigeant) n'est pas enregistré : comptées ici, elles pourraient doubler une sortie bancaire déjà présente. À classer via une écriture d'inventaire si elles ont été payées personnellement." });
  const moisAvecOperations = new Set(operations.map(t => `${compteBanque(t.banque)}|${jour(t.date_operation)!.slice(0, 7)}`));
  const relevesSansOperation = s.releves.filter(r => r.mois_annee && !moisAvecOperations.has(`${compteBanque(r.banque)}|${r.mois_annee}`));
  constat({ cle: "releves_non_importes", niveau: "rouge", titre: "Relevés archivés en PDF sans aucune opération importée", nb: relevesSansOperation.length, montant: null, consequence: `Les opérations de ces relevés sont absentes des deux états : ${relevesSansOperation.map(r => `${r.banque} ${r.mois_annee}`).join(", ")}.` });
  const parBanqueMois = new Map<string, { sorties: number; entrees: number; banque: string }>();
  for (const t of mouvements) {
    const k = `${t.banque}|${jour(t.date_operation)!.slice(0, 7)}`, v = parBanqueMois.get(k) ?? { sorties: 0, entrees: 0, banque: t.banque ?? "" };
    if (centimes(t.montant) < 0) v.sorties += 1; else v.entrees += 1;
    parBanqueMois.set(k, v);
  }
  const partiels = [...parBanqueMois.entries()].filter(([, v]) => v.sorties === 0 && compteBanque(v.banque) !== "5123").map(([k]) => k.replace("|", " "));
  constat({ cle: "mois_sans_sortie", niveau: "rouge", titre: "Mois bancaires où seules des entrées sont importées", nb: partiels.length, montant: null, consequence: `Les sorties (charges, paiements) de ces mois manquent : ${partiels.sort().join(", ")}. Les charges de la période sont incomplètes.` });
  constat({ cle: "doublons_import", niveau: "orange", titre: "Lignes bancaires importées plusieurs fois, comptées une seule fois", nb: ecartees, montant: null, consequence: "Information : même référence de la banque, ou même ligne répétée d'un import à l'autre. Aucune opération réelle n'est écartée." });
  constat({ cle: "operations_nulles", niveau: "orange", titre: "Lignes bancaires à 0,00 € ignorées", nb: nulles, montant: 0, consequence: "Sans effet sur les états." });
  return { ecritures, constats, doublonsEcartes: ecartees, operationsNulles: nulles };
}
