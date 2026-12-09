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

export interface AnnexesToutesFacturesCpf {
  periodes: { debut: string; fin: string }[];
  paiementsHorsCpf: ReturnType<typeof paiementsHorsCpf>;
  cdcAbsentes: ReturnType<typeof facturesCdcAbsentesCpf>;
}
export function construireAnnexesCpf(factures: FactureControleCpf[], crmAbsentes: EcartCpf[], periodes: { debut: string; fin: string }[]): AnnexesToutesFacturesCpf {
  return { periodes, paiementsHorsCpf: paiementsHorsCpf(factures, periodes), cdcAbsentes: facturesCdcAbsentesCpf(crmAbsentes, factures) };
}
