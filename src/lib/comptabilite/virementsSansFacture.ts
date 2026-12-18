/**
 * Vue d'ensemble : « Virements reçus sans facture associée ».
 * Calcul pur, en centimes entiers, lecture seule : tous les crédits importés sont classés, rien n'est écrit.
 * Une facture n'est déclarée « non retrouvée » qu'après recherche par n° de facture, n° de dossier, nom/prénom,
 * raison sociale, paiement enregistré, montant et dates. Un montant seul ou un nom ambigu ne rapproche jamais :
 * il donne des candidats « à vérifier ». Une facture rejetée, à la corbeille ou absente du CRM mais connue de la
 * Caisse des Dépôts ne prouve pas une absence de facture : elle est signalée « à vérifier ».
 */
import { suppressionsActives, type TraceCorbeilleFacture } from "./corbeilleFactures";
import { analyserCreditsHorsCpf, identitesFactures, mots, type SourcesHorsCpf } from "./datesBanqueHorsCpf";
import {
  centimes, dedoublonnerTransactions, estFactureCpf, estVirementInterne, sansAccents,
  type FactureTableau, type TransactionTableau,
} from "./tableauBordComptable";

export type ResultatVirement = "retrouvee" | "a_verifier" | "non_retrouvee" | "non_commercial";
export const LIBELLES_RESULTAT: Record<ResultatVirement, string> = {
  retrouvee: "Facture retrouvée", a_verifier: "Rapprochement à vérifier",
  non_retrouvee: "FACTURE À FAIRE", non_commercial: "Virement non commercial",
};
export interface CandidatFacture {
  factureId: string; numero: string; date: string | null; client: string; montant: number; etat: string; raison: string;
}
export interface VirementAnalyse {
  /** Identifiant de l'opération bancaire retenue ; ids = toutes les copies identiques importées. */
  id: string; ids: string[];
  date: string; annee: number; montant: number; banque: string; emetteur: string; libelle: string; references: string[];
  resultat: ResultatVirement; motif: string; candidats: CandidatFacture[];
  /** Rapprochement manuel actif (annulable) ; null sinon. */
  lienManuelId: string | null;
  /** Seul apprenant du CRM nommé exactement (nom et prénom) par le libellé d'un virement « facture à faire » ; null sinon. */
  apprenant: { id: string; nom: string } | null;
}
export type TransactionVirement = TransactionTableau & { id: string; categorie?: string | null; fournisseur_client?: string | null };
export type FactureVirement = FactureTableau & { numero_dossier_cpf?: string | null };
export interface LienManuelVirement { id: string; transaction_id: string; facture_id: string; cree_le: string | null; annule_le: string | null; note?: string | null }
export interface SourcesVirements extends SourcesHorsCpf {
  factures: FactureVirement[]; transactions: TransactionVirement[];
  justificatifs: { id: string; facture_id: string | null }[]; traces: TraceCorbeilleFacture[];
  lignesCdc: { dossier: string; numero: string; type: string; statut?: string }[];
  dossiersCpf?: { numero_dossier: string; nom: string | null; prenom: string | null }[];
  liens: LienManuelVirement[];
}

const jour = (d: string | null | undefined) => (d && d.length >= 10 ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "date inconnue");
const euros = (c: number) => `${(c / 100).toFixed(2).replace(".", ",")} €`;
const cle = (s: string | null | undefined) => (s ?? "").normalize("NFKC").trim().toUpperCase().replace(/\s+/g, "");
const ecartJours = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);
const cleCopie = (t: TransactionTableau) => `${(t.date_operation ?? "").slice(0, 10)}|${centimes(t.montant)}|${sansAccents(t.libelle)}|${sansAccents(t.banque)}`;

/** Distance d'édition (inversion de deux lettres voisines = 1), arrêtée dès qu'elle dépasse 1. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

/** Nature d'un crédit qui n'est pas une vente : jamais rapproché à une facture d'office. */
export function natureNonCommerciale(t: TransactionVirement): string | null {
  const l = sansAccents(t.libelle);
  if (sansAccents(t.banque).includes("american express")) return "Règlement de la carte American Express (mouvement entre vos comptes)";
  const virementCpf = /(?:^|\s)CPF\s+\d{6,}/i.test(t.libelle ?? "");
  if (estVirementInterne(t.libelle) || (!virementCpf && sansAccents(t.categorie) === "virement_interne")) return "Transfert interne entre vos comptes";
  if (/\b(refund|rembours\w*|rembourst)\b/.test(l)) return /\bcpf\b/.test(l) ? "Remboursement reçu du fonds CPF" : "Remboursement reçu d'un fournisseur";
  if (/\baxa\b/.test(l)) return "Versement de l'assureur (indemnité ou remboursement)";
  if (/aide unique apprenti|ministere du travail|\bauea\b|asp agence comptable/.test(l)) return "Aide publique à l'apprentissage (subvention)";
  if (/\bapport\b|compte courant d.associe/.test(l)) return "Apport";
  return null;
}

/** Émetteur lu dans le libellé bancaire ; « Non indiqué » quand le libellé ne le donne pas. */
export function emetteurVirement(t: TransactionVirement): string {
  const brut = (t.libelle ?? "").replace(/\s+/g, " ").trim();
  if (/(?:^|\s)CPF\s+\d{6,}/i.test(brut) || /\/FRM CPF\b/i.test(brut)) return "Caisse des Dépôts (CPF)";
  const motifs = [
    /\/FRM\s+(.+?)\s*(?:\/EID|\/RNF|$)/i, /VIR(?:EMENT)?\s+(?:SEPA\s+|SCT\s+)?(?:INST\s+)?RECU\s+(.+?)(?:\s+-\s+|$)/i,
    /^Payment from\s+(.+)$/i, /^Virement de\s+(.+)$/i, /^VIR(?:EMENT)?\.?\s+DE\s+(.+)$/i, /^Virt de\s+(.+)$/i, /^Refund from\s+(.+)$/i,
  ];
  for (const m of motifs) {
    const r = m.exec(brut);
    if (r?.[1]?.trim()) return r[1].trim();
  }
  return t.fournisseur_client?.trim() ? `${t.fournisseur_client.trim()} (saisi dans le rapprochement)` : "Non indiqué dans le libellé";
}

function referencesVirement(t: TransactionVirement): string[] {
  const refs = new Set<string>();
  if (t.reference?.trim()) refs.add(`Réf. banque ${t.reference.trim()}`);
  const l = t.libelle ?? "";
  const cpf = /(?:^|\s)CPF\s+(\d{6,})(?:\s+(\S+))?\s*$/i.exec(l.trim());
  if (cpf) { refs.add(`Dossier ${cpf[1]}`); if (cpf[2]) refs.add(/^acompte/i.test(cpf[2]) ? "Acompte" : `Facture ${cpf[2]}`); }
  const eid = /\/EID\s+(\S+)/i.exec(l);
  if (eid && !/^NOTPROVIDED$/i.test(eid[1])) refs.add(`EID ${eid[1]}`);
  for (const n of l.match(/\b[A-Z]{0,3}\d{8,11}\b/g) ?? []) if (!cpf) refs.add(`N° ${n}`);
  return [...refs];
}

export function analyserVirements(s: SourcesVirements): VirementAnalyse[] {
  const corbeille = new Set(suppressionsActives(s.traces).map(t => t.facture_id));
  const etat = (f: FactureTableau) =>
    corbeille.has(f.id) ? "à la corbeille" : f.statut === "brouillon" ? "brouillon" : f.statut === "annulee" ? "annulée" : "active";
  const active = (f: FactureTableau) => etat(f) === "active";
  const parId = new Map(s.factures.map(f => [f.id, f]));
  const candidat = (f: FactureTableau, raison: string): CandidatFacture => ({
    factureId: f.id, numero: f.numero?.trim() || "—", date: f.date_emission, client: f.client_nom?.trim() || "—",
    montant: centimes(f.montant_ttc), etat: etat(f), raison,
  });

  const credits = s.transactions.filter(t => centimes(t.montant) > 0 && /^\d{4}-\d{2}-\d{2}/.test(t.date_operation ?? ""));
  const copies = new Map<string, string[]>();
  for (const t of credits) copies.set(cleCopie(t), [...(copies.get(cleCopie(t)) ?? []), t.id]);
  const uniques = dedoublonnerTransactions(credits);
  const parTransaction = new Map(s.transactions.map(t => [t.id, t]));
  const liens = new Map<string, LienManuelVirement>();
  for (const l of s.liens) {
    const t = parTransaction.get(l.transaction_id);
    if (!l.annule_le && t) liens.set(cleCopie(t), l);
  }
  const justifs = new Map(s.justificatifs.map(j => [j.id, j.facture_id]));

  // Factures CPF : par numéro exact et par dossier (dossier de la facture ou ligne du relevé Caisse des Dépôts).
  const cpfParNumero = new Map<string, FactureVirement[]>();
  const cpfParDossier = new Map<string, Set<string>>();
  const lierDossier = (dossier: string | null | undefined, id: string) => {
    for (const d of (dossier ?? "").split(/[\s/,;|+]+/).map(cle)) if (/^\d{6,}$/.test(d)) cpfParDossier.set(d, (cpfParDossier.get(d) ?? new Set()).add(id));
  };
  for (const f of s.factures.filter(estFactureCpf)) {
    const k = cle(f.numero);
    if (k) cpfParNumero.set(k, [...(cpfParNumero.get(k) ?? []), f]);
    lierDossier(f.numero_dossier_cpf, f.id);
  }
  const cdcParDossier = new Map<string, SourcesVirements["lignesCdc"]>();
  const cdcParNumero = new Map<string, SourcesVirements["lignesCdc"]>();
  for (const l of s.lignesCdc) {
    cdcParDossier.set(cle(l.dossier), [...(cdcParDossier.get(cle(l.dossier)) ?? []), l]);
    cdcParNumero.set(cle(l.numero), [...(cdcParNumero.get(cle(l.numero)) ?? []), l]);
    if (l.type.trim().toUpperCase() === "AVANCE") continue;
    for (const f of cpfParNumero.get(cle(l.numero)) ?? []) lierDossier(l.dossier, f.id);
  }
  const elevesDossier = new Map((s.dossiersCpf ?? []).map(d => [cle(d.numero_dossier), [d.nom, d.prenom].filter(Boolean).join(" ").trim()]));
  const lignesCdcTexte = (lignes: SourcesVirements["lignesCdc"]) =>
    [...new Set(lignes.map(l => `${l.type.trim().toLowerCase()} n° ${l.numero.trim()}${l.statut ? ` (${l.statut.trim()})` : ""}`))].join(", ");

  const horsCpf = new Map(analyserCreditsHorsCpf(s.factures, uniques, s.justificatifs, s).map(a => [a.transaction.id, a]));
  const tousNoms = identitesFactures(s.factures, s);
  const activesHorsCpf = s.factures.filter(f => !estFactureCpf(f) && active(f) && centimes(f.montant_ttc) > 0);
  const PREUVES = {
    numero: "Le libellé du virement porte le n° de la facture.",
    paiement: "Même date et même montant qu'un paiement enregistré sur la facture.",
    nom: "Le libellé porte le nom de l'apprenant ou du client d'une seule facture, sans dépasser son montant.",
  } as const;

  const classer = (t: TransactionVirement): Pick<VirementAnalyse, "resultat" | "motif" | "candidats" | "lienManuelId"> & { apprenant?: VirementAnalyse["apprenant"] } => {
    const date = t.date_operation!.slice(0, 10), montant = centimes(t.montant);
    const trouve = (f: FactureTableau, motif: string, lienManuelId: string | null = null) =>
      ({ resultat: "retrouvee" as const, motif, candidats: [candidat(f, motif)], lienManuelId });
    const aVerifier = (motif: string, candidats: CandidatFacture[]) => ({ resultat: "a_verifier" as const, motif, candidats, lienManuelId: null });
    const absent = (motif: string) => ({ resultat: "non_retrouvee" as const, motif, candidats: [], lienManuelId: null });

    const lien = liens.get(cleCopie(t));
    const factureLien = lien ? parId.get(lien.facture_id) : undefined;
    // Entièrement rapproché seulement si la facture couvre le montant reçu ; sinon le reste demeure à vérifier.
    if (lien && factureLien && centimes(factureLien.montant_ttc) < montant) return {
      resultat: "a_verifier", lienManuelId: lien.id, candidats: [candidat(factureLien, "rapprochement manuel partiel")],
      motif: `Rapprochement manuel partiel du ${jour(lien.cree_le)} : la facture couvre ${euros(centimes(factureLien.montant_ttc))} sur ${euros(montant)} reçus ; ${euros(montant - centimes(factureLien.montant_ttc))} restent sans facture.`,
    };
    if (lien && factureLien) return trouve(factureLien, `Rapprochement manuel du ${jour(lien.cree_le)}${lien.note ? ` — ${lien.note}` : ""}.`, lien.id);
    const parJustificatif = t.justificatif_id ? parId.get(justifs.get(t.justificatif_id) ?? "") : undefined;
    if (parJustificatif) return trouve(parJustificatif, "Justificatif rattaché à cette facture dans le rapprochement bancaire.");
    const nature = natureNonCommerciale(t);
    if (nature) return { resultat: "non_commercial", motif: `${nature}.`, candidats: [], lienManuelId: null };

    const cpf = /(?:^|\s)CPF\s+(\d{6,})(?:\s+(\S+))?\s*$/i.exec((t.libelle ?? "").trim());
    if (cpf) {
      const dossier = cle(cpf[1]), acompte = /^acompte/i.test(cpf[2] ?? ""), numero = cpf[2] && !acompte ? cle(cpf[2]) : "";
      if (numero) {
        const toutes = cpfParNumero.get(numero) ?? [], actives = toutes.filter(active);
        if (actives.length === 1) return trouve(actives[0], "Le libellé du virement CPF porte le n° exact de la facture.");
        if (actives.length > 1) return aVerifier(`Plusieurs factures portent le n° ${cpf[2]}.`, actives.map(f => candidat(f, "même n° de facture")));
        if (toutes.length) return aVerifier(`La facture n° ${cpf[2]} existe mais elle est ${etat(toutes[0])}.`, toutes.map(f => candidat(f, "n° de facture du libellé")));
        const cdc = cdcParNumero.get(numero) ?? [];
        if (cdc.length) return aVerifier(
          `La facture n° ${cpf[2]} figure dans le relevé de la Caisse des Dépôts (${lignesCdcTexte(cdc)}) mais pas dans le CRM.`, []);
      }
      const ids = [...(cpfParDossier.get(dossier) ?? [])].map(id => parId.get(id)!).filter(Boolean);
      const actives = ids.filter(active);
      const nomEleve = elevesDossier.get(dossier);
      const suffixe = nomEleve ? ` (dossier de ${nomEleve})` : "";
      if (actives.length === 1 && !numero) {
        return trouve(actives[0], acompte ? `Acompte CPF : le dossier ${cpf[1]} correspond à une seule facture.` : `Virement CPF au n° de dossier ${cpf[1]}, qui correspond à une seule facture.`);
      }
      if (actives.length) return aVerifier(
        numero ? `Le n° ${cpf[2]} du libellé est inconnu ; le dossier ${cpf[1]}${suffixe} a ${actives.length} facture(s).`
          : `Le dossier ${cpf[1]}${suffixe} correspond à plusieurs factures.`,
        actives.map(f => candidat(f, "même dossier CPF")));
      if (ids.length) return aVerifier(`Le dossier ${cpf[1]}${suffixe} n'a qu'une facture ${etat(ids[0])}.`, ids.map(f => candidat(f, "même dossier CPF")));
      const cdc = cdcParDossier.get(dossier) ?? [];
      if (cdc.length && cdc.every(l => l.type.trim().toUpperCase() === "AVANCE")) return aVerifier(
        `Acompte connu de la Caisse des Dépôts pour le dossier ${cpf[1]}${suffixe} ; la facture finale de ce dossier n'est pas (ou pas encore) dans le CRM.`, []);
      if (cdc.length) return aVerifier(
        `Le dossier ${cpf[1]}${suffixe} figure dans le relevé de la Caisse des Dépôts (${lignesCdcTexte(cdc)}) mais aucune facture du CRM ne lui correspond.`, []);
      return absent(`Recherché par n° de facture, n° de dossier ${cpf[1]} et relevés de la Caisse des Dépôts : aucune facture ni ligne de relevé${suffixe}.`);
    }

    const a = horsCpf.get(t.id);
    if (a?.factureId && a.preuve && parId.has(a.factureId)) return trouve(parId.get(a.factureId)!, PREUVES[a.preuve]);

    // Candidats, jamais rapprochés d'office.
    const candidats = new Map<string, CandidatFacture>();
    const ajouter = (f: FactureTableau | undefined, raison: string) => { if (f && !candidats.has(f.id)) candidats.set(f.id, candidat(f, raison)); };
    for (const id of a?.candidats ?? []) ajouter(parId.get(id), "désignée par le libellé");
    const libelle = new Set(mots(t.libelle));
    for (const f of s.factures) if (tousNoms.nomme(f.id, libelle)) ajouter(f, estFactureCpf(f) ? "nom dans le libellé (facture CPF)" : "nom dans le libellé");
    const parNom = [...candidats.values()];
    for (const p of s.paiements) {
      const d = (p.date_paiement ?? "").slice(0, 10);
      if (p.facture_id && centimes(p.montant) === montant && /^\d{4}-\d{2}-\d{2}$/.test(d) && Math.abs(ecartJours(d, date)) <= 7) {
        ajouter(parId.get(p.facture_id), `paiement de ${euros(montant)} enregistré le ${jour(d)}`);
      }
    }
    // Apprenants du CRM nommés par le libellé (nom et prénom), y compris avec une faute de frappe sur le nom.
    const nommes: string[] = [];
    const exacts = new Map<string, string>();
    for (const ap of s.apprenants ?? []) {
      const nom = mots(ap.nom), prenom = mots(ap.prenom);
      if (!nom.some(m => m.length >= 4) || !prenom.length || !prenom.every(m => libelle.has(m))) continue;
      const exact = nom.every(m => libelle.has(m));
      const proche = !exact && nom.every(m => libelle.has(m) || (m.length >= 6 && [...libelle].some(l => distance(l, m) === 1)));
      if (!exact && !proche) continue;
      if (exact) exacts.set(ap.id, [ap.prenom, ap.nom].filter(Boolean).join(" "));
      nommes.push(`${[ap.nom, ap.prenom].filter(Boolean).join(" ")}${proche ? " (orthographe différente)" : ""}`);
      for (const f of s.factures) if (f.apprenant_id === ap.id) ajouter(f, proche ? "apprenant au nom proche (orthographe différente)" : "facture de cet apprenant");
    }
    const mentionApprenant = nommes.length ? ` Apprenant du CRM correspondant : ${[...new Set(nommes)].slice(0, 3).join(", ")}.` : "";
    if (candidats.size) {
      const groupe = parNom.length > 1 && parNom.reduce((x, c) => x + c.montant, 0) === montant;
      const motif = groupe ? "Virement groupé possible : le total des factures à ce nom est égal au montant reçu."
        : a?.motif ?? (parNom.length ? "Un nom du libellé correspond à une ou plusieurs factures, sans preuve suffisante pour rapprocher seul."
          : nommes.length ? "L'apprenant nommé par le libellé a une ou plusieurs factures, sans preuve suffisante pour rapprocher seul."
          : "Un paiement de même montant est enregistré à une date proche, sans autre preuve.");
      return aVerifier(motif, [...candidats.values()].slice(0, 12));
    }
    const memeMontant = activesHorsCpf.filter(f => centimes(f.montant_ttc) === montant && f.date_emission && Math.abs(ecartJours(date, f.date_emission.slice(0, 10))) <= 120);
    if (memeMontant.length > 0 && memeMontant.length <= 3) {
      return aVerifier("Aucun nom ni numéro ne désigne une facture ; seules des factures de même montant existent (un montant seul ne prouve rien).",
        memeMontant.map(f => candidat(f, "même montant, date proche")));
    }
    const seul = exacts.size === 1 ? [...exacts.entries()][0] : null;
    return { apprenant: seul ? { id: seul[0], nom: seul[1] } : null, ...absent(`Recherché par n° de facture, n° de dossier, nom/prénom, raison sociale, paiement enregistré, montant et date : aucune facture désignée${memeMontant.length ? ` (${memeMontant.length} factures de même montant sur la période, aucune identifiable)` : ""}.${nommes.length ? `${mentionApprenant} Aucune facture à son nom.` : ""}`) };
  };

  return uniques.map(t => ({
    id: t.id, ids: copies.get(cleCopie(t)) ?? [t.id], date: t.date_operation!.slice(0, 10), annee: Number(t.date_operation!.slice(0, 4)),
    montant: centimes(t.montant), banque: t.banque?.trim() || "—", emetteur: emetteurVirement(t), libelle: (t.libelle ?? "").trim() || "—",
    references: referencesVirement(t), apprenant: null, ...classer(t),
  })).sort((a, b) => b.date.localeCompare(a.date) || b.montant - a.montant || a.id.localeCompare(b.id));
}

export type FiltreResultat = "sans_facture" | "tous" | ResultatVirement;
/** « Facture à faire » : encaissement commercial dont l'absence de facture est confirmée après toutes les recherches. Jamais les cas ambigus. */
export const estFactureAFaire = (v: VirementAnalyse) => v.resultat === "non_retrouvee";
export const estSansFacture = (v: VirementAnalyse) => v.resultat === "a_verifier" || v.resultat === "non_retrouvee";
export function filtrerVirements(lignes: VirementAnalyse[], annee: number | null, filtre: FiltreResultat): VirementAnalyse[] {
  return lignes.filter(v => (annee === null || v.annee === annee)
    && (filtre === "tous" || (filtre === "sans_facture" ? estSansFacture(v) : v.resultat === filtre)));
}
export function resumerVirements(lignes: VirementAnalyse[]): Record<ResultatVirement | "total", { nb: number; montant: number }> {
  const r = { retrouvee: { nb: 0, montant: 0 }, a_verifier: { nb: 0, montant: 0 }, non_retrouvee: { nb: 0, montant: 0 }, non_commercial: { nb: 0, montant: 0 }, total: { nb: 0, montant: 0 } };
  for (const v of lignes) { r[v.resultat].nb += 1; r[v.resultat].montant += v.montant; r.total.nb += 1; r.total.montant += v.montant; }
  return r;
}
/** Lignes de l'export Excel : une par virement, montants en euros. */
export function lignesExportVirements(lignes: VirementAnalyse[]): Record<string, string | number>[] {
  return lignes.map(v => ({
    "Date": jour(v.date), "Montant (€)": v.montant / 100, "Banque": v.banque, "Émetteur": v.emetteur, "Libellé complet": v.libelle,
    "Références": v.references.join(" · "), "Résultat": LIBELLES_RESULTAT[v.resultat], "Motif de la recherche": v.motif,
    "Factures (retrouvée ou candidates)": v.candidats.map(c => `${c.numero} — ${c.client} — ${euros(c.montant)} — ${jour(c.date)}${c.etat !== "active" ? ` — ${c.etat}` : ""} (${c.raison})`).join("\n"),
    "Copies importées": v.ids.length,
  }));
}
