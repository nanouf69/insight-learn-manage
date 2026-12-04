import { describe, expect, it } from "vitest";
import { perimetreClientCpf } from "@/lib/comptabilite/clientFactureCpf";
import { comparerCpf, COLONNES_CPF, SIRET_CRM, type ArchiveCpf, type FactureControleCpf } from "@/lib/comptabilite/controleCpf";
import { detaillerFacturationCpf } from "@/lib/comptabilite/ecartsFacturationCpf";
const facture = (client_nom: string | null, type_financement: string | null): FactureControleCpf => ({ id: "f", numero: "0001", date_emission: "2026-05-15", montant_ttc: 100, client_nom, type_financement, siretEmetteur: SIRET_CRM });
const archive: ArchiveCpf = { id: "a", societe: "TEST", siret: SIRET_CRM, periode_debut: "2026-01-01", periode_fin: "2026-11-30", nom_fichier: "f.csv", csv_original: COLONNES_CPF.join(";") + "\n0045;0001;FACTURE;15/05/2026;100;Versé;16/05/2026;N" };
describe("périmètre métier Caisse des Dépôts des trois onglets", () => {
  it.each(["CAISSE DES DÉPÔTS ET CONSIGNATIONS", "Caisse des Dépôts et Consignations", " Caisse des Dépôts et Consignations"])("reconnaît la variante enregistrée %s", (client) => expect(perimetreClientCpf(facture(client, null))).toBe("cdc"));
  it.each([null, "", "professionnel", "cpf"])("inclut CDC indépendamment du financement %s dans les trois listes", (financement) => {
    const f = facture("Caisse des Dépôts et Consignations", financement);
    const r = comparerCpf([f], [archive], 2026, SIRET_CRM);
    expect(r.crmAbsentes).toHaveLength(0); expect(r.cpfAbsentes).toHaveLength(0); expect(r.anomalies[0].factureId).toBe("f");
    expect(detaillerFacturationCpf([f], [archive], 2026, SIRET_CRM).details[0].factureId).toBe("f");
    expect(comparerCpf([{ ...f, numero: "ABSENT" }], [archive], 2026, SIRET_CRM).crmAbsentes[0].numero).toBe("ABSENT");
  });
  it("exclut tous les autres clients même si financement CPF", () => {
    const f = facture("Autre client", "cpf"); const r = comparerCpf([f], [archive], 2026, SIRET_CRM);
    expect(r.crmAbsentes).toHaveLength(0); expect(r.cpfAbsentes).toHaveLength(1); expect(detaillerFacturationCpf([f], [archive], 2026, SIRET_CRM).details[0].factureId).toBeNull();
  });
  it.each([null, "", "CDC", "Caisse des Dépôts", "Caisse des Dépôts et Consignations partenaire"])("n’invente pas la certitude pour %s", (client) => expect(perimetreClientCpf(facture(client, "cpf"))).toBe("a_verifier"));
  it("normalise accents/casse/espaces sans rapprochement partiel", () => expect(perimetreClientCpf(facture(" caisse  des depots et consignations ", null))).toBe("cdc"));
  it("ne transforme jamais le nom du client facturé en nom d’apprenant", () => {
    const d = detaillerFacturationCpf([facture("Caisse des Dépôts et Consignations", null)], [archive], 2026, SIRET_CRM).details[0]; expect(d.nom).toBe(""); expect(d.apprenantId).toBeNull();
  });
});