import { describe, expect, it } from "vitest";
import { COLONNES_CPF, SIRET_CRM, comparerCpf, lireReglementsCpf, type ArchiveCpf, type FactureControleCpf } from "@/lib/comptabilite/controleCpf";
import { centimesCpf, detaillerFacturationCpf, exporterDetailsFacturationCpf } from "@/lib/comptabilite/ecartsFacturationCpf";

const f = (extra: Partial<FactureControleCpf> = {}): FactureControleCpf => ({ id: "f", numero: "0001", client_nom: "Caisse des Dépôts et Consignations", date_emission: "2026-05-15", montant_ttc: 100, type_financement: "cpf", siretEmetteur: SIRET_CRM, dossierCpf: "0045", nom: "TEST", prenom: "Alice", apprenant_id: "a", dateReglementCrm: "2026-05-16", ...extra });
const line = (reglement = "100,00", type = "FACTURE", numero = "0001", dossier = "0045") => `${dossier};${numero};${type};15/05/2026;${reglement};Versé;16/05/2026;N`;
const a = (rows = [line()], optional = false): ArchiveCpf => ({ id: "a", societe: "TEST", siret: SIRET_CRM, periode_debut: "2026-01-01", periode_fin: "2026-11-30", nom_fichier: "test.csv", csv_original: [...COLONNES_CPF, ...(optional ? ["MONTANT_FACTURE"] : [])].join(";") + "\n" + rows.join("\n") });
const detail = (fs = [f()], as = [a()]) => detaillerFacturationCpf(fs, as, 2026, SIRET_CRM);
describe("écarts CPF : aucune confusion facture/règlement", () => {
  it("les huit colonnes ne fournissent jamais de montant facturé CPF", () => {
    const r = detail(); expect(r.details[0].factureCpf).toBeNull(); expect(r.details[0].reglementCpf).toBe(100); expect(r.totaux[0].nombre).toBe(0);
  });
  it("un règlement partiel n’est pas une erreur facturation ni un écart comparable", () => {
    const d = detail([f({ montant_ttc: 500 })]).details[0]; expect(d.comparaisons).toHaveLength(0); expect(d.factureCrm).toBe(500); expect(d.reglementCpf).toBe(100); expect(d.motifs.join()).toContain("pas une erreur de facturation démontrée");
  });
  it("compare les règlements enregistrés, jamais le TTC avec un règlement", () => {
    const r = detail([f({ montant_ttc: 500, montantRegle: 80 })]); expect(r.details[0].comparaisons).toEqual([{ base: "REGLEMENTS", signe: -20, absolu: 20 }]);
  });
  it("compare une colonne facturée CPF explicitement fournie", () => {
    const r = detail([f()], [a([line() + ";90,00"], true)]); expect(r.details[0].comparaisons).toEqual([{ base: "FACTURATION", signe: 10, absolu: 10 }]);
  });
  it("ne transforme pas un montant facturé vide en zéro", () => expect(detail([f()], [a([line() + ";"], true)]).details[0].factureCpf).toBeNull());
  it("refuse un montant facturé invalide", () => expect(() => lireReglementsCpf(a([line() + ";oops"], true).csv_original)).toThrow("montant facturé invalide"));
  it("arrondit au centime y compris négatifs et flottants binaires", () => {
    expect(centimesCpf(1.005)).toBe(101); expect(centimesCpf(-1.005)).toBe(-101);
    expect(detail([f({ montantRegle: 0.1 + 0.2 })], [a([line("0,30")])]).details[0].comparaisons[0].signe).toBe(0);
  });
  it("totalise positifs/négatifs/net/absolus séparément par base", () => {
    const r = detail([f({ montant_ttc: 100.01, montantRegle: 100.02 }), f({ id: "b", numero: "0002", montant_ttc: 99.97, montantRegle: 99.96 })], [a([line() + ";100,00", line("100,00", "FACTURE", "0002") + ";100,00"], true)]);
    expect(r.totaux).toEqual([{ base: "FACTURATION", nombre: 2, positifs: .01, negatifs: -.03, net: -.02, absolus: .04 }, { base: "REGLEMENTS", nombre: 2, positifs: .02, negatifs: -.04, net: -.02, absolus: .06 }]);
  });
  it("une avance ne prouve jamais la facture ni une affectation", () => {
    const r = detail([f({ montantRegle: 100 })], [a([line("100", "AVANCE")])]); expect(r.nonComparables).toBe(1); expect(r.totaux[1].nombre).toBe(0); expect(r.details[0].type).toBe("AVANCE");
  });
  it("les avoirs et règlements négatifs sont isolés sans net supposé", () => {
    const r = detail([f({ montant_ttc: -100, montantRegle: -100 })], [a([line("-100", "AVOIR")])]); expect(r.details[0].type).toBe("AVOIR"); expect(r.details[0].comparaisons).toHaveLength(0);
  });
  it("les règlements multiples restent ambigus sans cumul", () => {
    const r = detail([f({ montantRegle: 100 })], [a([line("40"), line("60")])]); expect(r.details).toHaveLength(3); expect(r.totaux[1].nombre).toBe(0); expect(r.nonComparables).toBe(3);
  });
  it("conserve les répétitions internes mais dédoublonne les imports chevauchants", () => {
    const ar = a([line(), line()]); const r = detail([f()], [ar, { ...ar, id: "b" }]); expect(r.details).toHaveLength(3); expect(r.nonComparables).toBe(3);
  });
  it("doublons CRM : jamais de choix arbitraire", () => expect(detail([f(), f({ id: "b" })]).nonComparables).toBe(3));
  it("dossier différent interdit les comparaisons financières", () => {
    const d = detail([f({ dossierCpf: "999", montantRegle: 100 })]).details[0]; expect(d.comparaisons).toHaveLength(0); expect(d.motifs.join()).toContain("Numéros dossier CRM / CPF différents");
  });
  it("dossier absent ne permet pas d’inventer un rapprochement certain", () => expect(detail([f({ dossierCpf: null, montantRegle: 100 })]).totaux[1].nombre).toBe(0));
  it("nom fourni uniquement depuis une fiche CRM liée, jamais depuis le numéro CPF", () => {
    expect(detail().details[0]).toMatchObject({ nom: "TEST", prenom: "Alice", apprenantId: "a" }); expect(detail([], [a()]).details[0].nom).toBe("");
  });
  it("lien CRM sans dossier CPF ne permet pas d’identifier l’apprenant", () => expect(detail([f({ dossierCpf: null })]).details[0]).toMatchObject({ nom: "", prenom: "", apprenantId: null }));
  it("dossier CPF différent interdit de présenter l’identité du lien CRM comme rapprochée", () => expect(detail([f({ dossierCpf: "OTHER" })]).details[0].nom).toBe(""));
  it("statut payé sans preuve chiffrée ne devient jamais un montant", () => expect(detail([f({ statut: "payee" })]).details[0].reglementCrm).toBeNull());
  it("règlements CRM multiples ou date inconnue ne sont pas comparés à une ligne CPF", () => expect(detail([f({ montantRegle: 80, dateReglementCrm: null })]).totaux[1].nombre).toBe(0));
  it("date de paiement différente ne permet pas de comparer les règlements", () => expect(detail([f({ montantRegle: 80, dateReglementCrm: "2026-06-01" })]).totaux[1].nombre).toBe(0));
  it("statut CPF non versé ne prouve pas un règlement comparable", () => expect(detail([f({ montantRegle: 80 })], [a([line().replace("Versé", "En attente")])]).totaux[1].nombre).toBe(0));
  it("signale dates d’émission et règlement incohérentes", () => {
    const d = detail([f({ date_emission: "2026-05-14" })], [a([line().replace("16/05/2026", "14/05/2026")])]).details[0]; expect(d.motifs.join()).toContain("Dates d’émission CRM / CPF différentes"); expect(d.motifs.join()).toContain("antérieure");
  });
  it("respecte année, couverture et société sans signaler décembre manquant", () => {
    expect(detail([f({ numero: "DEC", date_emission: "2026-12-01" })], []).details).toHaveLength(0);
    expect(detail([f({ siretEmetteur: "OTHER" })], [{ ...a(), siret: "OTHER" }]).details).toHaveLength(0);
    expect(detaillerFacturationCpf([f()], [a()], 2025, SIRET_CRM).details).toHaveLength(0);
  });
  it("numéros proches restent deux absences, pas un rapprochement inventé", () => {
    const r = detail([f({ numero: "1" })]); expect(r.details).toHaveLength(2); expect(r.totaux[1].nombre).toBe(0);
  });
  it("CSV détaillé conserve zéro, base et signé, neutralise formules", () => {
    const text = exporterDetailsFacturationCpf(detail([f({ nom: "=CMD()", montantRegle: 80 })]).details); expect(text).toContain('"0001"'); expect(text).toContain('"\'=CMD()"'); expect(text).toContain('"REGLEMENTS"'); expect(text).toContain('"-20.00"'); expect(text).toContain('"20.00"'); expect(text).toContain('"À vérifier"');
  });
  it("le contrôle ne modifie pas les sources et préserve les deux listes précédentes", () => {
    const fs = [f({ numero: "CRM" })], ar = [a()]; const original = JSON.stringify([fs, ar]); const avant = comparerCpf(fs, ar, 2026, SIRET_CRM); detail(fs, ar); expect(comparerCpf(fs, ar, 2026, SIRET_CRM)).toEqual(avant); expect(JSON.stringify([fs, ar])).toBe(original);
  });
});