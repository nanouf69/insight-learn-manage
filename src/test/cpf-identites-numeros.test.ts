import { describe, expect, it } from "vitest";
import Papa from "papaparse";
import { COLONNES_CPF, SIRET_CRM, comparerCpf, lireReglementsCpf, exporterEcartsCpf, type FactureControleCpf, type ArchiveCpf } from "@/lib/comptabilite/controleCpf";
import { detaillerFacturationCpf, exporterDetailsFacturationCpf } from "@/lib/comptabilite/ecartsFacturationCpf";
const f: FactureControleCpf = { id: "facture", numero: "00 AB-01", client_nom: "Caisse des Dépôts et Consignations", apprenant_id: "eleve", nom: "TEST", prenom: "Alice", date_emission: "2026-05-15", montant_ttc: 100, type_financement: null, siretEmetteur: SIRET_CRM };
const a: ArchiveCpf = { id: "export", societe: "TEST", siret: SIRET_CRM, periode_debut: "2026-01-01", periode_fin: "2026-11-30", nom_fichier: "test.csv", csv_original: COLONNES_CPF.join(";") + '\n"0045";"00ab-01";FACTURE;15/05/2026;100;Versé;16/05/2026;N' };
const compare = (fs = [f], ar = a) => comparerCpf(fs, [ar], 2026, SIRET_CRM);
const detail = (fs = [f], ar = a) => detaillerFacturationCpf(fs, [ar], 2026, SIRET_CRM);
describe("identités et numéros distincts CPF / CRM", () => {
  it("les trois listes conservent séparément les numéros originaux sans conversion numérique", () => {
    const r = compare([{ ...f, numero: "0000007" }]);
    expect(r.crmAbsentes[0]).toMatchObject({ numeroCrm: "0000007", numeroCpf: "", dossier: "" });
    expect(r.cpfAbsentes[0]).toMatchObject({ numeroCrm: "", numeroCpf: "00ab-01", dossier: "0045" });
    expect(detail().details[0]).toMatchObject({ numeroCrm: "00 AB-01", numeroCpf: "00ab-01", dossierCpf: "0045" });
  });
  it("préserve même les espaces originaux du numéro export et du dossier", () => {
    const ar = { ...a, csv_original: a.csv_original.replace('"00ab-01"', '" 00ab-01 "').replace('"0045"', '" 0045 "') };
    expect(lireReglementsCpf(ar.csv_original)[0]).toMatchObject({ numero: " 00ab-01 ", dossier: " 0045 " });
    expect(compare([f], ar).anomalies[0].numeroCpf).toBe(" 00ab-01 ");
  });
  it("affiche la fiche liée CRM sans transformer son identité en preuve du dossier CPF", () => {
    expect(compare().anomalies[0]).toMatchObject({ destinataire: f.client_nom, nomApprenant: "TEST", prenomApprenant: "Alice", apprenantCrmId: "eleve", identite: "Non identifié" });
    expect(detail().details[0]).toMatchObject({ destinataire: f.client_nom, nomApprenant: "TEST", prenomApprenant: "Alice", apprenantCrmId: "eleve", nom: "", comparaisons: [] });
  });
  it("une ligne CPF seule ne reçoit ni nom ni destinataire fabriqué", () => {
    expect(compare([]).cpfAbsentes[0]).toMatchObject({ destinataire: null, nomApprenant: "", prenomApprenant: "", apprenantCrmId: null });
    expect(detail([]).details[0]).toMatchObject({ destinataire: null, nomApprenant: "", prenomApprenant: "" });
  });
  it("un nom sans lien stable apprenant ne suffit pas", () => {
    expect(detail([{ ...f, apprenant_id: null }]).details[0]).toMatchObject({ nomApprenant: "", prenomApprenant: "", apprenantCrmId: null });
  });
  it("signale les différences de casse et espaces sans remplacer les originaux", () => {
    expect(compare().anomalies[0].motif).toContain("Format du numéro différent");
    expect(detail().details[0].motifs.join()).toContain("Format du numéro différent");
  });
  it.each(["AB-01", "00AB01", "00AB-1", "00AB-02"])("ne rapproche pas approximativement %s", (numero) => {
    const r = compare([{ ...f, numero }]); expect(r.crmAbsentes).toHaveLength(1); expect(r.cpfAbsentes).toHaveLength(1);
    expect(detail([{ ...f, numero }]).details).toHaveLength(2);
  });
  it("les deux exports CSV contiennent les identités séparées et les originaux", () => {
    const r = compare();
    const csv = Papa.parse<Record<string, string>>(exporterEcartsCpf([{ categorie: "ECART", lignes: r.anomalies }]), { header: true }).data[0];
    expect(csv).toMatchObject({ NUMERO_FACTURE_CRM: "00 AB-01", NUMERO_FACTURE_CPF: "00ab-01", NUMERO_DOSSIER_CPF: "0045", DESTINATAIRE: f.client_nom, NOM_APPRENANT_CRM: "TEST", PRENOM_APPRENANT_CRM: "Alice" });
    const d = Papa.parse<Record<string, string>>(exporterDetailsFacturationCpf(detail().details), { header: true }).data[0];
    expect(d).toMatchObject({ FACTURE_CRM: "00 AB-01", FACTURE_CPF: "00ab-01", DESTINATAIRE: f.client_nom, NOM_APPRENANT_CRM: "TEST", PRENOM_APPRENANT_CRM: "Alice" });
    expect(exporterEcartsCpf([{ categorie: "CPF", lignes: compare([]).cpfAbsentes }])).toContain('"Non renseigné"');
  });
});
