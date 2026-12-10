import { perimetreClientCpf } from "./clientFactureCpf";
import type { EcartCpf, FactureControleCpf } from "./controleCpf";
import type { FactureCpfControlee } from "./toutesFacturesCpf";

/** Annexes de bas de PDF du contrôle CPF : lecture seule, centimes entiers, aucune écriture ni constat. */
const centimes = (v: number) => Math.sign(v) * Math.round((Math.abs(v) + Number.EPSILON) * 100);
const nomEleve = (f: { nom?: string | null; prenom?: string | null } | undefined) =>
  f && (f.nom || f.prenom) ? `${f.prenom ?? ""} ${f.nom ?? ""}`.trim() : "Non identifié";

export interface TotauxFacturesCpf {
  nbLignes: number;
  factureCrmCentimes: number; nbFactureCrm: number;
  reglementCpfCentimes: number; nbReglementCpf: number;
}
/** Totaux des lignes affichées ; un montant non disponible n'est jamais compté comme zéro silencieusement (compteurs séparés). */
export function totauxFacturesCpf(lignes: FactureCpfControlee[]): TotauxFacturesCpf {
  const t: TotauxFacturesCpf = { nbLignes: lignes.length, factureCrmCentimes: 0, nbFactureCrm: 0, reglementCpfCentimes: 0, nbReglementCpf: 0 };
  for (const l of lignes) {
    if (l.factureCrm !== null && l.factureCrm !== undefined) { t.factureCrmCentimes += centimes(l.factureCrm); t.nbFactureCrm += 1; }
    if (l.reglementCpf !== null && l.reglementCpf !== undefined) { t.reglementCpfCentimes += centimes(l.reglementCpf); t.nbReglementCpf += 1; }
  }
  return t;
}

export interface PaiementHorsCpf {
  financeur: string; financement: string; eleve: string; numeroFacture: string; dateFacture: string;
  factureCentimes: number; datePaiement: string; paiementCentimes: number; moyen: string; aVerifier: boolean;
}
/**
 * Paiements enregistrés dans le CRM sur des factures dont le client n'est pas la Caisse des Dépôts,
 * datés dans les périodes couvertes. null = paiements non lus (jamais « aucun paiement »).
 */
export function paiementsHorsCpf(factures: FactureControleCpf[], periodes: { debut: string; fin: string }[]): { lignes: PaiementHorsCpf[]; totalCentimes: number } | null {
  if (factures.some((f) => f.paiementsCrm === undefined)) return null;
  const couvert = (d: string) => periodes.some((p) => d >= p.debut && d <= p.fin);
  const lignes: PaiementHorsCpf[] = [];
  for (const f of factures) {
    const perimetre = perimetreClientCpf(f);
    if (perimetre === "cdc" || f.id.startsWith("draft-") || f.statut === "brouillon" || f.statut === "annulee") continue;
    for (const p of f.paiementsCrm ?? []) {
      const date = (p.date ?? "").slice(0, 10);
      if (!date || !couvert(date)) continue;
      lignes.push({
        financeur: f.client_nom || "Non renseigné", financement: f.type_financement || "Non renseigné", eleve: nomEleve(f),
        numeroFacture: f.numero || "Non renseigné", dateFacture: f.date_emission || "Non renseigné",
        factureCentimes: centimes(Number(f.montant_ttc) || 0), datePaiement: date, paiementCentimes: centimes(Number(p.montant) || 0),
        moyen: p.moyen || "Non renseigné", aVerifier: perimetre === "a_verifier",
      });
    }
  }
  lignes.sort((a, b) => a.datePaiement.localeCompare(b.datePaiement) || a.numeroFacture.localeCompare(b.numeroFacture));
  return { lignes, totalCentimes: lignes.reduce((s, l) => s + l.paiementCentimes, 0) };
}

export interface FactureCdcAbsenteCpf {
  numeroFacture: string; dateFacture: string; eleve: string; destinataire: string;
  factureCentimes: number; paiementsCrm: string; regleCrmCentimes: number | null;
}
/** Reprend exactement la liste « Factures CRM absentes du CPF » déjà calculée (mêmes lignes, même total). */
export function facturesCdcAbsentesCpf(crmAbsentes: EcartCpf[], factures: FactureControleCpf[]): { lignes: FactureCdcAbsenteCpf[]; totalCentimes: number; totalRegleCentimes: number | null } {
  const parId = new Map(factures.map((f) => [f.id, f]));
  const lignes = crmAbsentes.map((e) => {
    const f = e.factureId ? parId.get(e.factureId) : undefined;
    const ps = f?.paiementsCrm;
    return {
      numeroFacture: e.numeroCrm || "Non renseigné", dateFacture: e.date || "Non renseigné",
      eleve: e.nomApprenant || e.prenomApprenant ? `${e.prenomApprenant} ${e.nomApprenant}`.trim() : "Non identifié",
      destinataire: e.destinataire || "Non renseigné", factureCentimes: centimes(e.montantFacture ?? 0),
      paiementsCrm: ps === undefined ? "Paiements CRM non lus" : ps.length ? ps.map((p) => `${(p.date ?? "").slice(0, 10)} : ${(centimes(Number(p.montant) || 0) / 100).toFixed(2).replace(".", ",")} EUR (${p.moyen || "moyen non renseigné"})`).join("\n") : "Aucun paiement enregistré",
      regleCrmCentimes: ps === undefined ? null : ps.reduce((s, p) => s + centimes(Number(p.montant) || 0), 0),
    };
  }).sort((a, b) => a.dateFacture.localeCompare(b.dateFacture) || a.numeroFacture.localeCompare(b.numeroFacture));
  return {
    lignes, totalCentimes: lignes.reduce((s, l) => s + l.factureCentimes, 0),
    totalRegleCentimes: lignes.some((l) => l.regleCrmCentimes === null) ? null : lignes.reduce((s, l) => s + (l.regleCrmCentimes ?? 0), 0),
  };
}

export interface TransactionBancaireAnnexe {
  id: string; libelle: string | null; montant: number | string | null; date_operation: string | null;
  banque?: string | null; reference?: string | null; justificatif_id?: string | null;
}
export interface JustificatifFactureAnnexe { id: string; facture_id: string | null }
export interface VirementRecuNonRattache {
  id: string; date: string; banque: string; libelle: string; reference: string;
  montantCentimes: number; rattachement: string;
}
/**
 * Crédits bancaires sans lien explicite justificatif → facture CRM. Les copies d'un même import sont
 * fusionnées selon la règle bancaire existante ; un nom ou un numéro dans le libellé ne crée aucun lien.
 */
export function virementsRecusNonRattaches(
  transactions: TransactionBancaireAnnexe[] | null,
  justificatifs: JustificatifFactureAnnexe[] | null,
  periodes: { debut: string; fin: string }[],
): { lignes: VirementRecuNonRattache[]; totalCentimes: number } | null {
  if (!transactions || !justificatifs) return null;
  const factureParJustificatif = new Map(justificatifs.map((j) => [j.id, j.facture_id]));
  const groupes = new Map<string, TransactionBancaireAnnexe[]>();
  for (const t of transactions) {
    const montantCentimes = centimes(Number(t.montant) || 0), date = (t.date_operation ?? "").slice(0, 10);
    if (montantCentimes <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !periodes.some((p) => date >= p.debut && date <= p.fin)) continue;
    const banque = t.banque?.trim() || "Banque non renseignée", reference = t.reference?.trim() || "";
    const empreinte = JSON.stringify([banque, date, montantCentimes, (t.libelle ?? "").trim().replace(/\s+/g, " ").toUpperCase()]);
    const cle = reference ? `reference:${banque}:${reference}` : `operation:${empreinte}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), t]);
  }
  const lignes: VirementRecuNonRattache[] = [];
  for (const groupe of groupes.values()) {
    const rattache = groupe.some((t) => !!t.justificatif_id && !!factureParJustificatif.get(t.justificatif_id));
    if (rattache) continue;
    const t = groupe[0], avecJustificatif = groupe.some((t) => !!t.justificatif_id);
    lignes.push({
      id: t.id, date: (t.date_operation ?? "").slice(0, 10), banque: t.banque?.trim() || "Non renseignée",
      libelle: t.libelle?.trim() || "Libellé non renseigné", reference: t.reference?.trim() || "Non renseignée",
      montantCentimes: centimes(Number(t.montant) || 0),
      rattachement: avecJustificatif ? "Justificatif présent, sans facture CRM rattachée" : "Aucun justificatif rattaché à une facture CRM",
    });
  }
  lignes.sort((a, b) => a.date.localeCompare(b.date) || a.banque.localeCompare(b.banque) || a.id.localeCompare(b.id));
  return { lignes, totalCentimes: lignes.reduce((s, l) => s + l.montantCentimes, 0) };
}

export interface AnnexesToutesFacturesCpf {
  periodes: { debut: string; fin: string }[];
  paiementsHorsCpf: ReturnType<typeof paiementsHorsCpf>;
  cdcAbsentes: ReturnType<typeof facturesCdcAbsentesCpf>;
  virementsNonRattaches: ReturnType<typeof virementsRecusNonRattaches>;
}
export function construireAnnexesCpf(
  factures: FactureControleCpf[], crmAbsentes: EcartCpf[], periodes: { debut: string; fin: string }[],
  transactions: TransactionBancaireAnnexe[] | null = null, justificatifs: JustificatifFactureAnnexe[] | null = null,
): AnnexesToutesFacturesCpf {
  return {
    periodes, paiementsHorsCpf: paiementsHorsCpf(factures, periodes), cdcAbsentes: facturesCdcAbsentesCpf(crmAbsentes, factures),
    virementsNonRattaches: virementsRecusNonRattaches(transactions, justificatifs, periodes),
  };
}

export interface LigneRecapitulatifTotalCpf {
  libelle: string;
  nombre: string;
  montantCentimes: number | null;
  montantIndisponible?: string;
  explication: string;
}

/** Récapitulatif lecture seule de tous les totaux du PDF CPF, avec leur signification exacte (sans additionner des natures différentes). */
export function recapitulatifTotauxCpf(lignes: FactureCpfControlee[], annexes: AnnexesToutesFacturesCpf | null): LigneRecapitulatifTotalCpf[] {
  const t = totauxFacturesCpf(lignes);
  const resultat: LigneRecapitulatifTotalCpf[] = [
    {
      libelle: "01 · Factures CPF affichées — Montant facturé CRM",
      nombre: `${t.nbFactureCrm} / ${t.nbLignes}`,
      montantCentimes: t.factureCrmCentimes,
      explication: "Somme TTC des factures CRM retrouvées sur les lignes affichées du tableau 01 (les lignes « Non disponible » ne sont pas comptées).",
    },
    {
      libelle: "01 · Factures CPF affichées — Montant règlement CPF",
      nombre: `${t.nbReglementCpf} / ${t.nbLignes}`,
      montantCentimes: t.reglementCpfCentimes,
      explication: "Somme des règlements annoncés par la Caisse des Dépôts (export CPF, FACTURE uniquement) sur les lignes affichées dont le montant est disponible.",
    },
  ];
  if (!annexes) return resultat;
  const periodes = [...new Set(annexes.periodes.map((p) => `${p.debut} au ${p.fin}`))].join(" ; ");
  const hors = annexes.paiementsHorsCpf;
  const abs = annexes.cdcAbsentes;
  const virements = annexes.virementsNonRattaches;
  resultat.push(
    {
      libelle: "02 · Paiements hors CPF enregistrés dans le CRM (il doit y avoir des erreurs)",
      nombre: hors ? `${hors.lignes.length} paiement${hors.lignes.length > 1 ? "s" : ""}` : "Non lu",
      montantCentimes: hors ? hors.totalCentimes : null,
      montantIndisponible: "Non calculable",
      explication: hors
        ? `Paiements saisis dans le CRM sur les périodes couvertes (${periodes}) pour des factures dont le client n’est pas la Caisse des Dépôts (personnel, OPCO, entreprises, etc.).`
        : "Paiements CRM non lus : aucun montant ni aucune absence de paiement n’est supposé.",
    },
    {
      libelle: "03 · Factures Caisse des Dépôts absentes du CPF — Facturé TTC (normalement, factures à ne pas prendre en compte)",
      nombre: `${abs.lignes.length} facture${abs.lignes.length > 1 ? "s" : ""}`,
      montantCentimes: abs.totalCentimes,
      explication: `Total TTC des factures CRM adressées à la Caisse des Dépôts dont le numéro n’apparaît pas dans les FACTURE de l’export CPF (${periodes}), indépendamment des filtres du tableau 01.`,
    },
    {
      libelle: "03 · Factures Caisse des Dépôts absentes du CPF — Réglé CRM (normalement, factures à ne pas prendre en compte)",
      nombre: `${abs.lignes.length} facture${abs.lignes.length > 1 ? "s" : ""}`,
      montantCentimes: abs.totalRegleCentimes,
      montantIndisponible: "Non lu",
      explication: "Part déjà enregistrée comme payée dans le CRM sur ces mêmes factures Caisse des Dépôts non retrouvées dans l’export CPF.",
    },
    {
      libelle: "04 · Virements reçus non rattachés aux factures du CRM",
      nombre: virements ? `${virements.lignes.length} virement${virements.lignes.length > 1 ? "s" : ""}` : "Non lu",
      montantCentimes: virements ? virements.totalCentimes : null,
      montantIndisponible: "Non calculable",
      explication: virements
        ? `Crédits bancaires reçus sur les périodes couvertes (${periodes}) sans justificatif explicitement relié à une facture CRM (doublons d’import fusionnés ; ne signifie pas que les factures sont impayées).`
        : "Virements ou liens justificatifs non lus : aucune absence de rattachement n’est supposée.",
    },
  );
  return resultat;
}
