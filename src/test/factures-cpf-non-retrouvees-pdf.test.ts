import { describe, expect, it } from "vitest";
import { COLONNES_CPF, SIRET_CRM, type ArchiveCpf, type FactureControleCpf } from "@/lib/comptabilite/controleCpf";
import { controlerToutesFacturesCpf } from "@/lib/comptabilite/toutesFacturesCpf";
import { facturesCpfNonRetrouveesPdf } from "@/lib/comptabilite/toutesFacturesCpfPdf";
import { totauxFacturesCpf } from "@/lib/comptabilite/toutesFacturesCpfAnnexes";

const archive: ArchiveCpf = { id: "fictif", societe: "TEST", siret: SIRET_CRM, periode_debut: "2026-01-01", periode_fin: "2026-11-30", nom_fichier: "fictif.csv", csv_original: COLONNES_CPF.join(";") + "\n" + [
  "D1;F1;FACTURE;16/06/2026;1599.00;Versé;20/06/2026;N",
  "D2;F2;FACTURE;15/06/2026;74.95;Versé;20/06/2026;N",
  "D3;F3;FACTURE;16/06/2026;100.00;Versé;20/06/2026;N",
  "D4;F4;FACTURE;16/06/2026;40.00;Versé;20/06/2026;N",
  "D4;F4;FACTURE;16/06/2026;60.00;Versé;21/06/2026;N",
].join("\n") };
const facture: FactureControleCpf = { id: "f3", numero: "F3", date_emission: "2026-06-16", montant_ttc: 100, type_financement: "cpf", client_nom: "Caisse des Dépôts et Consignations", siretEmetteur: SIRET_CRM };

describe("liste PDF des factures CPF non retrouvées", () => {
  it("reprend seulement les absences du tableau sans assimiler ambiguïté et absence", () => {
    const lignes = controlerToutesFacturesCpf([facture], [archive], 2026, SIRET_CRM);
    const avant = JSON.stringify(lignes);
    const absentes = facturesCpfNonRetrouveesPdf(lignes);
    expect(absentes.map((l) => l.numeroCpf)).toEqual(["F2", "F1"]);
    expect(totauxFacturesCpf(absentes)).toEqual({ nbLignes: 2, factureCrmCentimes: 0, nbFactureCrm: 0, reglementCpfCentimes: 167395, nbReglementCpf: 2 });
    expect(JSON.stringify(lignes)).toBe(avant);
  });
  it("respecte les seules lignes transmises au PDF et ne récupère pas de lignes filtrées ailleurs", () => {
    const lignes = controlerToutesFacturesCpf([facture], [archive], 2026, SIRET_CRM);
    expect(facturesCpfNonRetrouveesPdf(lignes.filter((l) => l.numeroCpf === "F3"))).toEqual([]);
    expect(facturesCpfNonRetrouveesPdf([])).toEqual([]);
  });
});