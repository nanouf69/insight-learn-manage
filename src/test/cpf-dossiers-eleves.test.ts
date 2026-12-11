import { describe, expect, it } from "vitest";
import { COLONNES_CPF, SIRET_CRM, type ArchiveCpf, type FactureControleCpf } from "@/lib/comptabilite/controleCpf";
import { attacherElevesDossiersCpf, controlerToutesFacturesCpf, exporterToutesFacturesCpf, nomApprenantAffiche, texteNomApprenant, MENTION_EXPORT_DOSSIERS } from "@/lib/comptabilite/toutesFacturesCpf";
import { tableauToutesFacturesCpfCrm } from "@/lib/comptabilite/rapprochementCpfCrmProbable";
import type { FactureCdcAbsenteCpf } from "@/lib/comptabilite/toutesFacturesCpfAnnexes";

const archive: ArchiveCpf = { id: "fictif", societe: "TEST", siret: SIRET_CRM, periode_debut: "2026-01-01", periode_fin: "2026-11-30", nom_fichier: "fictif.csv", csv_original: COLONNES_CPF.join(";") + "\n" + [
  "111111;F1;FACTURE;16/06/2026;1599.00;Versé;20/06/2026;N",
  "222222;F2;FACTURE;15/06/2026;74.95;Versé;20/06/2026;N",
  "333333;F3;FACTURE;16/06/2026;100.00;Versé;20/06/2026;N",
  "444444;F4;FACTURE;17/06/2026;500.00;Versé;20/06/2026;N",
].join("\n") };
const facture: FactureControleCpf = { id: "f3", numero: "F3", date_emission: "2026-06-16", montant_ttc: 100, type_financement: "cpf", client_nom: "Caisse des Dépôts et Consignations", siretEmetteur: SIRET_CRM, apprenant_id: "a3", nom: "Durand", prenom: "Zoé" };
const registre = [
  { numero_dossier: "111111", nom: "MARTIN", prenom: "Léa" },
  { numero_dossier: " 111111 ", nom: "MARTIN", prenom: "Léa" },
  { numero_dossier: "222222", nom: "PETIT", prenom: "Paul" },
  { numero_dossier: "222222", nom: "AUTRE", prenom: "Personne" },
  { numero_dossier: "333333", nom: "REGISTRE", prenom: "Nom" },
];
const lignes = () => controlerToutesFacturesCpf([facture], [archive], 2026, SIRET_CRM);
const par = (ls: ReturnType<typeof lignes>, n: string) => ls.find((l) => l.numeroCpf === n)!;

describe("élève retrouvé par le numéro de dossier CPF", () => {
  it("nomme le titulaire d'un dossier connu sans rien changer aux constats, motifs ni montants", () => {
    const avant = lignes(), apres = attacherElevesDossiersCpf(avant, registre);
    expect(nomApprenantAffiche(par(apres, "F1"))).toEqual({ texte: "Léa MARTIN", source: "export" });
    expect(texteNomApprenant(par(apres, "F1"))).toBe(`Léa MARTIN\n(${MENTION_EXPORT_DOSSIERS})`);
    const sansNom = (ls: typeof avant) => ls.map(({ nomRegistre: _n, prenomRegistre: _p, ...reste }) => reste);
    expect(sansNom(apres)).toEqual(sansNom(avant));
    expect(par(apres, "F1").motifs.some((m) => m.startsWith("Apprenant non identifié"))).toBe(true);
  });
  it("n'invente aucun nom : dossier absent, identités contradictoires ou registre non lu", () => {
    const apres = attacherElevesDossiersCpf(lignes(), registre);
    expect(nomApprenantAffiche(par(apres, "F4")).texte).toBe("Non identifié");
    expect(nomApprenantAffiche(par(apres, "F2")).texte).toBe("Non identifié");
    expect(attacherElevesDossiersCpf(lignes(), null).every((l) => !l.nomRegistre)).toBe(true);
  });
  it("garde la fiche liée à la facture CRM quand elle existe", () => {
    expect(nomApprenantAffiche(par(attacherElevesDossiersCpf(lignes(), registre), "F3"))).toEqual({ texte: "Zoé Durand", source: "fiche" });
  });
  it("reporte le nom dans le CSV et dans le tableau des factures côte à côte", () => {
    const apres = attacherElevesDossiersCpf(lignes(), registre);
    expect(exporterToutesFacturesCpf(apres)).toContain('"MARTIN";"Léa"');
    const crm = (numeroFacture: string, eleve: string): FactureCdcAbsenteCpf => ({ numeroFacture, dateFacture: "2026-06-16", eleve, destinataire: "Caisse des Dépôts et Consignations", factureCentimes: 159900, paiementsCrm: "Aucun paiement enregistré", regleCrmCentimes: 0 } as FactureCdcAbsenteCpf);
    const eleve = (e: string) => tableauToutesFacturesCpfCrm(apres, [crm("X1", e)]).find((l) => l.cpfNumero === "F1")!.eleve;
    expect(eleve("Non identifié")).toBe(`Léa MARTIN\n(${MENTION_EXPORT_DOSSIERS})`);
    expect(eleve("Martin Lea")).toBe("Martin Lea");
    expect(eleve("Jean Autre")).toBe("Jean Autre\n(facture CRM)\nLéa MARTIN\n(dossier CPF)");
  });
});
