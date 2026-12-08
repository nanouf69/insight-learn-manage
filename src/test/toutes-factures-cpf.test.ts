import { describe, expect, it } from "vitest";
import Papa from "papaparse";
import { COLONNES_CPF, SIRET_CRM, comparerCpf, type ArchiveCpf, type FactureControleCpf } from "@/lib/comptabilite/controleCpf";
import { detaillerFacturationCpf } from "@/lib/comptabilite/ecartsFacturationCpf";
import { controlerToutesFacturesCpf, ecartFactureCrmReglementCpf, exporterToutesFacturesCpf, filtrerToutesFacturesCpf, trierFacturesCpfParDateCrm } from "@/lib/comptabilite/toutesFacturesCpf";
import { ecartPdf, lignesTableauToutesFacturesCpfPdf } from "@/lib/comptabilite/toutesFacturesCpfPdf";

const f = (p: Partial<FactureControleCpf> = {}): FactureControleCpf => ({ id: "f1", numero: "0001", client_nom: "Caisse des Dépôts et Consignations", type_financement: null, siretEmetteur: SIRET_CRM, date_emission: "2026-05-15", montant_ttc: 100, montantRegle: 100, dateReglementCrm: "2026-05-16", dossierCpf: "0045", apprenant_id: "eleve", nom: "TEST", prenom: "Alice", ...p });
const row = (numero = "0001", type = "FACTURE", montant = "100,00", dossier = "0045") => `${dossier};${numero};${type};15/05/2026;${montant};Versé;16/05/2026;N`;
const a = (rows = [row()], facture = false): ArchiveCpf => ({ id: "a1", societe: "TEST", siret: SIRET_CRM, periode_debut: "2026-01-01", periode_fin: "2026-11-30", nom_fichier: "test.csv", csv_original: [...COLONNES_CPF, ...(facture ? ["MONTANT_FACTURE"] : [])].join(";") + "\n" + rows.join("\n") });
const controle = (fs = [f()], ar = [a()]) => controlerToutesFacturesCpf(fs, ar, 2026, SIRET_CRM);
describe("quatrième onglet : toutes les factures CPF", () => {
  it("inclut chaque FACTURE même retrouvée, exclut AVANCE et AVOIR", () => {
    const lignes = controle([f()], [a([row(), row("0002"), row("AV", "AVANCE"), row("CR", "AVOIR", "-50,00")])]);
    expect(lignes.map((l) => l.numeroCpf)).toEqual(["0001", "0002"]);
    expect(lignes.map((l) => l.constat)).toEqual(["Facture CRM retrouvée", "Facture CRM manquante"]);
    expect(lignes[0].factureId).toBe("f1");
  });
  it("386 lignes au format communiqué donnent 336 factures et aucune avance dans le CSV", () => {
    const ar = a(Array.from({ length: 386 }, (_, i) => row(String(i).padStart(6, "0"), i < 336 ? "FACTURE" : "AVANCE")));
    const lignes = controle([], [ar]); expect(lignes).toHaveLength(336);
    expect(Papa.parse(exporterToutesFacturesCpf(lignes), { header: true, delimiter: ";" }).data).toHaveLength(336);
  });
  it("déduplique les exports chevauchants, pas les factures distinctes", () => {
    const ar = a([row(), row("0002")]); expect(controle([], [ar, { ...ar, id: "a2" }])).toHaveLength(2);
  });
  it("une facture avec plusieurs règlements conserve une ligne ambiguë sans cumul", () => {
    const l = controle([f()], [a([row("0001", "FACTURE", "40,00"), row("0001", "FACTURE", "60,00")])])[0];
    expect(l).toMatchObject({ observations: 2, reglementCpf: null, constat: "Rapprochement ambigu", factureId: "f1" }); expect(l.comparaisons).toEqual([]);
  });
  it("doublon interne conservé et signalé même après réimport", () => {
    const ar = a([row(), row()]); const l = controle([f()], [ar, { ...ar, id: "a2" }])[0];
    expect(l).toMatchObject({ repetitions: 1, constat: "Rapprochement ambigu" }); expect(l.comparaisons).toEqual([]);
  });
  it("plusieurs factures CRM interdisent tout choix et lien arbitraire", () => {
    expect(controle([f(), f({ id: "f2" })])[0]).toMatchObject({ constat: "Rapprochement ambigu", factureId: null, destinataire: null, nom: "", factureCrm: null });
  });
  it("pas de rapprochement approximatif, zéros et tirets conservés", () => {
    expect(controle([f({ numero: "1" })])[0].constat).toBe("Facture CRM manquante");
    expect(controle([f({ numero: "00-01" })])[0].constat).toBe("Facture CRM manquante");
    expect(controle([f({ numero: " 0001 " })])[0]).toMatchObject({ numeroCpf: "0001", numeroCrm: " 0001 ", constat: "Écart à vérifier" });
  });
  it("conserve les variantes originales CPF sans créer une seconde facture", () => {
    const ar = a(); const l = controle([f()], [ar, { ...a([row(" 0001 ")]), id: "a2" }])[0];
    expect(l.numeroCpf).toBe("0001 /  0001 "); expect(l.constat).toBe("Écart à vérifier");
  });
  it("le financement absent n’exclut pas CDC ; autre client et société sont exclus", () => {
    expect(controle([f({ type_financement: null })])[0].factureId).toBe("f1");
    expect(controle([f({ client_nom: "Autre client", type_financement: "cpf" })])[0].factureId).toBeNull();
    expect(controle([f({ siretEmetteur: "AUTRE" })])[0].factureId).toBeNull();
    expect(controle([f()], [{ ...a(), siret: "AUTRE" }])).toEqual([]);
  });
  it("brouillons et annulations ne sont pas choisis", () => {
    expect(controle([f({ statut: "brouillon" })])[0].factureId).toBeNull(); expect(controle([f({ statut: "annulee" })])[0].factureId).toBeNull();
  });
  it("l’année et les exports sélectionnés définissent l’exhaustivité", () => {
    expect(controlerToutesFacturesCpf([f()], [a()], 2025, SIRET_CRM)).toEqual([]); expect(controle([f()], [])).toEqual([]);
  });
  it("période invalide ou dates hors couverture : aucune liste partielle", () => {
    expect(() => controle([f()], [{ ...a(), periode_fin: "2026-05-01" }])).toThrow("hors de la période");
  });
  it("identité et destinataire ne sont jamais déduits du numéro ou client facturé", () => {
    expect(controle([])[0]).toMatchObject({ destinataire: null, nom: "", prenom: "", apprenantId: null });
    expect(controle([f({ dossierCpf: null })])[0]).toMatchObject({ nom: "", apprenantId: null, constat: "Facture CRM retrouvée" });
    expect(controle([f({ dossierCpf: "0046" })])[0]).toMatchObject({ nom: "", constat: "Écart à vérifier", comparaisons: [] });
    expect(controle()[0]).toMatchObject({ nom: "TEST", prenom: "Alice", destinataire: "Caisse des Dépôts et Consignations" });
  });
  it("montant règlement CPF n’est jamais facturation ni preuve de conformité", () => {
    const l = controle([f({ montant_ttc: 500 })])[0]; expect(l.factureCpf).toBeNull(); expect(l.reglementCpf).toBe(100);
    expect(l.comparaisons).toEqual([{ base: "REGLEMENTS", signe: 0, absolu: 0 }]); expect(l.constat).toBe("Facture CRM retrouvée");
  });
  it("conforme seulement si identité, dates et les deux bases comparables sont vérifiées", () => {
    const ar = a([row() + ";100,00"], true); expect(controle([f()], [ar])[0].constat).toBe("Conforme");
    for (const p of [{ apprenant_id: null }, { dossierCpf: null }, { montantRegle: null }, { dateReglementCrm: null }, { date_emission: "2026-05-14" }, { nom: "", prenom: "" }]) expect(controle([f(p)], [ar])[0].constat).not.toBe("Conforme");
    expect(controle([f()], [a([row() + ";"], true)])[0].constat).not.toBe("Conforme");
  });
  it("écarts signés calculés au centime uniquement sur mêmes bases", () => {
    const l = controle([f({ montant_ttc: 100.01, montantRegle: 99.97 })], [a([row() + ";100,00"], true)])[0];
    expect(l.comparaisons).toEqual([{ base: "FACTURATION", signe: .01, absolu: .01 }, { base: "REGLEMENTS", signe: -.03, absolu: .03 }]); expect(l.constat).toBe("Écart à vérifier");
    expect(controle([f({ montantRegle: .1 + .2 })], [a([row("0001", "FACTURE", "0,30")])])[0].comparaisons[0].signe).toBe(0);
  });
  it("dates multiples / différentes et paiement non versé interdisent comparaison des règlements", () => {
    for (const dateReglementCrm of [null, "2026-05-17"]) expect(controle([f({ dateReglementCrm })])[0].comparaisons).toEqual([]);
    expect(controle([f()], [a([row().replace("Versé", "En attente")])])[0].comparaisons).toEqual([]);
  });
  it("dossier en contrôle, date impossible et montants négatifs ne sont jamais conformes", () => {
    for (const r of [row().replace(/;N$/, ";O"), row().replace("16/05/2026", "14/05/2026"), row("0001", "FACTURE", "-100,00")]) expect(controle([f()], [a([r])])[0].constat).toBe("Écart à vérifier");
  });
  it("filtres constat, statut et émission sont combinés sans mutation", () => {
    const ls = controle([f()], [a([row(), row("0002").replace("Versé", "En attente")])]);
    expect(filtrerToutesFacturesCpf(ls, { constat: "Facture CRM manquante", statut: "En attente", debut: "2026-05-15", fin: "2026-05-15" }).map((l) => l.numeroCpf)).toEqual(["0002"]);
    expect(filtrerToutesFacturesCpf(ls, { constat: "", statut: "", debut: "2026-06-01", fin: "" })).toEqual([]); expect(ls).toHaveLength(2);
  });
  it("CSV exhaustif une ligne par facture, originaux et formules neutralisés", () => {
    const csv = exporterToutesFacturesCpf(controle([f({ nom: "=CMD()", numero: " 0001 " })]));
    const parsed = Papa.parse<Record<string, string>>(csv, { header: true, delimiter: ";" }); expect(parsed.errors).toEqual([]); expect(parsed.data).toHaveLength(1);
    expect(parsed.data[0]).toMatchObject({ NUMERO_FACTURE_CPF: "0001", NUMERO_FACTURE_CRM: " 0001 ", NOM_APPRENANT: "'=CMD()", DOSSIER_CPF: "0045", MONTANT_FACTURE_CPF: "Non disponible", MONTANT_REGLEMENT_CPF: "100.00", CONSTAT: "Écart à vérifier", ID_FACTURE_CRM: "f1" });
  });
  it("PDF : une ligne par facture filtrée, numéros originaux et montants distincts", () => {
    const lignes = controle([f({ numero: " 0001 " })], [a([row(), row("0002")])]);
    const visibles = filtrerToutesFacturesCpf(lignes, { constat: "", statut: "", debut: "", fin: "" });
    const pdf = lignesTableauToutesFacturesCpfPdf(visibles);
    expect(pdf).toHaveLength(2);
    expect(pdf[0][3]).toBe("0001");
    expect(pdf[0][4]).toBe(" 0001 ");
    expect(pdf[0]).toHaveLength(11);
    expect(pdf[0][7]).toBe("100,00 EUR\nDate de versement non vérifiée (rapprochement non lu)");
    expect(pdf[0][8]).toBe("0,00 EUR");
    expect(pdf[0][10]).toContain("Écart à vérifier");
    expect(pdf[1][8]).toBe("Non calculable");
    expect(pdf[1][4]).toBe("Pas de facture"); expect(pdf[1][5]).toBe("Pas de facture");
    expect(pdf[1][1]).toBe("Non identifié");
  });
  it("facture CRM liée à une fiche sans dossier CPF saisi : le nom de la fiche s'affiche, signalé, sans devenir une identité prouvée", () => {
    const l = controle([f({ dossierCpf: "", apprenant_id: "eleve", nom: "FICTIF", prenom: "Isam" } as any)])[0];
    expect(l).toMatchObject({ nom: "", apprenantId: null, nomFiche: "FICTIF", prenomFiche: "Isam" }); expect(l.constat).not.toBe("Conforme");
    expect(lignesTableauToutesFacturesCpfPdf([l])[0][1]).toBe("Isam FICTIF\n(Fiche liée à la facture CRM)");
    const sansFiche = controle([f({ dossierCpf: "", apprenant_id: null, nom: "X", prenom: "Y" } as any)])[0];
    expect(lignesTableauToutesFacturesCpfPdf([sansFiche])[0][1]).toBe("Non identifié");
  });
  it("écart facturé CRM − réglé CPF signé, et tri par date de facture CRM", () => {
    expect(ecartFactureCrmReglementCpf({ factureCrm: 2960, reglementCpf: 2000.1 })).toBe(959.9);
    expect(ecartFactureCrmReglementCpf({ factureCrm: 100, reglementCpf: 150 })).toBe(-50);
    expect(ecartFactureCrmReglementCpf({ factureCrm: null, reglementCpf: 150 })).toBeNull();
    expect(ecartPdf(959.9)).toBe("+959,90 EUR"); expect(ecartPdf(-50)).toBe("-50,00 EUR");
    const tri = trierFacturesCpfParDateCrm([{ dateCrm: "", dateCpf: "2026-01-01" }, { dateCrm: "2026-03-02", dateCpf: "2026-03-02" }, { dateCrm: "2026-01-15", dateCpf: "2026-02-01" }]);
    expect(tri.map((l) => l.dateCrm)).toEqual(["2026-01-15", "2026-03-02", ""]);
  });
  it("ne modifie aucune source et ne change pas les trois anciennes projections", () => {
    const fs = [f()], ar = [a([row(), row("0002")])]; const sources = JSON.stringify([fs, ar]); const avant = [comparerCpf(fs, ar, 2026, SIRET_CRM), detaillerFacturationCpf(fs, ar, 2026, SIRET_CRM)];
    controle(fs, ar); expect([comparerCpf(fs, ar, 2026, SIRET_CRM), detaillerFacturationCpf(fs, ar, 2026, SIRET_CRM)]).toEqual(avant); expect(JSON.stringify([fs, ar])).toBe(sources);
  });
});
import { indexerVersementsBancairesCpf, texteVersementBancaire, versementsBancairesFacture } from "@/lib/comptabilite/versementsBancairesCpf";
describe("date de versement bancaire sous le montant CPF", () => {
  const tx = (libelle: string, montant = 100, date_operation = "2026-05-20") => ({ libelle, montant, date_operation });
  const ligne = { dossierCpf: "0045", numeroCpf: "0001" };
  it("exige dossier et numéro de facture exacts dans le libellé, zéros conservés", () => {
    const index = indexerVersementsBancairesCpf([tx("CPF 0045 0001"), tx("CPF 45 0001", 100, "2026-01-01"), tx("CPF 0045 1", 100, "2026-01-02"), tx("CPF 0045 acompte-0045", 25, "2026-01-03"), tx("VIR SEPA RECU CPF 0045", 100, "2026-01-04")].map((t) => ({ ...t, libelle: t.libelle.replace(/\b(0045|45)\b/, (d) => `43${d}0000`) })));
    expect(versementsBancairesFacture({ dossierCpf: "4300450000", numeroCpf: "0001" }, index)).toEqual([{ date: "2026-05-20", montant: 100 }]);
    expect(versementsBancairesFacture({ dossierCpf: "4300450000", numeroCpf: "0002" }, index)).toEqual([]);
  });
  it("une ligne bancaire importée plusieurs fois ne donne qu'une date ; les débits sont ignorés", () => {
    const index = indexerVersementsBancairesCpf([tx("CPF 431644262626 0001"), tx("CPF 431644262626 0001"), tx("CPF 431644262626 0001", -100, "2026-06-01")]);
    expect(versementsBancairesFacture({ ...ligne, dossierCpf: "431644262626" }, index)).toHaveLength(1);
  });
  it("plusieurs dates sont toutes affichées, sans choix ni cumul ; montant précisé seulement s'il diffère", () => {
    const vs = [{ date: "2026-05-20", montant: 100 }, { date: "2026-06-02", montant: 40 }];
    expect(texteVersementBancaire(vs, 100)).toBe("Versé sur le compte le 20/05/2026\nVersé sur le compte le 02/06/2026 (40,00 EUR reçus)");
  });
  it("aucune date inventée : non retrouvé et rapprochement non lu restent distincts", () => {
    expect(texteVersementBancaire([], 100)).toBe("Versement non retrouvé dans le rapprochement");
    expect(versementsBancairesFacture(ligne, null)).toBeNull();
    expect(texteVersementBancaire(null, 100)).toContain("non vérifiée");
  });
  it("le constat et l'écart ne dépendent pas du versement bancaire", () => {
    const l = controle()[0];
    expect({ ...l, versementsBanque: [{ date: "2026-05-20", montant: 1 }] }.constat).toBe(l.constat);
    expect(lignesTableauToutesFacturesCpfPdf([{ ...l, versementsBanque: [{ date: "2026-05-20", montant: 100 }] }])[0][7]).toBe("100,00 EUR\nVersé sur le compte le 20/05/2026");
  });
});
import { attribuerVersementsBancairesCpf, texteDateBanque } from "@/lib/comptabilite/versementsBancairesCpf";
describe("virement CPF au seul numéro de dossier", () => {
  const tx = (libelle: string, montant = 100, date_operation = "2026-05-20") => ({ libelle, montant, date_operation });
  const base = () => ({ ...controle()[0], dossierCpf: "391472703014", reglementCpf: 100, dateReglementCpf: "2026-05-18" });
  it("attribué seulement si dossier unique, un seul virement, même montant et dans les 30 jours", () => {
    const [l] = attribuerVersementsBancairesCpf([base()], [tx("VIR SEPA RECU CPF 391472703014"), tx("VIR SEPA RECU CPF 391472703014")]);
    expect(l.versementsBanque).toEqual([{ date: "2026-05-20", montant: 100, parDossierSeul: true }]);
    expect(texteDateBanque(l.versementsBanque)).toBe("Compte bancaire : 20/05/2026");
    expect(texteVersementBancaire(l.versementsBanque, 100)).toBe("Versé sur le compte le 20/05/2026 (virement au n° de dossier)");
  });
  it("refusé si montant différent, date hors fenêtre, dossier sur deux factures ou deux virements", () => {
    const v = (lignes: ReturnType<typeof base>[], txs: ReturnType<typeof tx>[]) => attribuerVersementsBancairesCpf(lignes, txs)[0].versementsBanque;
    expect(v([base()], [tx("VIR SEPA RECU CPF 391472703014", 99)])).toEqual([]);
    expect(v([base()], [tx("VIR SEPA RECU CPF 391472703014", 100, "2026-05-10")])).toEqual([]);
    expect(v([base()], [tx("VIR SEPA RECU CPF 391472703014", 100, "2026-07-01")])).toEqual([]);
    expect(v([base(), { ...base(), numeroCpf: "0002" }], [tx("VIR SEPA RECU CPF 391472703014")])).toEqual([]);
    expect(v([base()], [tx("VIR SEPA RECU CPF 391472703014"), tx("VIR SEPA RECU CPF 391472703014", 100, "2026-05-21")])).toEqual([]);
  });
  it("le virement avec numéro de facture reste prioritaire ; rapprochement non lu = null", () => {
    expect(attribuerVersementsBancairesCpf([base()], [tx("CPF 391472703014 0001", 100, "2026-05-25"), tx("VIR SEPA RECU CPF 391472703014")])[0].versementsBanque).toEqual([{ date: "2026-05-25", montant: 100 }]);
    expect(attribuerVersementsBancairesCpf([base()], null)[0].versementsBanque).toBeNull();
    expect(texteDateBanque(null)).toBe("Compte bancaire : non vérifié");
  });
});
