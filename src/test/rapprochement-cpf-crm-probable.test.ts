import { describe, expect, it } from "vitest";
import jsPDF from "jspdf";
import { writeFileSync } from "node:fs";
import { compterLiensCpfCrm, compterTableauCpfCrm, rapprocherCpfCrmParDateMontant, tableauToutesFacturesCpfCrm } from "@/lib/comptabilite/rapprochementCpfCrmProbable";
import type { FactureCpfControlee } from "@/lib/comptabilite/toutesFacturesCpf";
import type { FactureCdcAbsenteCpf } from "@/lib/comptabilite/toutesFacturesCpfAnnexes";
import { telechargerToutesFacturesCpfPdf } from "@/lib/comptabilite/toutesFacturesCpfPdf";

const cpf = (numeroCpf: string, dateCpf: string, reglementCpf: number | null): FactureCpfControlee => ({
  cle: numeroCpf, numeroCpf, numeroCrm: "", dossierCpf: `D-${numeroCpf}`, dossierCrm: "", destinataire: null, nom: "", prenom: "", apprenantId: null, factureId: null,
  dateCpf, datesCpf: [dateCpf], dateCrm: "", dateReglementCpf: "", dateReglementCrm: "", reglementCpf, factureCpf: null, factureCrm: null, reglementCrm: null,
  statutReglement: "Versé", statutsReglement: ["Versé"], controle: "N", constat: "Facture CRM manquante", motifs: [], observations: 1, repetitions: 0, comparaisons: [],
});
const crm = (numeroFacture: string, dateFacture: string, euros: number): FactureCdcAbsenteCpf => ({
  numeroFacture, dateFacture, eleve: "Élève fictif", destinataire: "Caisse des Dépôts et Consignations", factureCentimes: Math.round(euros * 100), paiementsCrm: "Aucun paiement enregistré", regleCrmCentimes: 0,
});
const C = [cpf("P1", "2026-06-22", 74.95), cpf("G1", "2026-06-16", 1499), cpf("G2", "2026-06-16", 1499), cpf("V1", "2026-06-30", 1500), cpf("S1", "2026-10-19", 1499), cpf("N1", "2026-06-22", null), cpf("L1", "2026-07-27", 1299)];
const R = [crm("A1", "2026-06-22", 74.95), crm("B1", "2026-06-16", 1499), crm("B2", "2026-06-16", 1499), crm("B3", "2026-06-16", 1499), crm("E1", "2026-06-26", 1500), crm("T1", "2026-07-16", 1299), crm("X1", "date ?", 1499)];

describe("rapprochement indicatif CPF / CRM par date et montant", () => {
  const liens = rapprocherCpfCrmParDateMontant(C, R);
  const de = (n: string) => liens.find((l) => l.cpf?.numeroCpf === n)!;
  it("ne dit « Probable » que pour une seule facture de chaque côté à la même date et au même montant", () => {
    expect([de("P1").niveau, de("P1").crm?.numeroFacture]).toEqual(["Probable", "A1"]);
  });
  it("classe « Possible » les factures identiques le même jour, sans lier plus que le nombre disponible", () => {
    expect(de("G1").niveau).toBe("Possible"); expect(de("G2").niveau).toBe("Possible");
    expect(liens.filter((l) => l.crm && ["B1", "B2", "B3"].includes(l.crm.numeroFacture) && l.cpf).length).toBe(2);
  });
  it("classe « À vérifier » un même montant à 10 jours au plus, et rien au-delà", () => {
    expect([de("V1").niveau, de("V1").crm?.numeroFacture]).toEqual(["À vérifier", "E1"]);
    expect(de("L1").niveau).toBe("Sans correspondance"); // 11 jours d'écart
  });
  it("ne rapproche jamais un montant absent ou une date illisible, et n'utilise chaque facture qu'une fois", () => {
    expect(de("N1").niveau).toBe("Sans correspondance"); expect(de("S1").niveau).toBe("Sans correspondance");
    expect(liens.find((l) => l.crm?.numeroFacture === "X1")?.cpf).toBeNull();
    expect(liens.filter((l) => l.cpf).length).toBe(C.length); expect(liens.filter((l) => l.crm).length).toBe(R.length);
    expect(compterLiensCpfCrm(liens)).toEqual({ Probable: 1, Possible: 2, "À vérifier": 1, "Sans correspondance": 3 + 3 });
  });
  it("affiche toutes les factures avec élève, date et destinataire, y compris celles au même numéro", () => {
    const trouvee: FactureCpfControlee = { ...cpf("OK1", "2026-06-10", 1499), numeroCrm: "OK1", dateCrm: "2026-06-10", factureCrm: 1499, constat: "Conforme" as FactureCpfControlee["constat"], nom: "Martin", prenom: "Léa", destinataire: "Caisse des Dépôts et Consignations" };
    const ambigue: FactureCpfControlee = { ...cpf("AMB", "2026-06-11", 10), constat: "À vérifier" as FactureCpfControlee["constat"] };
    const t = tableauToutesFacturesCpfCrm([...C, trouvee, ambigue], R);
    expect(t.filter((l) => l.aCpf).length).toBe(C.length + 2);
    expect(t.filter((l) => l.crmNumero !== "—").length).toBe(R.length + 1);
    expect(t[0]).toMatchObject({ niveau: "Certain", eleve: "Léa Martin", destinataire: "Caisse des Dépôts et Consignations", crmNumero: "OK1", crmDate: "2026-06-10", crmCentimes: 149900, cpfNumero: "OK1" });
    expect(t.find((l) => l.cpfNumero === "AMB")).toMatchObject({ niveau: "Sans correspondance", crmNumero: "—" });
    expect(t.find((l) => l.cpfNumero === "P1")).toMatchObject({ niveau: "Probable", eleve: "Élève fictif", destinataire: "Caisse des Dépôts et Consignations" });
    expect(t.find((l) => l.cpfNumero === "S1")).toMatchObject({ eleve: "Non identifié", destinataire: "Non renseigné" });
    expect(compterTableauCpfCrm(t)).toEqual({ Certain: 1, Probable: 1, Possible: 2, "À vérifier": 1, "Sans correspondance": 7 });
  });
  it("ne modifie aucune ligne source et s'imprime dans le PDF", () => {
    const avant = JSON.stringify([C, R]);
    let pdf: ArrayBuffer | null = null;
    const api = jsPDF.API as unknown as { save?: unknown }; const origine = api.save;
    api.save = function (this: jsPDF) { pdf = this.output("arraybuffer"); return this; };
    telechargerToutesFacturesCpfPdf(C, { constat: "", statut: "", debut: "", fin: "" }, { periodes: [{ debut: "2026-01-01", fin: "2026-11-30" }], paiementsHorsCpf: null, cdcAbsentes: { lignes: R, totalCentimes: 0, totalRegleCentimes: 0 }, virementsNonRattaches: null });
    api.save = origine;
    expect(pdf).not.toBeNull();
    if (process.env.PDF_SORTIE) writeFileSync(process.env.PDF_SORTIE, Buffer.from(pdf!));
    expect(JSON.stringify([C, R])).toBe(avant);
  });
});
