import { describe, expect, it } from "vitest";
import {
  caEncaisseParAnnee, caFactureParAnnee, changementsRevision, dedoublonnerTransactions, estFactureCpf,
  estVirementInterne, filtrerJournal, reglementsCdcVerses, type LigneReleveCdc, journalCorrections, numeroAncienCrm, totauxCorbeille, type FactureTableau, type TraceTableau,
} from "@/lib/comptabilite/tableauBordComptable";

const f = (id: string, o: Partial<FactureTableau> = {}): FactureTableau => ({
  id, date_emission: "2026-03-10", client_nom: "Client fictif", type_financement: "particulier", statut: "en_attente",
  montant_ht: 100, montant_ttc: 120, ...o,
});
const trace = (id: string, factureId: string, action: "supprimer" | "remettre", o: Partial<TraceTableau> = {}, suppressionId?: string): TraceTableau => ({
  id, facture_id: factureId, numero: `N-${factureId}`, client_nom: "Client fictif", montant_ttc: 120, date_emission: "2026-03-10",
  deleted_at: "2026-12-16T10:00:00Z", deleted_by_email: null, motif: "Doublon",
  snapshot: { _corbeille: { version: 1, action, ...(suppressionId ? { suppression_id: suppressionId } : {}) } }, ...o,
});
const ligne = <T extends { annee: number }>(l: T[], a: number) => l.find(x => x.annee === a)!;

describe("CA facturé par année", () => {
  it("reconnaît le CPF par le client (casse/accents ignorés) ou par le financement", () => {
    expect(estFactureCpf({ client_nom: " CAISSE DES DEPOTS et consignations", type_financement: "professionnel" })).toBe(true);
    expect(estFactureCpf({ client_nom: "Caisse des Dépôts", type_financement: null })).toBe(true);
    expect(estFactureCpf({ client_nom: "M. Fictif", type_financement: "cpf" })).toBe(true);
    expect(estFactureCpf({ client_nom: "M. Fictif", type_financement: "particulier" })).toBe(false);
  });

  it("exclut les brouillons et les factures actuellement à la corbeille, pas celles remises", () => {
    const factures = [f("a"), f("b", { statut: "brouillon" }), f("c"), f("d")];
    const traces = [trace("s1", "c", "supprimer"), trace("s2", "d", "supprimer"), trace("r2", "d", "remettre", {}, "s2")];
    const l = ligne(caFactureParAnnee(factures, traces, 2026), 2026);
    expect(l.total).toEqual({ ht: 20000, ttc: 24000, nb: 2 });
  });

  it("déduit les avoirs et sépare CPF / hors CPF, de 2022 à l'année en cours", () => {
    const factures = [
      f("a", { client_nom: "Caisse des dépôts", montant_ht: 1499, montant_ttc: 1499 }),
      f("b", { client_nom: "Caisse des dépôts", montant_ht: -499, montant_ttc: -499 }),
      f("c", { montant_ht: 200, montant_ttc: 240 }),
      f("d", { date_emission: "2023-05-01", montant_ht: 50, montant_ttc: 60 }),
    ];
    const lignes = caFactureParAnnee(factures, [], 2026);
    expect(lignes.map(l => l.annee)).toEqual([2022, 2023, 2024, 2025, 2026]);
    const l = ligne(lignes, 2026);
    expect(l.cpf).toEqual({ ht: 100000, ttc: 100000, nb: 2 });
    expect(l.horsCpf).toEqual({ ht: 20000, ttc: 24000, nb: 1 });
    expect(l.total).toEqual({ ht: 120000, ttc: 124000, nb: 3 });
    expect(ligne(lignes, 2023).total.ttc).toBe(6000);
    expect(ligne(lignes, 2022).total.nb).toBe(0);
  });
});

describe("CA encaissé par année", () => {
  const tx = (libelle: string, montant: number, date = "2026-04-02", banque = "Revolut Pro", reference: string | null = null) =>
    ({ libelle, montant, date_operation: date, banque, reference });

  it("ne compte jamais les virements internes ou de trésorerie", () => {
    for (const l of ["PAYMENT FROM SERVICES PRO", "Transfert de BNPP vers Revolut", "VIREMENT DEPUIS BOURSOBANK",
      "SOLDE CLOTURE COMPTE BNP PARIBAS", "Clôture compte", "cl ture compte solde", "TRANSFERT SUITE ANNUL CHEQ BANQUE", "Annulation chèque 123"])
      expect(estVirementInterne(l), l).toBe(true);
    expect(estVirementInterne("CPF 391690277221 acompte-391690277221")).toBe(false);
    const s = caEncaisseParAnnee([
      tx("CPF 391690277221 202605001", 1499), tx("VIR SEPA RECU CPF 391424528824 ACOMPTE", 274.75),
      tx("VIREMENT – VIR SEPA RECU /FRM CPF /EID 1 /RNF CPF 401443993017 202512482", 999),
      tx("PAYMENT FROM SERVICES PRO CPF", 87678.79), tx("TRANSFERT DE BNPP VERS REVOLUT", 74000),
      tx("Loyer", -900),
    ], [], [], [], 2026);
    const l = ligne(s.lignes, 2026);
    expect(l.cpf).toBe(277275);
    expect(s.internesEcartes).toEqual({ nb: 2, montant: 16167879 });
  });

  it("déduit les paiements au fonds CPF et isole le remboursement reçu", () => {
    const l = ligne(caEncaisseParAnnee([
      tx("CPF 391690277221 202605001", 1000), tx("PAIEMENT CB DRS FONDS CPF CARTE", -103.2),
      tx("Refund from Drs Fonds Cpf", 1499),
    ], [], [], [], 2026).lignes, 2026);
    expect([l.cpfVirements, l.cpfRemboursementsVerses, l.cpfRemboursementsRecus, l.cpf]).toEqual([100000, -10320, 149900, 239580]);
  });

  it("écarte les imports répétés et le même virement vu dans deux banques", () => {
    const t = [
      tx("CPF 391690277221 202605001", 1499, "2026-04-02", "Revolut Pro", "ref-1"),
      tx("CPF 391690277221 202605001", 1499, "2026-04-02", "Revolut Pro", "ref-1"),
      tx("VIR SEPA RECU CPF 391690277221 202605001", 1499, "2026-04-03", "BNP Paribas"),
      tx("CPF 391690277221 202605001", 1499, "2026-06-20", "BNP Paribas"),
    ];
    expect(dedoublonnerTransactions(t)).toHaveLength(2);
    expect(ligne(caEncaisseParAnnee(t, [], [], [], 2026).lignes, 2026).cpf).toBe(299800);
  });

  it("hors CPF : paiements des factures hors CPF non mises à la corbeille ; années sans relevé non disponibles", () => {
    const factures = [f("a", { montant_ttc: 500 }), f("cpf", { type_financement: "cpf" }), f("jetee")];
    const s = caEncaisseParAnnee(
      [tx("CPF 391690277221 202512001", 300, "2025-12-28"), tx("CPF 391690277221 202605001", 200, "2026-11-17")],
      [{ facture_id: "a", date_paiement: "2026-05-01", montant: 200 }, { facture_id: "cpf", date_paiement: "2026-05-01", montant: 999 },
        { facture_id: "jetee", date_paiement: "2026-05-01", montant: 120 }, { facture_id: "a", date_paiement: "2024-02-01", montant: 50 }],
      factures, [trace("s", "jetee", "supprimer")], 2026);
    expect(s.periode).toEqual({ debut: "2025-12", fin: "2026-11" });
    const l26 = ligne(s.lignes, 2026);
    expect([l26.horsCpf, l26.cpf, l26.total, l26.factureTtc, l26.ecart]).toEqual([20000, 20000, 40000, 62000, 22000]);
    const l24 = ligne(s.lignes, 2024);
    expect([l24.cpf, l24.total, l24.ecart, l24.horsCpf]).toEqual([null, null, null, 5000]);
    expect(ligne(s.lignes, 2025).moisCouverts).toEqual(["2025-12"]);
    expect(s.couvertureParBanque).toEqual([{ banque: "Revolut Pro", debut: "2025-12", fin: "2026-11", nbMois: 2 }]);
    const trou = caEncaisseParAnnee([tx("CPF 391690277221 202605001", 200, "2026-01-10", "BNP Paribas"), tx("Loyer", -900, "2026-03-02")], [], [], [], 2026);
    expect(trou.moisSansVirementCpf).toEqual(["2026-03"]);
  });
});

describe("CPF encaissé : relevé de la Caisse des Dépôts d'abord, banque en complément", () => {
  const tx = (libelle: string, montant: number, date: string, banque = "BNP Paribas", reference: string | null = null) =>
    ({ libelle, montant, date_operation: date, banque, reference });
  const cdc = (dossier: string, numero: string, montantReglement: number, dateReglement: string | null, o: Partial<LigneReleveCdc> = {}): LigneReleveCdc =>
    ({ dossier, numero, type: "FACTURE", montantReglement, statut: "Versé", dateReglement, ...o });

  it("ne retient que FACTURE et AVANCE « Versé », dédoublonnées entre imports", () => {
    const import1 = [
      cdc("391000000001", "202601001", 1000, "2026-02-05"),
      cdc("391000000002", "acompte-391000000002", 274.75, "2026-02-05", { type: "AVANCE" }),
      cdc("391000000003", "202601003", 500, "2026-02-06", { statut: "En attente" }),
      cdc("391000000004", "202601004", -200, "2026-02-06", { type: "AVOIR" }),
      cdc("391000000005", "202601005", 274.75, null),
    ];
    const import2 = [cdc("391000000001", " 202601001 ", 1000, "2026-02-05"), cdc("391000000006", "202602006", 300, "2026-03-10")];
    const r = reglementsCdcVerses([import1, import2]);
    expect(r.lignes.map(l => l.montant).sort((a, b) => a - b)).toEqual([27475, 30000, 100000]);
    expect(r.sansDate).toEqual({ nb: 1, montant: 27475 });
    expect(r.doublonsEntreImports).toBe(1);
    // Deux lignes identiques dans le même import restent deux règlements.
    expect(reglementsCdcVerses([[cdc("1", "A", 10, "2026-02-01"), cdc("1", "A", 10, "2026-02-01")]]).lignes).toHaveLength(2);
  });

  it("compte le relevé à la date de règlement et la banque seulement pour les mois non couverts, sans doublon", () => {
    const s = caEncaisseParAnnee([
      // Janvier : aucun relevé de la Caisse des Dépôts → banque, la ligne importée deux fois comptée une fois.
      tx("VIREMENT – VIR SEPA RECU /FRM CPF /EID 1 /RNF CPF 381357730629 202512410", 1500, "2026-01-02"),
      tx("VIREMENT – VIR SEPA RECU /FRM CPF /EID 1 /RNF CPF 381357730629 202512410", 1500, "2026-01-02"),
      tx("VIR CAISSE DES DÉPÔTS ET CONSIGNATIONS 401357513413", 700, "2026-01-07"),
      // Février : couvert par le relevé → les virements bancaires ne sont pas recomptés.
      tx("VIREMENT – VIR SEPA RECU /FRM CPF /EID 2 /RNF CPF 391000000001 202601001", 1000, "2026-02-06"),
      tx("CPF 999000000009 202601099", 444, "2026-02-20", "Revolut Pro", "r1"),
      // Mars : pas de règlement au relevé, mais ce dossier au même montant y figure déjà (réglé fin février).
      tx("CPF 391000000002 acompte-391000000002", 274.75, "2026-03-01", "Revolut Pro", "r2"),
      // Remboursement reçu du fonds : toujours compté en plus, même dans un mois couvert.
      tx("Refund from Drs Fonds Cpf", 1499, "2026-02-15", "Revolut Pro", "r3"),
      tx("PAYMENT FROM SERVICES PRO CPF", 5000, "2026-01-10"),
    ], [], [], [], 2026, [[
      cdc("391000000001", "202601001", 1000, "2026-02-05"),
      cdc("391000000002", "acompte-391000000002", 274.75, "2026-02-27", { type: "AVANCE" }),
    ]]);
    const l = ligne(s.lignes, 2026);
    expect([l.cpfCdc, l.cpfVirements, l.cpfRemboursementsRecus, l.cpf]).toEqual([127475, 220000, 149900, 497375]);
    expect(l.sourcesParMois).toEqual([
      { mois: "2026-01", source: "banque", montant: 220000 },
      { mois: "2026-02", source: "cdc", montant: 127475 },
      { mois: "2026-03", source: "banque", montant: 0 },
    ]);
    expect(s.banqueDejaCouverte).toEqual({ nb: 3, montant: 171875 });
    expect(s.doublonsEcartes).toBe(1);
    expect(s.moisSansVirementCpf).toEqual(["2026-03"]);
    expect(s.cdc).toMatchObject({ nbLignes: 2, premierReglement: "2026-02-05", dernierReglement: "2026-02-27" });
  });

  it("une année couverte par le seul relevé de la Caisse des Dépôts est disponible ; sans aucune source elle ne l'est pas", () => {
    const s = caEncaisseParAnnee([], [], [], [], 2026, [[cdc("391000000001", "202501001", 800, "2025-06-10")]]);
    expect(ligne(s.lignes, 2025).cpf).toBe(80000);
    expect(ligne(s.lignes, 2025).sourcesParMois).toEqual([{ mois: "2025-06", source: "cdc", montant: 80000 }]);
    expect([ligne(s.lignes, 2024).cpf, ligne(s.lignes, 2024).sourcesParMois]).toEqual([null, []]);
  });
});

describe("Journal des corrections", () => {
  const rev = { id: "1", created_at: "2026-12-16T18:25:43Z", av_numero: "C2026053077", ap_numero: "C2026053077",
    av_ht: "1499", ap_ht: 1499, av_ttc: 1499, ap_ttc: "1499.00", av_tva: 20, ap_tva: "0" };

  it("ne montre que les champs réellement changés", () => {
    expect(changementsRevision(rev)).toEqual([{ champ: "Taux TVA", avant: "20 %", apres: "0 %" }]);
    expect(changementsRevision({ ...rev, ap_numero: "202605246", ap_ttc: 1500, ap_tva: 20 }).map(c => c.champ)).toEqual(["N°", "Montant TTC"]);
  });

  it("liste corbeille, remises et modifications, filtrables par date et par type", () => {
    const traces = [
      trace("s1", "a", "supprimer", { deleted_at: "2026-12-10T09:00:00Z", client_nom: "CAISSE DES DÉPÔTS", montant_ttc: 1499 }),
      trace("s2", "b", "supprimer", { deleted_at: "2026-12-12T09:00:00Z", montant_ttc: 200 }),
      trace("r2", "b", "remettre", { deleted_at: "2026-12-13T09:00:00Z", montant_ttc: 200 }, "s2"),
      trace("vieux", "z", "supprimer", { snapshot: {} }),
    ];
    const j = journalCorrections(traces, [rev]);
    expect(j.map(e => e.type)).toEqual(["modification", "remise", "corbeille", "corbeille"]);
    expect(filtrerJournal(j, { type: "corbeille" })).toHaveLength(2);
    expect(j.find(e => e.type === "modification")!.pdfNonGenere).toBe(true); // C2026053077
    expect(j.find(e => e.id === "c-s1")!.pdfNonGenere).toBe(false);
    expect([numeroAncienCrm("IMP00254"), numeroAncienCrm("202605246", "C2026032959"), numeroAncienCrm("20260930016"), numeroAncienCrm("CLIENT-1")]).toEqual([true, true, false, false]);
    expect(filtrerJournal(j, { du: "2026-12-12", au: "2026-12-13" }).map(e => e.id)).toEqual(["c-r2", "c-s2"]);
    expect(totauxCorbeille(traces)).toEqual({ cpf: { nb: 1, ttc: 149900 }, horsCpf: { nb: 0, ttc: 0 }, total: { nb: 1, ttc: 149900 } });
  });
});
