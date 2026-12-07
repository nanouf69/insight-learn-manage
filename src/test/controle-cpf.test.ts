import { describe, expect, it } from "vitest";
import { COLONNES_CPF, SIRET_CRM, comparerCpf, dateCpf, exporterEcartsCpf, identifierFacturesCpfAbsentes, lireReglementsCpf, normaliserNumeroCpf, preparerArchiveCpf, type ArchiveCpf, type FactureControleCpf } from "@/lib/comptabilite/controleCpf";

const ligne = (numero = "000123", dossier = "000045", type = "FACTURE", date = "15/05/2026", montant = "100,00") => `${dossier};${numero};${type};${date};${montant};Versé;16/05/2026;N`;
const csv = (...lignes: string[]) => "\uFEFF" + COLONNES_CPF.join(";") + "\r\n" + lignes.join("\r\n");
const archive = (text = csv(ligne()), extra: Partial<ArchiveCpf> = {}): ArchiveCpf => ({ id: "a", societe: "TEST", siret: SIRET_CRM, periode_debut: "2026-01-01", periode_fin: "2026-11-30", nom_fichier: "test.csv", csv_original: text, ...extra });
const facture = (extra: Partial<FactureControleCpf> = {}): FactureControleCpf => ({ id: "f", numero: "000123", client_nom: "Caisse des Dépôts et Consignations", date_emission: "2026-05-15", montant_ttc: 100, type_financement: "cpf", siretEmetteur: SIRET_CRM, dossierCpf: "000045", apprenant_id: "eleve", statut: "payee", ...extra });
const ids = [{ dossier: "000045", apprenantId: "eleve", nom: "TEST", prenom: "Alice", siret: SIRET_CRM }];
const compare = (fs: FactureControleCpf[], as: ArchiveCpf[]) => comparerCpf(fs, as, 2026, SIRET_CRM, ids);

describe("format de l’export communiqué (fichier réel non fourni)", () => {
  it("lit les 8 colonnes UTF-8 point-virgule et préserve tous les zéros", () => {
    expect(lireReglementsCpf(csv(ligne()))[0]).toEqual({ dossier: "000045", numero: "000123", type: "FACTURE", date: "2026-05-15", montantReglement: 100, statut: "Versé", dateReglement: "2026-05-16", controle: "N" });
  });
  it("reproduit 386 lignes dont 336 FACTURE et 50 AVANCE toutes Versé", () => {
    const ls = lireReglementsCpf(csv(...Array.from({ length: 386 }, (_, i) => ligne(`00${i}`, `00${i}`, i < 336 ? "FACTURE" : "AVANCE"))));
    expect(ls).toHaveLength(386); expect(ls.filter((l) => l.type === "FACTURE")).toHaveLength(336);
    expect(ls.filter((l) => l.type === "AVANCE")).toHaveLength(50); expect(new Set(ls.map((l) => l.statut))).toEqual(new Set(["Versé"]));
  });
  it("gère guillemets, séparateur dans le statut et montant avec espace", () => {
    expect(lireReglementsCpf(csv('000045;000123;FACTURE;15/05/2026;"1 234,50";"Versé; confirmé";16/05/2026;O'))[0].montantReglement).toBe(1234.5);
  });
  it("refuse l’ancien export de dossiers sans les numéros de facture", () => {
    expect(() => lireReglementsCpf("NUMERO_DOSSIER;NOM;PRENOM\n1;TEST;Alice")).toThrow("Colonnes manquantes");
  });
  it.each(["31/02/2026", "2026-13-01", "15/05/26"])("refuse une date invalide %s", (d) => expect(() => lireReglementsCpf(csv(ligne("1", "1", "FACTURE", d)))).toThrow("date d’émission"));
  it("refuse un montant absent plutôt que fabriquer zéro", () => expect(() => lireReglementsCpf(csv(ligne("1", "1", "FACTURE", "15/05/2026", "")))).toThrow("montant"));
  it("refuse un type inconnu plutôt que le classer facture", () => expect(() => lireReglementsCpf(csv(ligne("1", "1", "AUTRE")))).toThrow("type"));
  it("refuse un numéro de dossier vide", () => expect(() => lireReglementsCpf(csv(ligne("1", "")))).toThrow("dossier absent"));
  it("refuse une archive vide", () => expect(() => lireReglementsCpf(COLONNES_CPF.join(";"))).toThrow("aucune ligne"));
  it("normalise casse/espaces sans retirer tirets ni zéros", () => {
    expect(normaliserNumeroCpf(" 00 ab-01 ")).toBe("00AB-01"); expect(normaliserNumeroCpf("00123")).not.toBe(normaliserNumeroCpf("123"));
  });
});
describe("période couverte, années et société", () => {
  it("ne signale jamais décembre hors export janvier–novembre", () => {
    const r = compare([facture({ numero: "DEC", date_emission: "2026-12-01" })], [archive()]);
    expect(r.crmAbsentes).toHaveLength(0); expect(r.horsPeriode).toBe(1);
  });
  it("ne couvre pas le trou entre deux exports", () => {
    const r = compare([facture({ date_emission: "2026-05-15", numero: "MAI" })], [archive(csv(ligne("1", "1", "FACTURE", "15/01/2026")), { periode_fin: "2026-01-31" }), archive(csv(ligne("2", "2", "FACTURE", "15/11/2026")), { id: "b", periode_debut: "2026-11-01" })]);
    expect(r.crmAbsentes).toHaveLength(0); expect(r.horsPeriode).toBe(1);
  });
  it("inclut les deux bornes déclarées", () => {
    const r = compare([facture({ numero: "JAN", date_emission: "2026-01-01" }), facture({ id: "f2", numero: "NOV", date_emission: "2026-11-30" })], [archive()]);
    expect(r.crmAbsentes.map((l) => l.numero)).toEqual(["JAN", "NOV"]);
  });
  it("refuse les dates fichier hors de la période explicitement déclarée", () => expect(() => preparerArchiveCpf(csv(ligne()), "2026-06-01", "2026-11-30", 2026)).toThrow("hors de la période"));
  it("refuse une période sur deux années", () => expect(() => preparerArchiveCpf(csv(ligne()), "2026-01-01", "2027-01-01", 2026)).toThrow("année civile"));
  it("filtre l’année d’émission et permet 2025", () => {
    const a = archive(csv(ligne("000123", "000045", "FACTURE", "15/05/2025").replace("16/05/2026", "16/05/2025")), { periode_debut: "2025-01-01", periode_fin: "2025-12-31" });
    expect(compare([facture()], [a]).nbLignes).toBe(0);
    expect(comparerCpf([facture({ date_emission: "2025-05-15" })], [a], 2025, SIRET_CRM, ids).concordantes).toHaveLength(1);
  });
  it("isole tous les exports et factures d’un autre SIRET", () => {
    const r = compare([facture({ siretEmetteur: "11111111111111" })], [archive(), archive(csv(ligne("OTHER")), { id: "b", siret: "11111111111111" })]);
    expect(r.nbLignes).toBe(1); expect(r.cpfAbsentes).toHaveLength(1); expect(r.crmAbsentes).toHaveLength(0);
  });
  it("refuse d’inférer l’émetteur d’une facture non renseignée", () => expect(compare([facture({ siretEmetteur: null })], [archive()]).concordantes).toHaveLength(0));
});
describe("écarts, identité et avances sans mutation", () => {
  it("rapproche par numéro exact, dossier et identité fiables", () => expect(compare([facture()], [archive()]).concordantes).toHaveLength(1));
  it("les autres financeurs ne participent pas même au même nom/montant", () => {
    const r = compare([facture({ client_nom: "Autre société", type_financement: "professionnel" }), facture({ id: "other", numero: "X", client_nom: "France Travail", type_financement: "france_travail" })], [archive()]);
    expect(r.crmAbsentes).toHaveLength(0); expect(r.cpfAbsentes).toHaveLength(1);
  });
  it("ne confond pas 000123 avec 123", () => {
    const r = compare([facture({ numero: "123" })], [archive()]); expect(r.crmAbsentes).toHaveLength(1); expect(r.cpfAbsentes).toHaveLength(1);
  });
  it("une AVANCE ne prouve jamais la présence d’une FACTURE", () => {
    const r = compare([facture()], [archive(csv(ligne("000123", "000045", "AVANCE")))]);
    expect(r.crmAbsentes).toHaveLength(1); expect(r.cpfAbsentes).toHaveLength(0); expect(r.avances).toHaveLength(1); expect(r.totalAvances).toBe(100);
  });
  it("règlement différent du TTC = écart distinct, pas facture absente", () => {
    const r = compare([facture({ montant_ttc: 500 })], [archive()]); expect(r.crmAbsentes).toHaveLength(0); expect(r.cpfAbsentes).toHaveLength(0);
    expect(r.anomalies[0]).toMatchObject({ montantFacture: 500, montantReglement: 100 });
  });
  it("dossier différent = écart sans identifier par le nom", () => {
    const r = compare([facture({ dossierCpf: "OTHER" })], [archive()]); expect(r.anomalies[0].motif).toContain("Numéros de dossier CPF différents");
  });
  it("sans référence CPF CRM ou référence fiable, identité non identifiée", () => {
    const r = comparerCpf([facture({ dossierCpf: null })], [archive()], 2026, SIRET_CRM);
    expect(r.anomalies[0].identite).toBe("Non identifié"); expect(r.anomalies[0].apprenantId).toBeNull(); expect(r.concordantes).toHaveLength(0);
  });
  it("deux identités pour un dossier restent non identifiées", () => {
    const r = comparerCpf([facture()], [archive()], 2026, SIRET_CRM, [...ids, { ...ids[0], apprenantId: "homonyme" }]);
    expect(r.anomalies[0].identite).toBe("Non identifié");
  });
  it("facture hors période portant le même numéro = date en écart, pas absence", () => {
    const r = compare([facture({ date_emission: "2025-05-15" })], [archive()]); expect(r.cpfAbsentes).toHaveLength(0); expect(r.anomalies[0].motif).toContain("Dates d’émission différentes");
  });
  it("déduplique les lignes des imports chevauchants, pas les factures CRM", () => {
    const r = compare([facture()], [archive(), archive(csv(ligne()), { id: "b", periode_debut: "2026-05-01" })]);
    expect(r.nbLignes).toBe(1); expect(r.doublons).toBe(1); expect(r.concordantes).toHaveLength(1);
  });
  it("conserve deux occurrences dans un export et les signale ambiguës", () => {
    const r = compare([facture()], [archive(csv(ligne(), ligne()))]); expect(r.nbLignes).toBe(2); expect(r.doublons).toBe(0); expect(r.anomalies).toHaveLength(2);
  });
  it("versions de règlement contradictoires conservées, jamais additionnées", () => {
    const r = compare([facture()], [archive(), archive(csv(ligne("000123", "000045", "FACTURE", "15/05/2026", "200")), { id: "b" })]);
    expect(r.anomalies).toHaveLength(2); expect(r.concordantes).toHaveLength(0); expect(r.totalCpfAbsent).toBe(0);
  });
  it("doublons CRM signalés séparément, jamais associés arbitrairement", () => {
    const r = compare([facture(), facture({ id: "f2" })], [archive()]); expect(r.anomalies).toHaveLength(1); expect(r.concordantes).toHaveLength(0);
  });
  it("brouillons, annulations, achats et avoirs exclus", () => {
    const r = compare([facture({ statut: "brouillon" }), facture({ statut: "annulee" }), facture({ montant_ttc: -100 }), facture({ client_nom: "Fournisseur", type_financement: "fournisseur" })], [archive()]);
    expect(r.crmAbsentes).toHaveLength(0); expect(r.concordantes).toHaveLength(0);
  });
  it("calcule deux totaux distincts, sans prétendre au montant facturé CPF", () => {
    const r = compare([facture({ numero: "CRM", montant_ttc: 900 })], [archive()]); expect(r.totalCrmAbsent).toBe(900); expect(r.totalCpfAbsent).toBe(100); expect(r.cpfAbsentes[0].montantFacture).toBeNull();
  });
  it("ne modifie aucun objet facture ni archive", () => {
    const f = Object.freeze(facture()), a = Object.freeze(archive()); const before = JSON.stringify([f, a]); compare([f], [a]); expect(JSON.stringify([f, a])).toBe(before);
  });
  it("exporte les zéros en texte CSV et neutralise une formule malveillante", () => {
    const r = compare([], [archive(csv(ligne("=HYPERLINK()")))]);
    const text = exporterEcartsCpf([{ categorie: "CPF_ABSENTE_CRM", lignes: r.cpfAbsentes }]); expect(text).toContain('"000045"'); expect(text).toContain('"\'=HYPERLINK()"'); expect(text).toContain("MONTANT_REGLEMENT_CPF");
  });
  it("accepte le 29 février uniquement en année bissextile", () => { expect(dateCpf("29/02/2024")).toBe("2024-02-29"); expect(dateCpf("29/02/2026")).toBeNull(); });
});

describe("repérage rouge des factures Caisse des Dépôts absentes", () => {
  it("retient 20261120015 absente, mais pas 20261120014 présente dans l’export", () => {
    const presente = facture({ id: "presente", numero: "20261120014", date_emission: "2026-11-20" });
    const absente = facture({ id: "absente", numero: "20261120015", date_emission: "2026-11-20" });
    const a = archive(csv(ligne("20261120014", "421444026643", "FACTURE", "20/11/2026")));
    expect([...identifierFacturesCpfAbsentes([presente, absente], [a])]).toEqual(["absente"]);
  });
  it("ne retient ni un autre client ni une date non couverte ; une simple AVANCE ne suffit pas", () => {
    const autre = facture({ id: "autre", numero: "AUTRE", client_nom: "Client personnel" });
    const horsPeriode = facture({ id: "hors", numero: "DEC", date_emission: "2026-12-01" });
    const avance = facture({ id: "avance", numero: "000123" });
    const a = archive(csv(ligne("000123", "000045", "AVANCE")));
    const absentes = identifierFacturesCpfAbsentes([autre, horsPeriode, avance], [a]);
    expect(absentes.has("autre")).toBe(false);
    expect(absentes.has("hors")).toBe(false);
    expect(absentes.has("avance")).toBe(true);
  });
  it("refuse une archive illisible plutôt que colorer des absences non prouvées", () => {
    expect(() => identifierFacturesCpfAbsentes([facture()], [archive("archive invalide")])).toThrow();
  });
});