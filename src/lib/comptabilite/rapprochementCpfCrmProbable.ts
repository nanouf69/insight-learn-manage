import { nomApprenantAffiche, texteNomApprenant, type FactureCpfControlee } from "./toutesFacturesCpf";
import type { FactureCdcAbsenteCpf } from "./toutesFacturesCpfAnnexes";

/**
 * Indices d'affichage seulement : rapproche, par date et montant, les factures CPF dont le numéro
 * n'est pas retrouvé dans le CRM et les factures CRM Caisse des Dépôts absentes de l'export CPF.
 * N'alimente jamais les constats, les écarts, la conformité ni les paiements.
 */
export type NiveauLienCpfCrm = "Probable" | "Possible" | "À vérifier" | "Sans correspondance";
export interface LienCpfCrm { niveau: NiveauLienCpfCrm; raison: string; cpf: FactureCpfControlee | null; crm: FactureCdcAbsenteCpf | null }
export const ECART_JOURS_MAX_LIEN_CPF = 10;
const ORDRE: NiveauLienCpfCrm[] = ["Probable", "Possible", "À vérifier", "Sans correspondance"];

/** Jour civil (numéro de jour UTC) d'une date AAAA-MM-JJ ou JJ/MM/AAAA ; null si illisible. */
function jour(date: string): number | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? ""); const fr = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(date ?? "");
  const [a, m, j] = iso ? [iso[1], iso[2], iso[3]].map(Number) : fr ? [fr[3], fr[2], fr[1]].map(Number) : [NaN, NaN, NaN];
  const t = Date.UTC(a, m - 1, j); const d = new Date(t);
  return Number.isFinite(t) && d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j ? t / 86400000 : null;
}

export function rapprocherCpfCrmParDateMontant(cpf: FactureCpfControlee[], crm: FactureCdcAbsenteCpf[]): LienCpfCrm[] {
  const C = cpf.map((l) => ({ l, jour: jour(l.dateCpf), centimes: l.reglementCpf === null ? null : Math.round(l.reglementCpf * 100), pris: false }))
    .sort((a, b) => a.l.dateCpf.localeCompare(b.l.dateCpf) || a.l.numeroCpf.localeCompare(b.l.numeroCpf));
  const R = crm.map((l) => ({ l, jour: jour(l.dateFacture), centimes: l.factureCentimes, pris: false }))
    .sort((a, b) => a.l.dateFacture.localeCompare(b.l.dateFacture) || a.l.numeroFacture.localeCompare(b.l.numeroFacture));
  const liens: LienCpfCrm[] = [];
  const lier = (c: typeof C[number], r: typeof R[number], niveau: NiveauLienCpfCrm, raison: string) => { c.pris = r.pris = true; liens.push({ niveau, raison, cpf: c.l, crm: r.l }); };
  // 1. Même date et même montant.
  const groupes = new Map<string, { c: typeof C; r: typeof R }>();
  const groupe = (j: number, m: number) => { const k = `${j}|${m}`; if (!groupes.has(k)) groupes.set(k, { c: [], r: [] }); return groupes.get(k)!; };
  for (const c of C) if (c.jour !== null && c.centimes !== null) groupe(c.jour, c.centimes).c.push(c);
  for (const r of R) if (r.jour !== null) groupe(r.jour, r.centimes).r.push(r);
  for (const g of groupes.values()) {
    if (!g.c.length || !g.r.length) continue;
    if (g.c.length === 1 && g.r.length === 1) lier(g.c[0], g.r[0], "Probable", "Seule facture CRM et seule facture CPF de même date et même montant.");
    else g.c.slice(0, g.r.length).forEach((c, i) => lier(c, g.r[i], "Possible",
      `Même date et même montant : ${g.r.length} facture(s) CRM pour ${g.c.length} facture(s) CPF ce jour-là ; l’ordre exact n’est pas prouvé.`));
  }
  // 2. Même montant, dates proches : les plus petits écarts d'abord.
  const candidats: { ecart: number; c: typeof C[number]; r: typeof R[number] }[] = [];
  for (const c of C) for (const r of R) {
    if (c.pris || r.pris || c.jour === null || r.jour === null || c.centimes !== r.centimes) continue;
    const ecart = Math.abs(c.jour - r.jour);
    if (ecart <= ECART_JOURS_MAX_LIEN_CPF) candidats.push({ ecart, c, r });
  }
  candidats.sort((a, b) => a.ecart - b.ecart || a.c.l.numeroCpf.localeCompare(b.c.l.numeroCpf) || a.r.l.numeroFacture.localeCompare(b.r.l.numeroFacture));
  for (const k of candidats) if (!k.c.pris && !k.r.pris) lier(k.c, k.r, "À vérifier", `Même montant, dates différentes (${k.ecart} jour${k.ecart > 1 ? "s" : ""} d’écart).`);
  for (const c of C) if (!c.pris) liens.push({ niveau: "Sans correspondance", cpf: c.l, crm: null,
    raison: c.centimes === null ? "Montant de règlement CPF non disponible : aucun rapprochement tenté." : c.jour === null ? "Date CPF illisible : aucun rapprochement tenté." : "Aucune facture CRM Caisse des Dépôts de même montant à une date proche." });
  for (const r of R) if (!r.pris) liens.push({ niveau: "Sans correspondance", cpf: null, crm: r.l,
    raison: r.jour === null ? "Date de facture CRM illisible : aucun rapprochement tenté." : "Aucune facture CPF non retrouvée de même montant à une date proche." });
  const date = (l: LienCpfCrm) => l.crm?.dateFacture ?? l.cpf?.dateCpf ?? "";
  return liens.sort((a, b) => ORDRE.indexOf(a.niveau) - ORDRE.indexOf(b.niveau) || date(a).localeCompare(date(b))
    || (a.crm?.numeroFacture ?? "").localeCompare(b.crm?.numeroFacture ?? "") || (a.cpf?.numeroCpf ?? "").localeCompare(b.cpf?.numeroCpf ?? ""));
}

export function compterLiensCpfCrm(liens: LienCpfCrm[]): Record<NiveauLienCpfCrm, number> {
  return Object.fromEntries(ORDRE.map((n) => [n, liens.filter((l) => l.niveau === n).length])) as Record<NiveauLienCpfCrm, number>;
}

/** Tableau d'affichage de TOUTES les factures (CPF affichées + CRM Caisse des Dépôts absentes du CPF), une ligne par facture ou par paire. */
export type NiveauTableauCpfCrm = "Certain" | NiveauLienCpfCrm;
export interface LigneTableauCpfCrm {
  niveau: NiveauTableauCpfCrm; raison: string; eleve: string; destinataire: string;
  crmNumero: string; crmDate: string; crmCentimes: number | null;
  cpfNumero: string; cpfDossier: string; cpfDate: string; cpfReglement: number | null; aCpf: boolean;
}
const ORDRE_TABLEAU: NiveauTableauCpfCrm[] = ["Certain", ...ORDRE];
const eleveCpf = (l: FactureCpfControlee) => texteNomApprenant(l);
const memeNom = (a: string, b: string) => { const n = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/\s+/).filter(Boolean).sort().join(" "); return n(a) === n(b); };
/** Paire liée par date et montant : chaque nom garde sa provenance ; deux noms différents sont affichés tous les deux. */
function elevePaire(cpf: FactureCpfControlee | null, crm: FactureCdcAbsenteCpf | null): string {
  const c = cpf ? nomApprenantAffiche(cpf) : null, r = crm && crm.eleve !== "Non identifié" ? crm.eleve : "";
  if (c?.source && r) return memeNom(c.texte, r) ? r : `${r}\n(facture CRM)\n${c.texte}\n(dossier CPF)`;
  return c?.source ? eleveCpf(cpf!) : r || "Non identifié";
}

export function tableauToutesFacturesCpfCrm(lignes: FactureCpfControlee[], crmAbsentes: FactureCdcAbsenteCpf[]): LigneTableauCpfCrm[] {
  const cpfSeul = (l: FactureCpfControlee) => ({ eleve: eleveCpf(l), destinataire: l.destinataire || "Non renseigné", cpfNumero: l.numeroCpf, cpfDossier: l.dossierCpf, cpfDate: l.dateCpf, cpfReglement: l.reglementCpf, aCpf: true });
  const sansCrm = { crmNumero: "—", crmDate: "—", crmCentimes: null };
  const sortie: LigneTableauCpfCrm[] = [];
  const aRapprocher: FactureCpfControlee[] = [];
  for (const l of lignes) {
    if (l.numeroCrm) sortie.push({ niveau: "Certain", raison: `Même numéro de facture des deux côtés (constat du tableau 01 : ${l.constat}).`, ...cpfSeul(l),
      crmNumero: l.numeroCrm, crmDate: l.dateCrm || "Non renseigné", crmCentimes: l.factureCrm === null ? null : Math.round(l.factureCrm * 100) });
    else if (l.constat === "Facture CRM manquante") aRapprocher.push(l);
    else sortie.push({ niveau: "Sans correspondance", raison: `Constat du tableau 01 : ${l.constat}. Aucun rapprochement par date et montant tenté.`, ...cpfSeul(l), ...sansCrm });
  }
  for (const lien of rapprocherCpfCrmParDateMontant(aRapprocher, crmAbsentes)) {
    const { cpf, crm } = lien;
    sortie.push({
      niveau: lien.niveau, raison: lien.raison,
      eleve: elevePaire(cpf, crm), destinataire: crm?.destinataire || cpf?.destinataire || "Non renseigné",
      crmNumero: crm?.numeroFacture ?? "—", crmDate: crm?.dateFacture ?? "—", crmCentimes: crm ? crm.factureCentimes : null,
      cpfNumero: cpf?.numeroCpf ?? "—", cpfDossier: cpf?.dossierCpf ?? "—", cpfDate: cpf?.dateCpf ?? "—", cpfReglement: cpf?.reglementCpf ?? null, aCpf: !!cpf,
    });
  }
  const date = (l: LigneTableauCpfCrm) => l.crmDate !== "—" && l.crmDate !== "Non renseigné" ? l.crmDate : l.cpfDate;
  return sortie.sort((a, b) => ORDRE_TABLEAU.indexOf(a.niveau) - ORDRE_TABLEAU.indexOf(b.niveau) || date(a).localeCompare(date(b))
    || a.crmNumero.localeCompare(b.crmNumero) || a.cpfNumero.localeCompare(b.cpfNumero));
}
export function compterTableauCpfCrm(t: LigneTableauCpfCrm[]): Record<NiveauTableauCpfCrm, number> {
  return Object.fromEntries(ORDRE_TABLEAU.map((n) => [n, t.filter((l) => l.niveau === n).length])) as Record<NiveauTableauCpfCrm, number>;
}
